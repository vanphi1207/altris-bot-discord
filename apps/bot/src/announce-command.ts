import { MessageFlags, type AutocompleteInteraction, type ChatInputCommandInteraction } from "discord.js";
import { Queue } from "bullmq";
import { db } from "@mc/db";
import { fromMessage, messageSchema } from "@mc/messages";
import { ANNOUNCE_QUEUE, announceJobOptions, redisConnection, type AnnounceJob } from "@mc/queue";

let queue: Queue<AnnounceJob> | undefined;

export async function suggestTemplates(i: AutocompleteInteraction<"cached">) {
  const rows = await db.messageTemplate.findMany({
    where: { enabled: true, name: { contains: i.options.getFocused(), mode: "insensitive" } },
    orderBy: { name: "asc" }, take: 25,
  });
  await i.respond(rows.map((r) => ({ name: r.name.slice(0, 100), value: String(r.id) })));
}

export async function announceCommand(i: ChatInputCommandInteraction<"cached">) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const templateId = Number(i.options.getString("mau", true));
  // Người dùng có thể gõ chữ tùy ý thay vì chọn gợi ý
  const row = Number.isInteger(templateId) && templateId > 0 && templateId <= 2147483647
    ? await db.messageTemplate.findFirst({ where: { id: templateId, enabled: true } })
    : null;
  if (!row) return void (await i.editReply("Không tìm thấy mẫu đang bật. Hãy chọn từ danh sách gợi ý."));

  const minutes = i.options.getInteger("sau_phut") ?? 0;
  const a = await db.announcement.create({
    data: {
      ...fromMessage(messageSchema.parse(row.data)),
      channelId: i.options.getChannel("kenh", true).id,
      sendAt: minutes ? new Date(Date.now() + minutes * 60_000) : null,
      authorId: i.user.id,
    },
  });
  queue ??= new Queue<AnnounceJob>(ANNOUNCE_QUEUE, { connection: { ...redisConnection(), maxRetriesPerRequest: 1 } });
  try {
    await queue.add("send", { announcementId: a.id }, announceJobOptions(a.id, minutes * 60_000));
  } catch (err) {
    await db.announcement.update({ where: { id: a.id }, data: { status: "FAILED" } });
    throw err;
  }
  await db.auditLog.create({ data: { actorId: i.user.id, action: `announcement.create:${a.id}` } });
  await i.editReply(minutes ? `Đã hẹn thông báo #${a.id} sau ${minutes} phút.` : `Đã đưa thông báo #${a.id} vào hàng đợi.`);
}
