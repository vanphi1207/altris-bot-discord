import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MessageFlags,
  PermissionFlagsBits as P, TextDisplayBuilder,
  type ButtonInteraction, type ChatInputCommandInteraction,
} from "discord.js";
import { db } from "@mc/db";

const TYPES: Record<string, string> = { support: "Hỗ trợ", purchase: "Mua hàng", appeal: "Kháng án" };
const MEMBER = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];

/** Chặn bấm liên tiếp tạo ra nhiều kênh (đủ dùng khi chỉ chạy một tiến trình bot) */
const opening = new Set<string>();

function card(content: string, ...buttons: ButtonBuilder[]) {
  return new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
    .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons));
}

export async function setupTicketPanel(i: ChatInputCommandInteraction<"cached">) {
  if (!i.channel?.isSendable()) throw new Error("Không gửi được vào kênh này");
  const data = {
    ticketCategoryId: i.options.getChannel("category", true).id,
    ticketStaffRoleId: i.options.getRole("staff", true).id,
  };
  await db.guildConfig.upsert({ where: { guildId: i.guildId }, update: data, create: { guildId: i.guildId, ...data } });

  const buttons = Object.entries(TYPES).map(([type, label]) =>
    new ButtonBuilder().setCustomId(`ticket:open:${type}`).setLabel(label).setStyle(ButtonStyle.Secondary));
  await i.channel.send({
    components: [card("## Mở ticket\nChọn loại yêu cầu. Chỉ bạn và staff đọc được ticket.", ...buttons)],
    flags: MessageFlags.IsComponentsV2,
  });
  await i.reply({ content: "Đã đăng bảng ticket.", flags: MessageFlags.Ephemeral });
}

export async function handleTicketButton(i: ButtonInteraction<"cached">) {
  const [, action, type] = i.customId.split(":");
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (action === "close") return closeTicket(i);
  if (action !== "open" || !type || !Object.hasOwn(TYPES, type)) return;

  if (opening.has(i.user.id)) return void (await i.editReply("Ticket của bạn đang được tạo."));
  opening.add(i.user.id);
  try {
    await openTicket(i, type);
  } finally {
    opening.delete(i.user.id);
  }
}

async function openTicket(i: ButtonInteraction<"cached">, type: string) {
  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  const staffId = config?.ticketStaffRoleId;
  if (!config?.ticketCategoryId || !staffId) return void (await i.editReply("Ticket chưa được cấu hình."));

  const existing = await db.ticket.findFirst({ where: { openerId: i.user.id, status: "OPEN" } });
  if (existing?.channelId && (await i.guild.channels.fetch(existing.channelId).catch(() => null))) {
    return void (await i.editReply(`Bạn đang có ticket mở: <#${existing.channelId}>`));
  }
  // Kênh đã bị xóa tay: đóng bản ghi cũ để người dùng không bị kẹt
  if (existing) await db.ticket.update({ where: { id: existing.id }, data: { status: "CLOSED", closedAt: new Date() } });

  const ticket = await db.ticket.create({ data: { type, openerId: i.user.id } });
  try {
    const channel = await i.guild.channels.create({
      name: `${type}-${ticket.id}`,
      type: ChannelType.GuildText,
      parent: config.ticketCategoryId,
      permissionOverwrites: [
        { id: i.guildId, deny: [P.ViewChannel] }, // @everyone có id trùng id server
        { id: i.user.id, allow: MEMBER },
        { id: staffId, allow: MEMBER },
        { id: i.client.user.id, allow: [...MEMBER, P.ManageChannels] },
      ],
    });
    await db.ticket.update({ where: { id: ticket.id }, data: { channelId: channel.id } });
    const close = new ButtonBuilder().setCustomId("ticket:close").setLabel("Đóng ticket").setStyle(ButtonStyle.Danger);
    await channel.send({
      components: [card(`## ${TYPES[type]} #${ticket.id}\n<@${i.user.id}>, hãy mô tả vấn đề. <@&${staffId}> sẽ hỗ trợ bạn.`, close)],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { users: [i.user.id], roles: [staffId] },
    });
    await i.editReply(`Đã tạo ticket: <#${channel.id}>`);
  } catch (err) {
    await db.ticket.update({ where: { id: ticket.id }, data: { status: "CLOSED", closedAt: new Date() } });
    throw err;
  }
}

async function closeTicket(i: ButtonInteraction<"cached">) {
  const ticket = await db.ticket.findFirst({ where: { channelId: i.channelId, status: "OPEN" } });
  if (!ticket) return void (await i.editReply("Ticket này đã đóng."));

  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  const isStaff = !!config?.ticketStaffRoleId && i.member.roles.cache.has(config.ticketStaffRoleId);
  if (i.user.id !== ticket.openerId && !isStaff) return void (await i.editReply("Bạn không có quyền đóng ticket này."));

  if (i.channel?.type === ChannelType.GuildText) {
    await i.channel.permissionOverwrites.edit(ticket.openerId, { ViewChannel: false });
  }
  await db.ticket.update({ where: { id: ticket.id }, data: { status: "CLOSED", closedAt: new Date() } });
  await db.auditLog.create({ data: { actorId: i.user.id, action: `ticket.close:${ticket.id}` } });
  await i.editReply("Đã đóng ticket.");
}
