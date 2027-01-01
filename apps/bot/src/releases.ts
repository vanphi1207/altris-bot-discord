import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, FileBuilder,
  MessageFlags, TextDisplayBuilder, type ButtonInteraction, type Client,
} from "discord.js";
import { Worker } from "bullmq";
import { db } from "@mc/db";
import { loadFile } from "@mc/storage";
import { RELEASE_QUEUE, redisConnection, type ReleaseJob } from "@mc/queue";

const text = (content: string) => new TextDisplayBuilder().setContent(content);

export function startReleaseWorker(client: Client<true>, guildId: string) {
  const worker = new Worker<ReleaseJob>(RELEASE_QUEUE, async (job) => {
    const f = await db.fileAsset.findUniqueOrThrow({ where: { id: job.data.fileId } });
    if (f.publishStatus === "PUBLISHED") return;
    const channel = await client.channels.fetch(job.data.channelId);
    if (!channel?.isSendable() || channel.isDMBased() || channel.guildId !== guildId) {
      throw new Error("Kênh phát hành không hợp lệ");
    }
    const button = new ButtonBuilder().setCustomId(`dl:${f.id}`).setLabel("Tải xuống").setStyle(ButtonStyle.Primary);
    const box = new ContainerBuilder()
      .addTextDisplayComponents(
        text(`## ${f.product} ${f.version}\n${f.changelog}`),
        text(f.roleId ? `-# Dành cho <@&${f.roleId}>` : "-# Miễn phí"),
      )
      .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(button));
    await channel.send({
      components: [box], flags: "IsComponentsV2", allowedMentions: { parse: [] },
      nonce: `rel-${job.id}`, enforceNonce: true,
    });
    await db.fileAsset.update({ where: { id: f.id }, data: { publishStatus: "PUBLISHED" } });
  }, { connection: redisConnection() });
  worker.on("failed", async (job, err) => {
    console.error("Đăng bản phát hành lỗi:", err.message);
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await db.fileAsset
        .updateMany({ where: { id: job.data.fileId, publishStatus: "PENDING" }, data: { publishStatus: "FAILED" } })
        .catch(console.error);
    }
  });
  worker.on("error", (err) => console.error("Redis:", err.message));
}

export async function handleDownload(i: ButtonInteraction<"cached">) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const id = Number(i.customId.slice(3));
  const f = await db.fileAsset.findUnique({ where: { id } });
  if (!f) return void (await i.editReply("File không còn tồn tại."));

  // Kiểm tra role ngay lúc bấm, nên thu hồi role là mất quyền tải
  if (f.roleId && !i.member.roles.cache.has(f.roleId)) {
    return void (await i.editReply("Bạn chưa có role mua sản phẩm này."));
  }
  const recent = await db.download.count({
    where: { userId: i.user.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
  });
  if (recent >= 5) return void (await i.editReply("Bạn tải quá nhanh, hãy thử lại sau một phút."));

  const attachment = new AttachmentBuilder(await loadFile(f.storageKey), { name: f.fileName });
  await i.editReply({
    components: [new FileBuilder().setURL(`attachment://${f.fileName}`)],
    files: [attachment],
    flags: MessageFlags.IsComponentsV2,
  });
  await db.download.create({ data: { fileId: f.id, userId: i.user.id } });
}
