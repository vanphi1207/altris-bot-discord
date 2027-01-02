import {
  ApplicationCommandOptionType as Option, ChannelType, ContainerBuilder, MessageFlags,
  PermissionFlagsBits, TextDisplayBuilder,
  type ApplicationCommandDataResolvable, type ChatInputCommandInteraction,
} from "discord.js";
import { db } from "@mc/db";
import { announceCommand } from "./announce-command";
import { openReportForm } from "./reports";
import { buildGreeting } from "./welcome";
import { setupTicketPanel } from "./tickets";

const manageGuild = PermissionFlagsBits.ManageGuild;

export const commands: ApplicationCommandDataResolvable[] = [
  {
    name: "report",
    description: "Báo cáo người chơi hoặc lỗi",
    options: [{ name: "evidence", description: "Ảnh bằng chứng (tối đa 8 MB)", type: Option.Attachment }],
  },
  {
    name: "ticket-panel",
    description: "Đăng bảng mở ticket vào kênh này",
    defaultMemberPermissions: manageGuild,
    options: [
      { name: "category", description: "Danh mục chứa ticket", type: Option.Channel, channelTypes: [ChannelType.GuildCategory], required: true },
      { name: "staff", description: "Role xử lý ticket", type: Option.Role, required: true },
    ],
  },
  {
    name: "thongbao",
    description: "Gửi thông báo từ thư viện mẫu",
    defaultMemberPermissions: manageGuild,
    options: [
      { name: "mau", description: "Mẫu cần gửi", type: Option.String, required: true, autocomplete: true },
      { name: "kenh", description: "Kênh đăng", type: Option.Channel, channelTypes: [ChannelType.GuildText], required: true },
      { name: "sau_phut", description: "Hẹn sau bao nhiêu phút", type: Option.Integer, minValue: 1, maxValue: 43200 },
    ],
  },
  { name: "ping", description: "Kiểm tra bot và database" },
  { name: "preview", description: "Xem thử tin chào mừng", defaultMemberPermissions: manageGuild },
  {
    name: "config",
    description: "Cấu hình tin chào mừng",
    defaultMemberPermissions: manageGuild,
    options: [
      { name: "channel", description: "Kênh chào mừng", type: Option.Channel, channelTypes: [ChannelType.GuildText] },
      { name: "ip", description: "IP máy chủ Minecraft", type: Option.String, maxLength: 100 },
      { name: "version", description: "Phiên bản Minecraft", type: Option.String, maxLength: 50 },
    ],
  },
];

const box = (content: string) => ({
  components: [new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content))],
  flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
} as const);

export async function handleCommand(i: ChatInputCommandInteraction<"cached">) {
  if (i.commandName === "report") {
    await openReportForm(i);
  } else if (i.commandName === "thongbao") {
    await announceCommand(i);
  } else if (i.commandName === "ticket-panel") {
    await setupTicketPanel(i);
  } else if (i.commandName === "ping") {
    await db.$queryRaw`SELECT 1`;
    await i.reply(box(`### Pong!\nGateway: ${i.client.ws.ping} ms\nDatabase: OK`));
  } else if (i.commandName === "preview") {
    const { container } = await buildGreeting(i.member, "welcome");
    await i.reply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  } else if (i.commandName === "config") {
    const data = {
      welcomeChannelId: i.options.getChannel("channel")?.id,
      serverIp: i.options.getString("ip") ?? undefined,
      version: i.options.getString("version") ?? undefined,
    };
    const config = await db.guildConfig.upsert({
      where: { guildId: i.guildId },
      update: data,
      create: { guildId: i.guildId, ...data },
    });
    await db.auditLog.create({ data: { actorId: i.user.id, action: "bot.config" } });
    await i.reply(box([
      "### Cấu hình hiện tại",
      `Kênh: ${config.welcomeChannelId ? `<#${config.welcomeChannelId}>` : "chưa đặt"}`,
      `IP: ${config.serverIp ?? "chưa đặt"}`,
      `Phiên bản: ${config.version ?? "chưa đặt"}`,
    ].join("\n")));
  }
}
