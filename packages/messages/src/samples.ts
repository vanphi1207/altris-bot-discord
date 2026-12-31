import type { Template } from "./schema";

export const welcomeTemplate: Template = {
  accentColor: 0x5865f2,
  blocks: [
    {
      type: "section",
      texts: ["## Chào mừng {user}!", "Bạn là thành viên thứ **{memberCount}**."],
      thumbnail: "{userAvatar}",
    },
    { type: "separator" },
    { type: "text", content: "IP: `{serverIp}`\nPhiên bản: `{version}`" },
  ],
};
