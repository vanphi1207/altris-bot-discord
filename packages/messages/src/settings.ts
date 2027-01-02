import { z } from "zod";

// Ô để trống trên form nghĩa là bỏ cấu hình (null)
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() || null : v ?? null), schema.nullable());
const id = optional(z.string().regex(/^\d{17,20}$/, "ID không hợp lệ"));

export const settingsSchema = z.object({
  serverIp: optional(z.string().max(100)),
  version: optional(z.string().max(50)),
  welcomeChannelId: id,
  ticketCategoryId: id,
  ticketStaffRoleId: id,
  ticketLimit: optional(z.coerce.number().int().min(1).max(10)),
  ticketIdleHours: optional(z.coerce.number().int().min(0).max(720)),
});
export type Settings = z.infer<typeof settingsSchema>;

/** Danh sách bot gửi cho web để chọn bằng tên */
export type Item = { id: string; name: string };
export type Directory = { textChannels: Item[]; categories: Item[]; roles: Item[] };

const LISTS = {
  welcomeChannelId: "textChannels",
  ticketCategoryId: "categories",
  ticketStaffRoleId: "roles",
} as const;

/** Tên các trường trỏ tới kênh/role không có trong server. Giá trị giữ nguyên thì bỏ qua */
export function unknownRefs(next: Settings, current: Partial<Settings>, dir: Directory) {
  return (Object.keys(LISTS) as (keyof typeof LISTS)[]).filter(
    (k) => next[k] && next[k] !== current[k] && !dir[LISTS[k]].some((i) => i.id === next[k]),
  );
}
