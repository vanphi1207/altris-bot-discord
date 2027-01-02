import type { Block, Template } from "./schema";

export type AnnouncementInput = {
  content: string;
  imageUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  roleId?: string;
  userId?: string;
  accentColor?: number;
};

const mention = (roleId?: string, userId?: string) =>
  [roleId && `<@&${roleId}>`, userId && `<@${userId}>`].filter(Boolean).join(" ");

export function announcementTemplate(a: AnnouncementInput): Template {
  const blocks: Block[] = [];
  // Components V2 không có trường content, nên ping nằm trong một khối chữ
  const ping = mention(a.roleId, a.userId);
  if (ping) blocks.push({ type: "text", content: ping });
  blocks.push({ type: "text", content: a.content });
  if (a.imageUrl) blocks.push({ type: "gallery", urls: [a.imageUrl] });
  if (a.buttonLabel && a.buttonUrl) {
    blocks.push({ type: "links", buttons: [{ label: a.buttonLabel, url: a.buttonUrl }] });
  }
  return { accentColor: a.accentColor, blocks };
}

/** Chiều ngược lại, để điền form khi sửa tin */
export function announcementInput(t: Template, roleId?: string, userId?: string): AnnouncementInput {
  const input: AnnouncementInput = { content: "", roleId, userId, accentColor: t.accentColor };
  for (const b of t.blocks) {
    if (b.type === "text" && b.content !== mention(roleId, userId)) input.content = b.content;
    if (b.type === "gallery") input.imageUrl = b.urls[0];
    if (b.type === "links") {
      input.buttonLabel = b.buttons[0]?.label;
      input.buttonUrl = b.buttons[0]?.url;
    }
  }
  return input;
}
