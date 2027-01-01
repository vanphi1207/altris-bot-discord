import { ChannelType, type Client } from "discord.js";
import { db } from "@mc/db";
import { archiveTicket } from "./tickets";

const WARNING = "⏳ Ticket không có hoạt động.";
const GRACE_MS = 24 * 3600_000;

/** Tắt nếu TICKET_IDLE_HOURS trống hoặc không phải số dương */
export function startIdleCloser(client: Client<true>) {
  const hours = Number(process.env.TICKET_IDLE_HOURS);
  if (!(hours > 0)) return;

  async function check() {
    const tickets = await db.ticket.findMany({ where: { status: "OPEN", channelId: { not: null } } });
    for (const t of tickets) {
      try {
        const channel = await client.channels.fetch(t.channelId!);
        if (channel?.type !== ChannelType.GuildText) continue;
        const last = (await channel.messages.fetch({ limit: 1 })).first();
        if (!last) continue;
        const idle = Date.now() - last.createdTimestamp;

        // Tin cuối là cảnh báo của bot nghĩa là chưa ai trả lời sau khi được nhắc
        if (last.author.id === client.user.id && last.content.startsWith(WARNING)) {
          if (idle >= GRACE_MS) await archiveTicket(channel, t.id, client.user.id);
        } else if (idle >= hours * 3600_000) {
          await channel.send({
            content: `${WARNING} <@${t.openerId}>, ticket sẽ tự đóng sau 24 giờ nếu không có tin nhắn mới.`,
            allowedMentions: { users: [t.openerId] },
          });
        }
      } catch (err) {
        console.error(`Tự đóng ticket #${t.id} lỗi:`, err);
      }
    }
  }

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    await check().catch(console.error);
    running = false;
  };
  void tick();
  setInterval(tick, 15 * 60_000);
}
