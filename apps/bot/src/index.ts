import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { db } from "@mc/db";
import { startAnnounceWorker } from "./announce";
import { commands, handleCommand } from "./commands";
import { sendWelcome } from "./welcome";
import { startIdleCloser } from "./idle";
import { handleDownload, startReleaseWorker } from "./releases";
import { startReportWorker, submitReport } from "./reports";
import { handleTicket } from "./tickets";

const { DISCORD_TOKEN, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) throw new Error("Thiếu DISCORD_TOKEN hoặc GUILD_ID trong .env");

// GuildMembers là intent đặc quyền, phải bật trong Developer Portal
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });

client.once(Events.ClientReady, async (c) => {
  // Lệnh đăng ký theo guild nên hiện ngay
  await c.application.commands.set(commands, GUILD_ID);
  await db.guildConfig.upsert({ where: { guildId: GUILD_ID }, update: {}, create: { guildId: GUILD_ID } });
  startAnnounceWorker(c, GUILD_ID);
  startIdleCloser(c);
  startReleaseWorker(c, GUILD_ID);
  startReportWorker(c);
  console.log(`Bot online: ${c.user.tag}`);
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (member.guild.id !== GUILD_ID || member.user.bot) return;
  try {
    await sendWelcome(member);
  } catch (err) {
    console.error("Lỗi gửi tin chào mừng:", err);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.inCachedGuild() || i.guildId !== GUILD_ID) return;
  if ((i.isButton() || i.isModalSubmit()) && i.customId.startsWith("ticket:")) {
    try {
      await handleTicket(i);
    } catch (err) {
      console.error(err);
      const content = "Không xử lý được ticket. Staff hãy xem log của bot.";
      if (i.deferred) await i.editReply(content);
      else if (!i.replied) await i.reply({ content, flags: MessageFlags.Ephemeral });
    }
    return;
  }
  if (i.isModalSubmit() && i.customId === "report:form") {
    try {
      await submitReport(i);
    } catch (err) {
      console.error(err);
      if (i.deferred) await i.editReply("Không lưu được báo cáo, hãy thử lại.");
    }
    return;
  }
  if (i.isButton() && i.customId.startsWith("dl:")) {
    try {
      await handleDownload(i);
    } catch (err) {
      console.error(err);
      if (i.deferred) await i.editReply("Không tải được file, hãy báo staff.");
    }
    return;
  }
  if (!i.isChatInputCommand()) return;
  try {
    await handleCommand(i);
  } catch (err) {
    console.error(err);
    if (!i.replied) await i.reply({ content: "Có lỗi, xem log của bot.", flags: MessageFlags.Ephemeral });
  }
});

await client.login(DISCORD_TOKEN);
