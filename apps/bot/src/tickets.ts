import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MessageFlags,
  PermissionFlagsBits as P, TextDisplayBuilder, DiscordAPIError, RESTJSONErrorCodes,
  ModalBuilder, TextInputBuilder, TextInputStyle, type TextChannel,
  type ButtonInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction,
} from "discord.js";
import { db } from "@mc/db";
import { ticketTypeSchema, type TicketTypeInput } from "@mc/messages";
import { dropFiles, keepFile, type SavedFile } from "./attachments";

const STYLES = {
  primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary,
  success: ButtonStyle.Success, danger: ButtonStyle.Danger,
};

async function findType(id: string): Promise<TicketTypeInput | undefined> {
  const row = await db.ticketType.findUnique({ where: { id } });
  return ticketTypeSchema.safeParse(row?.data).data;
}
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
  const box = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content));
  // Mỗi hàng tối đa 5 nút
  for (let n = 0; n < buttons.length; n += 5) {
    box.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons.slice(n, n + 5)));
  }
  return box;
}

export async function setupTicketPanel(i: ChatInputCommandInteraction<"cached">) {
  if (!i.channel?.isSendable()) throw new Error("Không gửi được vào kênh này");
  const data = {
    ticketCategoryId: i.options.getChannel("category", true).id,
    ticketStaffRoleId: i.options.getRole("staff", true).id,
  };
  await db.guildConfig.upsert({ where: { guildId: i.guildId }, update: data, create: { guildId: i.guildId, ...data } });

  await db.auditLog.create({ data: { actorId: i.user.id, action: "bot.ticket-panel" } });

  const rows = await db.ticketType.findMany({ orderBy: { createdAt: "asc" } });
  const buttons = rows.flatMap((r) => {
    const t = ticketTypeSchema.safeParse(r.data).data;
    if (!t?.enabled) return [];
    const button = new ButtonBuilder().setCustomId(`ticket:open:${r.id}`).setLabel(t.name).setStyle(STYLES[t.style]);
    return [t.emoji ? button.setEmoji(t.emoji) : button];
  }).slice(0, 20);
  if (!buttons.length) {
    return void (await i.reply({ content: "Chưa có loại ticket nào đang bật.", flags: MessageFlags.Ephemeral }));
  }
  await i.channel.send({
    components: [card("## Mở ticket\nChọn loại yêu cầu. Chỉ bạn và staff đọc được ticket.", ...buttons)],
    flags: MessageFlags.IsComponentsV2,
  });
  await i.reply({ content: "Đã đăng bảng ticket.", flags: MessageFlags.Ephemeral });
}

type TicketInteraction = ButtonInteraction<"cached"> | ModalSubmitInteraction<"cached">;

export async function handleTicket(i: TicketInteraction) {
  const [, action, typeId = ""] = i.customId.split(":");
  const type = typeId ? await findType(typeId) : undefined;

  // Modal phải là phản hồi đầu tiên, nên mở trước khi deferReply
  if (i.isButton() && action === "open") {
    if (type?.enabled) return i.showModal(ticketForm(typeId, type));
    return void (await i.reply({ content: "Loại ticket này không còn dùng được.", flags: MessageFlags.Ephemeral }));
  }

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (i.isButton()) {
    if (action === "claim") return claimTicket(i);
    if (action === "close") return closeTicket(i);
    return;
  }
  if (action !== "form") return;
  if (!type?.enabled) return void (await i.editReply("Loại ticket này không còn dùng được."));

  if (opening.has(i.user.id)) return void (await i.editReply("Ticket của bạn đang được tạo."));
  opening.add(i.user.id);
  try {
    await openTicket(i, typeId, type);
  } finally {
    opening.delete(i.user.id);
  }
}

function ticketForm(typeId: string, type: TicketTypeInput) {
  return new ModalBuilder()
    .setCustomId(`ticket:form:${typeId}`)
    .setTitle(`Mở ticket: ${type.name}`.slice(0, 45))
    .addComponents(type.questions.map((q, n) =>
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder().setCustomId(`q${n}`).setLabel(q.label).setRequired(q.required)
          .setStyle(q.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
          // 5 câu x 600 ký tự vẫn dưới giới hạn 4000 của một tin
          .setMaxLength(q.long ? 600 : 100))));
}

/** Role của loại ticket đó, nếu không đặt thì dùng role chung */
async function staffCheck(i: ButtonInteraction<"cached">) {
  const ticket = await db.ticket.findFirst({ where: { channelId: i.channelId }, orderBy: { id: "desc" } });
  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  const roleId = (ticket && (await findType(ticket.type))?.staffRoleId) || config?.ticketStaffRoleId;
  return !!roleId && i.member.roles.cache.has(roleId);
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

async function openTicket(i: ModalSubmitInteraction<"cached">, typeId: string, type: TicketTypeInput) {
  const answers = type.questions.map((q, n) => {
    // Form có thể mở trước khi câu hỏi bị sửa, nên ô thiếu thì coi như trống
    const field = i.fields.fields.get(`q${n}`);
    return { label: q.label, value: field && "value" in field ? String(field.value) : "" };
  });
  const subject = (answers.find((a) => a.value)?.value ?? type.name).slice(0, 100);
  const config = await db.guildConfig.findUnique({ where: { guildId: i.guildId } });
  const staffId = type.staffRoleId || config?.ticketStaffRoleId;
  const parent = type.categoryId || config?.ticketCategoryId;
  if (!parent || !staffId) return void (await i.editReply("Ticket chưa được cấu hình."));

  const open = await db.ticket.findMany({ where: { openerId: i.user.id, status: "OPEN" } });
  const alive: string[] = [];
  for (const t of open) {
    // Chỉ coi là đã xóa khi Discord báo Unknown Channel; lỗi mạng hay thiếu quyền thì ném ra
    const channel = t.channelId
      ? await i.guild.channels.fetch(t.channelId).catch((err) => {
          if (isUnknownChannel(err)) return null;
          throw err;
        })
      : null;
    if (channel) alive.push(`<#${channel.id}>`);
    else await db.ticket.update({ where: { id: t.id }, data: { status: "CLOSED", closedAt: new Date() } });
  }
  if (alive.length >= (config?.ticketLimit ?? 1)) {
    return void (await i.editReply(`Bạn đã đạt số ticket mở tối đa: ${alive.join(" ")}`));
  }

  const ticket = await db.ticket.create({ data: { type: typeId, openerId: i.user.id, subject } });
  try {
    const channel = await i.guild.channels.create({
      name: `${type.prefix}-${ticket.id}`,
      type: ChannelType.GuildText,
      parent,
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
    const body = answers.filter((a) => a.value).map((a) => `**${a.label}**\n${a.value}`).join("\n");
    const header = `## ${type.name} #${ticket.id}\n<@${i.user.id}> · <@&${staffId}>`;
    await channel.send({
      components: [card([header, type.intro, body].filter(Boolean).join("\n"), claim, close)],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { users: [i.user.id], roles: type.pingStaff ? [staffId] : [] },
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
