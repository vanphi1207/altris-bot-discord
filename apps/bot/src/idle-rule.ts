export const WARNING = "⏳ Ticket không có hoạt động.";
export const GRACE_MS = 24 * 3600_000;

export type Line = { authorId: string; bot: boolean; system: boolean; content: string; at: number };

/**
 * Quyết định việc cần làm với một ticket. `newestFirst` là các tin gần nhất, mới nhất đứng đầu.
 * Chỉ đếm giờ khi staff trả lời cuối, tức là đang chờ người mở.
 */
export function idleAction(
  newestFirst: Line[], openerId: string, botId: string, idleMs: number, now: number,
): "none" | "warn" | "close" {
  const index = newestFirst.findIndex((m) => !m.bot && !m.system);
  const last = newestFirst[index];
  // Chưa ai nhắn, hoặc người mở nhắn cuối: đang chờ staff, không được đóng
  if (!last || last.authorId === openerId) return "none";

  const warning = newestFirst.slice(0, index).find((m) => m.authorId === botId && m.content.startsWith(WARNING));
  if (warning) return now - warning.at >= GRACE_MS ? "close" : "none";
  return now - last.at >= idleMs ? "warn" : "none";
}
