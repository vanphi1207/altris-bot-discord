import { z } from "zod";
import { announcementTemplate } from "./announcement";

const text = (max: number) => z.string().trim().max(max);
const id = z.union([z.literal(""), text(20).regex(/^\d{17,20}$/, "ID không hợp lệ")]);
const url = z.union([z.literal(""), text(500).regex(/^https?:\/\//)]);

export const messageSchema = z.object({
  content: text(3900).min(1),
  imageUrl: url,
  buttonLabel: text(80),
  buttonUrl: url,
  color: z.union([z.literal(""), z.string().regex(/^#[0-9a-f]{6}$/i)]),
  roleId: id, // để trống là không ping ai
  userId: id,
});
export type Message = z.infer<typeof messageSchema>;

/** Dùng chung cho web, lệnh /thongbao và khung xem trước */
export function fromMessage(m: Message) {
  return {
    roleId: m.roleId || null,
    userId: m.userId || null,
    template: announcementTemplate({
      ...m,
      roleId: m.roleId || undefined,
      userId: m.userId || undefined,
      accentColor: m.color ? parseInt(m.color.slice(1), 16) : undefined,
    }),
  };
}
