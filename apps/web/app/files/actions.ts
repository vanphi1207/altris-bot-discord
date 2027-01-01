"use server";

import { redirect } from "next/navigation";
import { Queue } from "bullmq";
import { db } from "@mc/db";
import { MAX_FILE_BYTES, saveFile } from "@mc/storage";
import { RELEASE_QUEUE, redisConnection, type ReleaseJob } from "@mc/queue";
import { getSession } from "../../lib/auth";

let queue: Queue<ReleaseJob> | undefined;

export async function publishFile(form: FormData) {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");

  const field = (name: string) => String(form.get(name) ?? "").trim();
  const file = form.get("file");
  const product = field("product").slice(0, 100);
  const version = field("version").slice(0, 50);
  const changelog = field("changelog").slice(0, 3000);
  const channelId = field("channelId");
  const roleId = field("roleId") || null;
  const isId = (v: string) => /^\d{17,20}$/.test(v);

  if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES) redirect("/files?msg=size");
  if (!product || !version || !changelog || !isId(channelId) || (roleId && !isId(roleId))) {
    redirect("/files?msg=invalid");
  }

  const asset = await db.fileAsset.create({
    data: {
      product, version, changelog, roleId, channelId,
      fileName: file.name.replace(/[^\w.-]/g, "_").slice(-100),
      storageKey: await saveFile(new Uint8Array(await file.arrayBuffer())),
      size: file.size,
    },
  });
  await db.auditLog.create({ data: { actorId: session.id, action: `file.publish:${asset.id}` } });

  const ok = await enqueue(asset.id, channelId);
  redirect(`/files?msg=${ok ? "ok" : "redis"}`);
}

export async function retryPublish(form: FormData) {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");
  const id = Number(form.get("id"));
  // Chỉ một lần bấm chuyển được FAILED sang PENDING, nên không đăng trùng
  const { count } = await db.fileAsset.updateMany({
    where: { id, publishStatus: "FAILED", channelId: { not: null } },
    data: { publishStatus: "PENDING" },
  });
  if (!count) redirect("/files");
  const asset = await db.fileAsset.findUniqueOrThrow({ where: { id } });
  await db.auditLog.create({ data: { actorId: session.id, action: `file.republish:${id}` } });
  const ok = await enqueue(id, asset.channelId!);
  redirect(`/files?msg=${ok ? "retry" : "redis"}`);
}

/** Xếp việc đăng vào hàng đợi; không kết nối được thì đánh dấu FAILED để đăng lại sau */
async function enqueue(fileId: number, channelId: string) {
  queue ??= new Queue<ReleaseJob>(RELEASE_QUEUE, { connection: { ...redisConnection(), maxRetriesPerRequest: 1 } });
  const ok = await queue
    .add("publish", { fileId, channelId }, { attempts: 3, backoff: 5000, removeOnComplete: true })
    .then(() => true, () => false);
  if (!ok) await db.fileAsset.update({ where: { id: fileId }, data: { publishStatus: "FAILED" } });
  return ok;
}
