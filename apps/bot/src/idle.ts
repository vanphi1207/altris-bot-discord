import { ChannelType, type Client } from "discord.js";
import { db } from "@mc/db";
import { GRACE_MS, WARNING, idleAction } from "./idle-rule";
import { archiveTicket, isUnknownChannel, markChannelDeleted } from "./tickets";

/** Số giờ lấy từ web ở mỗi lượt quét; chưa đặt thì dùng TICKET_IDLE_HOURS. 0 là tắt */
export function startIdleCloser(client: Client<true>, guildId: string) {
  async function check() {
    const config = await db.guildConfig.findUnique({ where: { guildId } });
    const hours = config?.ticketIdleHours ?? Number(process.env.TICKET_IDLE_HOURS);
    if (!(hours > 0)) return;
    const tickets = await db.ticket.findMany({ where: { status: "OPEN", channelId: { not: null } } });
    for (const t of tickets) {
      try {
        const channel = await client.channels.fetch(t.channelId!);
        if (channel?.type !== ChannelType.GuildText) continue;
        const recent = await channel.messages.fetch({ limit: 100 });
        const lines = [...recent.values()].map((m) => ({
          authorId: m.author.id, bot: m.author.bot, system: m.system, content: m.content, at: m.createdTimestamp,
        })).sort((a, b) => b.at - a.at);

        const action = idleAction(lines, t.openerId, client.user.id, hours * 3600_000, Date.now());
        if (action === "close") {
          await archiveTicket(channel, t.id, client.user.id);
        } else if (action === "warn") {
          await channel.send({
            content: `${WARNING} <@${t.openerId}>, ticket sẽ tự đóng sau ${GRACE_MS / 3600_000} giờ nếu bạn không phản hồi.`,
            allowedMentions: { users: [t.openerId] },
          });
        }
      } catch (err) {
        // Kênh bị xóa lúc bot đang tắt
        if (isUnknownChannel(err)) {
          await markChannelDeleted(t.channelId!, client.user.id).catch(console.error);
          continue;
        }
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
