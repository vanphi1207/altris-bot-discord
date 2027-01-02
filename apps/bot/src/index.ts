import { Client, Events, GatewayIntentBits, Partials } from "discord.js";
import { db } from "@mc/db";
import { suggestTemplates } from "./announce-command";
import { startAnnounceWorker } from "./announce";
import { commands, handleCommand } from "./commands";
import { startDirectorySync } from "./directory";
import { sendGreeting, startGreetingTestWorker } from "./welcome";
import { startIdleCloser } from "./idle";
import { handleDownload, startReleaseWorker } from "./releases";
import { startReportWorker, submitReport } from "./reports";
import { safeReply } from "./reply";
import { handleTicket, markChannelDeleted } from "./tickets";

const { DISCORD_TOKEN, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) throw new Error("Thiếu DISCORD_TOKEN hoặc GUILD_ID trong .env");

// GuildMembers là intent đặc quyền, phải bật trong Developer Portal
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  // Để vẫn nhận sự kiện rời server của thành viên chưa có trong cache
  partials: [Partials.GuildMember] });

client.once(Events.ClientReady, async (c) => {
  // Lệnh đăng ký theo guild nên hiện ngay
  await c.application.commands.set(commands, GUILD_ID);
  await db.guildConfig.upsert({ where: { guildId: GUILD_ID }, update: {}, create: { guildId: GUILD_ID } });
  startAnnounceWorker(c, GUILD_ID);
  startIdleCloser(c, GUILD_ID);
  startDirectorySync(c, GUILD_ID);
  startGreetingTestWorker(c, GUILD_ID);
  startReleaseWorker(c, GUILD_ID);
  startReportWorker(c);
  console.log(`Bot online: ${c.user.tag}`);
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (member.guild.id !== GUILD_ID || member.user.bot) return;
  try {
    await sendGreeting(member, "welcome");
  } catch (err) {
    console.error("Lỗi gửi tin chào mừng:", err);
  }
});

client.on(Events.GuildMemberRemove, async (member) => {
  if (member.guild.id !== GUILD_ID || member.user.bot) return;
  await sendGreeting(member, "goodbye").catch((err) => console.error("Lỗi gửi tin tạm biệt:", err));
});

client.on(Events.ChannelDelete, async (channel) => {
  if (channel.isDMBased() || channel.guildId !== GUILD_ID) return;
  await markChannelDeleted(channel.id, client.user!.id).catch(console.error);
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.inCachedGuild() || i.guildId !== GUILD_ID) return;
  if (i.isAutocomplete()) {
    if (i.commandName === "thongbao") await suggestTemplates(i).catch(console.error);
    return;
  }
  let failed = "Có lỗi, xem log của bot.";
  try {
    if ((i.isButton() || i.isModalSubmit()) && i.customId.startsWith("ticket:")) {
      failed = "Không xử lý được ticket. Staff hãy xem log của bot.";
      await handleTicket(i);
    } else if (i.isModalSubmit() && i.customId === "report:form") {
      failed = "Không lưu được báo cáo, hãy thử lại.";
      await submitReport(i);
    } else if (i.isButton() && i.customId.startsWith("dl:")) {
      failed = "Không tải được file, hãy báo staff.";
      await handleDownload(i);
    } else if (i.isChatInputCommand()) {
      await handleCommand(i);
    }
  } catch (err) {
    console.error(err);
    if (i.isRepliable()) await safeReply(i, failed);
  }
});

// Lưới an toàn cuối: ghi log thay vì để một lỗi lọt lưới làm tắt bot
client.on(Events.Error, (err) => console.error("Lỗi Discord client:", err));
process.on("unhandledRejection", (err) => console.error("Lỗi chưa được bắt:", err));

await client.login(DISCORD_TOKEN);
