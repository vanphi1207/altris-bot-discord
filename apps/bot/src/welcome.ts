import type { GuildMember } from "discord.js";
import { db } from "@mc/db";
import { render, welcomeTemplate } from "@mc/messages";

/** Dùng chung cho /preview và tin chào mừng thật, để hai nơi luôn giống nhau */
export async function buildWelcome(member: GuildMember) {
  const config = await db.guildConfig.findUnique({ where: { guildId: member.guild.id } });
  const container = render(welcomeTemplate, {
    user: member.toString(),
    userAvatar: member.displayAvatarURL({ extension: "png", size: 256 }),
    memberCount: member.guild.memberCount,
    serverIp: config?.serverIp ?? "chưa cấu hình",
    version: config?.version ?? "chưa cấu hình",
  });
  return { container, channelId: config?.welcomeChannelId };
}

export async function sendWelcome(member: GuildMember) {
  const { container, channelId } = await buildWelcome(member);
  if (!channelId) return;
  const channel = await member.guild.channels.fetch(channelId);
  if (!channel?.isSendable()) throw new Error(`Không gửi được vào kênh ${channelId}`);
  await channel.send({
    components: [container],
    flags: "IsComponentsV2",
    allowedMentions: { users: [member.id] }, // chỉ ping đúng người mới vào
  });
}
