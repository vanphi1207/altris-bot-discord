import { escapeMarkdown, type Client, type GuildMember, type PartialGuildMember } from "discord.js";
import { Worker } from "bullmq";
import { db } from "@mc/db";
import { DEFAULT_GREETINGS, greetingSchema, greetingTemplate, render, type GreetingKind } from "@mc/messages";
import { GREETING_QUEUE, redisConnection, type GreetingJob } from "@mc/queue";

type Member = GuildMember | PartialGuildMember;

/** Dùng chung cho /preview, gửi thử và tin thật */
export async function buildGreeting(member: Member, kind: GreetingKind) {
  const config = await db.guildConfig.findUnique({ where: { guildId: member.guild.id } });
  const greeting = greetingSchema.catch(DEFAULT_GREETINGS[kind]).parse(config?.[kind]);
  const container = render(greetingTemplate(greeting), {
    user: escapeMarkdown(member.displayName),
    user_mention: `<@${member.id}>`,
    userAvatar: member.displayAvatarURL({ extension: "png", size: 256 }),
    server: escapeMarkdown(member.guild.name),
    member_count: member.guild.memberCount,
    ip: config?.serverIp ?? "chưa cấu hình",
    version: config?.version ?? "chưa cấu hình",
  });
  const channelId = kind === "welcome" ? config?.welcomeChannelId : config?.goodbyeChannelId;
  return { container, channelId, enabled: greeting.enabled };
}

/** force: gửi thử thì gửi cả khi mẫu đang tắt */
export async function sendGreeting(member: Member, kind: GreetingKind, force = false) {
  const { container, channelId, enabled } = await buildGreeting(member, kind);
  if (!channelId || (!enabled && !force)) return;
  const channel = await member.guild.channels.fetch(channelId);
  if (!channel?.isSendable()) throw new Error(`Không gửi được vào kênh ${channelId}`);
  await channel.send({
    components: [container],
    flags: "IsComponentsV2",
    // Chỉ ping người mới vào; tin tạm biệt không ping ai
    allowedMentions: { users: kind === "welcome" ? [member.id] : [] },
  });
}

export function startGreetingTestWorker(client: Client<true>, guildId: string) {
  const worker = new Worker<GreetingJob>(GREETING_QUEUE, async (job) => {
    const guild = await client.guilds.fetch(guildId);
    await sendGreeting(await guild.members.fetch(job.data.userId), job.data.kind, true);
  }, { connection: redisConnection() });
  worker.on("failed", (_job, err) => console.error("Gửi thử thất bại:", err.message));
  worker.on("error", (err) => console.error("Redis:", err.message));
}
