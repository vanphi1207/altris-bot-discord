"use server";

import { revalidatePath } from "next/cache";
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

// Server action gọi được từ bên ngoài, nên action nào cũng phải tự kiểm tra quyền
async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");
  return session;
}

const audit = (actorId: string, action: string) => db.auditLog.create({ data: { actorId, action } });

export async function saveAnnouncement(_prev: string, form: FormData): Promise<string> {
  const session = await requireAdmin();
  const field = (name: string) => String(form.get(name) ?? "").trim();

  const editId = Number(field("id")) || undefined;
  const old = editId ? await db.announcement.findUnique({ where: { id: editId } }) : null;
  if (editId && !old) return "Không tìm thấy thông báo.";

  // Tin đã gửi thì không chuyển sang kênh khác được
  const channelId = old?.messageId ? old.channelId : field("channelId");
  const roleId = field("roleId") || undefined;
  const userId = field("userId") || undefined;
  if (![channelId, roleId ?? channelId, userId ?? channelId].every((id) => /^\d{17,20}$/.test(id))) {
    return "ID kênh, role hoặc người dùng không hợp lệ.";
  }

  const sendAt = !old?.messageId && field("sendAt") ? new Date(field("sendAt")) : null;
  const delay = sendAt ? sendAt.getTime() - Date.now() : 0;
  if (sendAt && !(delay > 0)) return "Giờ hẹn phải ở tương lai.";

  const color = field("color");
  const template = announcementTemplate({
    content: field("content"),
    imageUrl: field("imageUrl"),
    buttonLabel: field("buttonLabel"),
    buttonUrl: field("buttonUrl"),
    roleId,
    userId,
    accentColor: form.has("useColor") && /^#[0-9a-f]{6}$/i.test(color) ? parseInt(color.slice(1), 16) : undefined,
  });
  try {
    render(template);
  } catch {
    return "Nội dung không hợp lệ. Kiểm tra độ dài và các URL.";
  }

  const data = { channelId, roleId: roleId ?? null, userId: userId ?? null, template, sendAt, status: "PENDING" };
  let id: number;
  if (old) {
    const { count } = await db.announcement.updateMany({ where: { id: old.id, status: { not: "PENDING" } }, data });
    if (!count) return "Tin đang chờ gửi, hãy đợi hoặc hủy trước.";
    id = old.id;
  } else {
    id = (await db.announcement.create({ data: { ...data, authorId: session.id } })).id;
  }

  try {
    await getQueue().add("send", { announcementId: id }, {
      jobId: `ann-${id}`, delay, attempts: 3, backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: true, removeOnFail: true,
    });
  } catch {
    await db.announcement.update({ where: { id }, data: { status: "FAILED" } });
    return "Không kết nối được Redis.";
  }
  await audit(session.id, `announcement.${old ? "edit" : "create"}:${id}`);
  revalidatePath("/announce");
  return sendAt ? `Đã hẹn giờ thông báo #${id}.` : `Đã đưa thông báo #${id} vào hàng đợi.`;
}

export async function cancelAnnouncement(form: FormData) {
  const session = await requireAdmin();
  const id = Number(form.get("id"));
  // Hủy lần sửa của tin đã gửi: tin vẫn ở trên Discord nên trở lại SENT để còn sửa được
  const edit = await db.announcement.updateMany({
    where: { id, status: "PENDING", messageId: { not: null } },
    data: { status: "SENT" },
  });
  const fresh = await db.announcement.updateMany({
    where: { id, status: "PENDING", messageId: null },
    data: { status: "CANCELLED" },
  });
  if (edit.count + fresh.count) {
    await getQueue().remove(`ann-${id}`);
    await audit(session.id, `announcement.cancel:${id}`);
  }
  revalidatePath("/announce");
}
