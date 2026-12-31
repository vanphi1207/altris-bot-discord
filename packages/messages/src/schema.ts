import { z } from "zod";

const url = z.string().url().regex(/^https?:\/\//, "URL phải bắt đầu bằng http(s)");
const text = z.string().min(1).max(4000);

const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), content: text }),
  z.object({ type: z.literal("separator"), large: z.boolean().optional() }),
  z.object({ type: z.literal("section"), texts: z.array(text).min(1).max(3), thumbnail: url }),
  z.object({ type: z.literal("gallery"), urls: z.array(url).min(1).max(10) }),
  z.object({
    type: z.literal("links"),
    buttons: z.array(z.object({ label: z.string().min(1).max(80), url })).min(1).max(5),
  }),
]);

export const templateSchema = z.object({
  accentColor: z.number().int().min(0).max(0xffffff).optional(),
  blocks: z.array(block).min(1),
});

export type Template = z.infer<typeof templateSchema>;
export type Block = Template["blocks"][number];
