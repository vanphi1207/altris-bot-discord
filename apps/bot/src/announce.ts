import { Worker } from "bullmq";
import type { Client } from "discord.js";
import { db } from "@mc/db";
import { render } from "@mc/messages";
import { ANNOUNCE_QUEUE, redisConnection, type AnnounceJob } from "@mc/queue";

export function startAnnounceWorker(client: Client<true>, guildId: string) {
  const worker = new Worker<AnnounceJob>(ANNOUNCE_QUEUE, async (job) => {
    const a = await db.announcement.findUniqueOrThrow({ where: { id: job.data.announcementId } });
    if (a.status !== "PENDING") return; // đã gửi hoặc đã hủy

    const channel = await client.channels.fetch(a.channelId);
    if (!channel?.isSendable() || channel.isDMBased() || channel.guildId !== guildId) {
      throw new Error(`Kênh ${a.channelId} không hợp lệ hoặc bot không gửi được`);
    }
    const payload = {
      components: [render(a.template)],
      allowedMentions: { roles: a.roleId ? [a.roleId] : [], users: a.userId ? [a.userId] : [] },
    };
    // Đã có messageId nghĩa là đang sửa tin cũ
    const message = a.messageId
      ? await channel.messages.edit(a.messageId, { ...payload, flags: "IsComponentsV2" })
      : await channel.send({
          ...payload,
          flags: "IsComponentsV2",
          nonce: `ann-${a.id}`,
          enforceNonce: true, // chống gửi trùng khi job được thử lại ngay
        });
    await db.announcement.update({ where: { id: a.id }, data: { status: "SENT", messageId: message.id } });
  }, { connection: redisConnection() });

  worker.on("failed", async (job, err) => {
    console.error("Gửi thông báo thất bại:", err.message);
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await db.announcement
        .update({ where: { id: job.data.announcementId }, data: { status: "FAILED" } })
        .catch(console.error);
    }
  });
  worker.on("error", (err) => console.error("Redis:", err.message));
}
