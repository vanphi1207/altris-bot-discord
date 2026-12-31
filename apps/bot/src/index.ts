import {
  Client, ContainerBuilder, Events, GatewayIntentBits,
  MessageFlags, TextDisplayBuilder,
} from "discord.js";
import { db } from "@mc/db";

const { DISCORD_TOKEN, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !GUILD_ID) throw new Error("Thiếu DISCORD_TOKEN hoặc GUILD_ID trong .env");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  // Lệnh đăng ký theo guild nên hiện ngay, không phải chờ như lệnh global
  await c.application.commands.set([{ name: "ping", description: "Kiểm tra bot và database" }], GUILD_ID);
  await db.guildConfig.upsert({ where: { guildId: GUILD_ID }, update: {}, create: { guildId: GUILD_ID } });
  console.log(`Bot online: ${c.user.tag}`);
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || i.guildId !== GUILD_ID || i.commandName !== "ping") return;
  try {
    await db.$queryRaw`SELECT 1`;
    const box = new ContainerBuilder().addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`### Pong!\nGateway: ${client.ws.ping} ms\nDatabase: OK`),
    );
    await i.reply({ components: [box], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  } catch (err) {
    console.error(err);
    await i.reply({ content: "Không kết nối được database.", flags: MessageFlags.Ephemeral });
  }
});

await client.login(DISCORD_TOKEN);
