"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Queue } from "bullmq";
import { db } from "@mc/db";
import { fromMessage, messageSchema, render, type Message } from "@mc/messages";
import { ANNOUNCE_QUEUE, announceJobOptions, redisConnection, type AnnounceJob } from "@mc/queue";
import { getSession } from "../../lib/auth";

let queue: Queue<AnnounceJob> | undefined;

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");
  return session;
}
const audit = (actorId: string, action: string) => db.auditLog.create({ data: { actorId, action } });

export async function saveTemplate(id: number | null, name: string, input: Message): Promise<string> {
  const session = await requireAdmin();
  const parsed = messageSchema.safeParse(input);
  const title = String(name).trim().slice(0, 100);
  if (!title || !parsed.success) return "Cần tên mẫu, nội dung, ID và URL hợp lệ.";
  try {
    render(fromMessage(parsed.data).template);
  } catch {
    return "Tin quá dài hoặc URL không hợp lệ.";
  }
  const data = { name: title, data: parsed.data };
  const row = id ? await db.messageTemplate.update({ where: { id }, data }) : await db.messageTemplate.create({ data });
  await audit(session.id, `template.save:${row.id}`);
  revalidatePath("/templates");
  if (!id) redirect(`/templates?id=${row.id}`);
  return "Đã lưu.";
}

export async function templateAction(form: FormData) {
  const session = await requireAdmin();
  const id = Number(form.get("id"));
  const op = String(form.get("op"));
  const row = await db.messageTemplate.findUnique({ where: { id } });
  if (!row) return;
  if (op === "copy") {
    await db.messageTemplate.create({ data: { name: `${row.name} (bản sao)`.slice(0, 100), data: row.data as object } });
  } else if (op === "toggle") {
    await db.messageTemplate.update({ where: { id }, data: { enabled: !row.enabled } });
  } else if (op === "delete") {
    await db.messageTemplate.delete({ where: { id } });
  } else return;
  await audit(session.id, `template.${op}:${id}`);
  revalidatePath("/templates");
  if (op === "delete") redirect("/templates");
}

export async function sendTemplate(id: number, channelId: string, sendAtIso: string): Promise<string> {
  const session = await requireAdmin();
  const row = await db.messageTemplate.findFirst({ where: { id, enabled: true } });
  if (!row) return "Mẫu đang tắt hoặc đã bị xóa.";
  if (!/^\d{17,20}$/.test(channelId)) return "Hãy chọn kênh.";
  const sendAt = sendAtIso ? new Date(sendAtIso) : null;
  const delay = sendAt ? sendAt.getTime() - Date.now() : 0;
  if (sendAt && !(delay > 0)) return "Giờ hẹn phải ở tương lai.";

  const a = await db.announcement.create({
    data: { ...fromMessage(messageSchema.parse(row.data)), channelId, sendAt, authorId: session.id },
  });
  queue ??= new Queue<AnnounceJob>(ANNOUNCE_QUEUE, { connection: { ...redisConnection(), maxRetriesPerRequest: 1 } });
  try {
    await queue.add("send", { announcementId: a.id }, announceJobOptions(a.id, delay));
  } catch {
    await db.announcement.update({ where: { id: a.id }, data: { status: "FAILED" } });
    return "Không kết nối được Redis.";
  }
  await audit(session.id, `announcement.create:${a.id}`);
  return sendAt ? `Đã hẹn thông báo #${a.id}.` : `Đã đưa thông báo #${a.id} vào hàng đợi.`;
}
