import { MessageFlags, type RepliableInteraction } from "discord.js";

/**
 * Báo lỗi cho người dùng mà không bao giờ ném ra ngoài.
 * Hàm này được gọi trong khối catch, nơi một lỗi nữa sẽ làm bot sập.
 */
export async function safeReply(i: RepliableInteraction, content: string) {
  try {
    if (i.deferred && !i.replied) await i.editReply(content);
    else if (i.replied) await i.followUp({ content, flags: MessageFlags.Ephemeral });
    else await i.reply({ content, flags: MessageFlags.Ephemeral });
  } catch (err) {
    console.error("Không báo được lỗi cho người dùng:", err);
  }
}
