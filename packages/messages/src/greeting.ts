import { z } from "zod";
import type { Block, Template } from "./schema";

const text = (max: number) => z.string().trim().max(max);
const url = z.union([z.literal(""), text(500).regex(/^https?:\/\//, "URL phải bắt đầu bằng http(s)")]);

export const greetingSchema = z.object({
  enabled: z.boolean(),
  title: text(200),
  content: text(2000).min(1),
  banner: url,
  showAvatar: z.boolean(),
  footer: text(300),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  buttonLabel: text(80),
  buttonUrl: url,
});
export type Greeting = z.infer<typeof greetingSchema>;
export type GreetingKind = "welcome" | "goodbye";

const base = { banner: "", showAvatar: true, footer: "", buttonLabel: "", buttonUrl: "" };
export const DEFAULT_GREETINGS: Record<GreetingKind, Greeting> = {
  welcome: {
    ...base, enabled: true, color: "#5865f2", title: "Chào mừng {user}!",
    content: "Bạn là thành viên thứ **{member_count}**.\nIP: `{ip}`\nPhiên bản: `{version}`",
  },
  goodbye: {
    ...base, enabled: false, color: "#c56f44", title: "Tạm biệt {user}",
    content: "{server} còn **{member_count}** thành viên.",
  },
};

export function greetingTemplate(g: Greeting): Template {
  const texts = [g.title && `## ${g.title}`, g.content].filter(Boolean);
  const blocks: Block[] = g.showAvatar
    ? [{ type: "section", texts, thumbnail: "{userAvatar}" }]
    : texts.map((content) => ({ type: "text", content }));
  if (g.banner) blocks.push({ type: "gallery", urls: [g.banner] });
  if (g.footer) blocks.push({ type: "text", content: `-# ${g.footer}` });
  if (g.buttonLabel && g.buttonUrl) blocks.push({ type: "links", buttons: [{ label: g.buttonLabel, url: g.buttonUrl }] });
  return { accentColor: parseInt(g.color.slice(1), 16), blocks };
}
