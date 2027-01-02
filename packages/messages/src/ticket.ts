import { z } from "zod";

const id = z.union([z.literal(""), z.string().regex(/^\d{17,20}$/)]);
// Cờ v dùng qua RegExp vì target ES2022 không nhận trong regex literal
const EMOJI = new RegExp("^(?:<a?:\\w{2,32}:\\d{17,20}>|\\p{RGI_Emoji})$", "v");

export const questionSchema = z.object({ label: z.string().trim().min(1).max(45), long: z.boolean(), required: z.boolean() });

export const ticketTypeSchema = z.object({
  name: z.string().trim().min(1).max(40),
  emoji: z.union([z.literal(""), z.string().trim().regex(EMOJI, "Emoji không hợp lệ")]),
  style: z.enum(["primary", "secondary", "success", "danger"]),
  prefix: z.string().trim().regex(/^[\p{L}\p{N}_-]{1,30}$/u),
  intro: z.string().trim().max(500),
  categoryId: id, // trống thì dùng giá trị ở trang Cài đặt
  staffRoleId: id,
  pingStaff: z.boolean(),
  enabled: z.boolean(),
  questions: z.array(questionSchema).min(1).max(5),
});
export type TicketTypeInput = z.infer<typeof ticketTypeSchema>;
