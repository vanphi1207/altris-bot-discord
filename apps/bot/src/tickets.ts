import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MessageFlags,
  PermissionFlagsBits as P, TextDisplayBuilder, DiscordAPIError, RESTJSONErrorCodes,
  ModalBuilder, TextInputBuilder, TextInputStyle, type TextChannel,
  type ButtonInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction,
} from "discord.js";
import { db } from "@mc/db";
import { dropFiles, keepFile, type SavedFile } from "./attachments";

const TYPES: Record<string, string> = { support: "Hỗ trợ", purchase: "Mua hàng", appeal: "Kháng án" };
const MEMBER = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];

/** Chặn bấm liên tiếp tạo ra nhiều kênh (đủ dùng khi chỉ chạy một tiến trình bot) */
const opening = new Set<string>();

export const isUnknownChannel = (err: unknown) =>
  err instanceof DiscordAPIError && err.code === RESTJSONErrorCodes.UnknownChannel;

/** Đóng bản ghi của kênh đã bị xóa. Không làm gì nếu kênh không phải ticket đang mở */
export async function markChannelDeleted(channelId: string, actorId: string) {
  const ticket = await db.ticket.findFirst({ where: { channelId, status: "OPEN" } });
  if (!ticket) return;
  const { count } = await db.ticket.updateMany({
    where: { id: ticket.id, status: "OPEN" },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  if (count) await db.auditLog.create({ data: { actorId, action: `ticket.channel-deleted:${ticket.id}` } });
}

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

  await db.auditLog.create({ data: { actorId: i.user.id, action: "bot.ticket-panel" } });

  const buttons = Object.entries(TYPES).map(([type, label]) =>
    new ButtonBuilder().setCustomId(`ticket:open:${type}`).setLabel(label).setStyle(ButtonStyle.Secondary));
  await i.channel.send({
    components: [card("## Mở ticket\nChọn loại yêu cầu. Chỉ bạn và staff đọc được ticket.", ...buttons)],
    flags: MessageFlags.IsComponentsV2,
  });
  await i.reply({ content: "Đã đăng bảng ticket.", flags: MessageFlags.Ephemeral });
}

type TicketInteraction = ButtonInteraction<"cached"> | ModalSubmitInteraction<"cached">;

export async function handleTicket(i: TicketInteraction) {
  const [, action, type = ""] = i.customId.split(":");
  const validType = Object.hasOwn(TYPES, type);

  // Modal phải là phản hồi đầu tiên, nên mở trước khi deferReply
  if (i.isButton() && action === "open" && validType) return i.showModal(ticketForm(type));

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (i.isButton()) {
    if (action === "claim") return claimTicket(i);
    if (action === "close") return closeTicket(i);
    return;
  }
  if (action !== "form" || !validType) return;

  if (opening.has(i.user.id)) return void (await i.editReply("Ticket của bạn đang được tạo."));
  opening.add(i.user.id);
  try {
    await openTicket(i, type);
  } finally {
    opening.delete(i.user.id);
  }
}

function ticketForm(type: string) {
  const row = (id: string, label: string, style: TextInputStyle, max: number) =>
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(true));
  return new ModalBuilder()
    .setCustomId(`ticket:form:${type}`)
    .setTitle(`Mở ticket: ${TYPES[type]}`)
    .addComponents(
      row("subject", "Tiêu đề", TextInputStyle.Short, 100),
      row("detail", "Mô tả chi tiết", TextInputStyle.Paragraph, 1500),
    );
}

async function staffCheck(i: ButtonInteraction<"cached">) {
  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  return !!config?.ticketStaffRoleId && i.member.roles.cache.has(config.ticketStaffRoleId);
}

async function claimTicket(i: ButtonInteraction<"cached">) {
  if (!(await staffCheck(i))) return void (await i.editReply("Chỉ staff mới nhận xử lý được."));
  // Điều kiện claimerId: null để hai staff bấm cùng lúc chỉ một người nhận
  const { count } = await db.ticket.updateMany({
    where: { channelId: i.channelId, status: "OPEN", claimerId: null },
    data: { claimerId: i.user.id },
  });
  if (!count) return void (await i.editReply("Ticket đã có người nhận hoặc đã đóng."));
  if (i.channel?.isSendable()) {
    await i.channel.send({ content: `<@${i.user.id}> đã nhận xử lý ticket này.`, allowedMentions: { parse: [] } });
  }
  await i.editReply("Bạn đã nhận ticket.");
}

