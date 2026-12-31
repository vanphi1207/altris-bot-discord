"use server";

import { Queue } from "bullmq";
import { db } from "@mc/db";
import { announcementTemplate, render } from "@mc/messages";
import { ANNOUNCE_QUEUE, redisConnection, type AnnounceJob } from "@mc/queue";
import { getSession } from "../../lib/auth";

let queue: Queue<AnnounceJob> | undefined;
const getQueue = () =>
  (queue ??= new Queue<AnnounceJob>(ANNOUNCE_QUEUE, {
    connection: { ...redisConnection(), maxRetriesPerRequest: 1 },
  }));

export async function sendAnnouncement(_prev: string, form: FormData): Promise<string> {
  // Server action gọi được từ bên ngoài, nên phải kiểm tra quyền ngay tại đây
  const session = await getSession();
  if (!session || session.role === "STAFF") return "Bạn không có quyền gửi thông báo.";

  const field = (name: string) => String(form.get(name) ?? "").trim();
  const channelId = field("channelId");
  const roleId = field("roleId") || undefined;
  if (![channelId, roleId ?? channelId].every((id) => /^\d{17,20}$/.test(id))) {
    return "ID kênh hoặc ID role không hợp lệ.";
  }

  const template = announcementTemplate({
    content: field("content"),
    imageUrl: field("imageUrl"),
    buttonLabel: field("buttonLabel"),
    buttonUrl: field("buttonUrl"),
    roleId,
  });
  try {
    render(template);
  } catch {
    return "Nội dung không hợp lệ. Kiểm tra độ dài và các URL.";
  }

  const a = await db.announcement.create({ data: { channelId, roleId, template, authorId: session.id } });
  try {
    await getQueue().add("send", { announcementId: a.id }, {
      attempts: 3, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: true,
    });
  } catch {
    await db.announcement.update({ where: { id: a.id }, data: { status: "FAILED" } });
    return "Không kết nối được Redis.";
  }
  await db.auditLog.create({ data: { actorId: session.id, action: `announcement.create:${a.id}` } });
  return `Đã đưa thông báo #${a.id} vào hàng đợi.`;
}
