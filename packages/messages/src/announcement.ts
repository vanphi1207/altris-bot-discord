import type { Block, Template } from "./schema";

export type AnnouncementInput = {
  content: string;
  imageUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  roleId?: string;
};

export function announcementTemplate(a: AnnouncementInput): Template {
  const blocks: Block[] = [];
  // Components V2 không có trường content, nên ping role nằm trong một khối chữ
  if (a.roleId) blocks.push({ type: "text", content: `<@&${a.roleId}>` });
  blocks.push({ type: "text", content: a.content });
  if (a.imageUrl) blocks.push({ type: "gallery", urls: [a.imageUrl] });
  if (a.buttonLabel && a.buttonUrl) {
    blocks.push({ type: "links", buttons: [{ label: a.buttonLabel, url: a.buttonUrl }] });
  }
  return { accentColor: 0x5865f2, blocks };
}