/** Tin Components V2 không có content, nên gom chữ từ các khối Text Display */
function textOf(nodes: unknown[]): string {
  return (nodes as { content?: string; components?: unknown[] }[])
    .map((n) => n.content ?? textOf(n.components ?? []))
    .filter(Boolean)
    .join("\n");
}

/** Lưu transcript rồi mới đóng. Trả về false nếu ticket đã được đóng trước đó */
export async function archiveTicket(channel: TextChannel, ticketId: number, actorId: string) {
  const saved: SavedFile[] = [];
  let count = 0;
  try {
    const transcript = await collect(channel, saved);
    ({ count } = await db.ticket.updateMany({
      where: { id: ticketId, status: "OPEN" },
      data: { status: "CLOSED", closedAt: new Date(), transcript },
    }));
  } finally {
    if (!count) await dropFiles(saved); // không lưu được transcript thì không để lại file mồ côi
  }
  if (!count) return false;
  await db.auditLog.create({ data: { actorId, action: `ticket.close:${ticketId}` } });
  setTimeout(() => channel.delete(`Đóng ticket #${ticketId}`).catch(console.error), 5000);
  return true;
}

/** Lấy toàn bộ tin trong kênh, mỗi lượt tối đa 100 */
async function collect(channel: TextChannel, saved: SavedFile[]) {
  const all = [];
  let before: string | undefined;
  for (;;) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    all.push(...batch.values());
    if (batch.size < 100) break;
    before = batch.lastKey();
  }
  const lines = [];
  // Tải lần lượt, không tải song song, để giữ mức dùng RAM thấp
  for (const m of all.reverse()) {
    const files: SavedFile[] = [];
    for (const a of m.attachments.values()) {
      const file = await keepFile(a);
      files.push(file);
      saved.push(file);
    }
    lines.push({
      authorId: m.author.id,
      author: m.author.username,
      at: m.createdAt.toISOString(),
      content: m.content || textOf(m.components.map((c) => c.toJSON())),
      files,
    });
  }
  return lines;
}

async function openTicket(i: ModalSubmitInteraction<"cached">, type: string) {
  const subject = i.fields.getTextInputValue("subject");
  const detail = i.fields.getTextInputValue("detail");
  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  const staffId = config?.ticketStaffRoleId;
  if (!config?.ticketCategoryId || !staffId) return void (await i.editReply("Ticket chưa được cấu hình."));

  const existing = await db.ticket.findFirst({ where: { openerId: i.user.id, status: "OPEN" } });
  if (existing) {
    // Chỉ coi là đã xóa khi Discord báo Unknown Channel; lỗi mạng hay thiếu quyền thì ném ra
    const alive = existing.channelId
      ? await i.guild.channels.fetch(existing.channelId).catch((err) => {
          if (isUnknownChannel(err)) return null;
          throw err;
        })
      : null;
    if (alive) return void (await i.editReply(`Bạn đang có ticket mở: <#${existing.channelId}>`));
    // Kênh đã bị xóa tay: đóng bản ghi cũ để người dùng không bị kẹt
    await db.ticket.update({ where: { id: existing.id }, data: { status: "CLOSED", closedAt: new Date() } });
  }

  const ticket = await db.ticket.create({ data: { type, openerId: i.user.id, subject } });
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
    const claim = new ButtonBuilder().setCustomId("ticket:claim").setLabel("Nhận xử lý").setStyle(ButtonStyle.Primary);
    await channel.send({
      components: [card(`## ${TYPES[type]} #${ticket.id}\n<@${i.user.id}> · <@&${staffId}>\n**${subject}**\n${detail}`, claim, close)],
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
  if (i.user.id !== ticket.openerId && !(await staffCheck(i))) {
    return void (await i.editReply("Bạn không có quyền đóng ticket này."));
  }
  const channel = i.channel;
  if (channel?.type !== ChannelType.GuildText) return;

  // Lưu transcript lỗi thì hàm ném ra ở đây và kênh vẫn còn
  if (!(await archiveTicket(channel, ticket.id, i.user.id))) {
    return void (await i.editReply("Ticket này đã đóng."));
  }
  await i.editReply("Đã lưu transcript. Kênh sẽ bị xóa sau 5 giây.");
}
