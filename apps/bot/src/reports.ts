import {
  ActionRowBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Attachment,
  type ChatInputCommandInteraction,
  type Client,
  type ModalSubmitInteraction,
} from "discord.js";
import { Worker } from "bullmq";
import { db } from "@mc/db";
import { REPORT_QUEUE, redisConnection, type ReportJob } from "@mc/queue";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_BYTES = 8 * 1024 * 1024;

/** Giữ ảnh giữa lệnh /report và lúc gửi form; mất khi bot khởi động lại */
const pending = new Map<string, Attachment>();

export async function openReportForm(i: ChatInputCommandInteraction<"cached">) {
  const file = i.options.getAttachment("evidence");
  if (
    file &&
    (!IMAGE_TYPES.includes(file.contentType ?? "") || file.size > MAX_BYTES)
  ) {
    return void (await i.reply({
      content: "Bằng chứng phải là ảnh, tối đa 8 MB.",
      flags: MessageFlags.Ephemeral,
    }));
  }
  if (file) pending.set(i.user.id, file);
  else pending.delete(i.user.id);

  const row = (id: string, label: string, style: TextInputStyle, max: number) =>
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style)
        .setMaxLength(max)
        .setRequired(true),
    );
  await i.showModal(
    new ModalBuilder()
      .setCustomId("report:form")
      .setTitle("Gửi báo cáo")
      .addComponents(
        row(
          "target",
          "Người chơi bị báo cáo hoặc tên lỗi",
          TextInputStyle.Short,
          100,
        ),
        row("detail", "Chuyện gì đã xảy ra?", TextInputStyle.Paragraph, 1500),
      ),
  );
}

export async function submitReport(i: ModalSubmitInteraction<"cached">) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const recent = await db.report.count({
    where: {
      reporterId: i.user.id,
      createdAt: { gt: new Date(Date.now() - 3600_000) },
    },
  });
  if (recent >= 3)
    return void (await i.editReply(
      "Bạn đã gửi 3 báo cáo trong một giờ, hãy thử lại sau.",
    ));

  const file = pending.get(i.user.id);
  pending.delete(i.user.id);
  let evidence: Uint8Array<ArrayBuffer> | undefined;
  if (file) {
    const res = await fetch(file.url); // lưu bản riêng vì link Discord sẽ hết hạn
    if (!res.ok)
      return void (await i.editReply(
        "Không tải được ảnh, hãy gửi lại báo cáo.",
      ));
    evidence = new Uint8Array(await res.arrayBuffer());
  }
  const report = await db.report.create({
    data: {
      reporterId: i.user.id,
      target: i.fields.getTextInputValue("target"),
      detail: i.fields.getTextInputValue("detail"),
      evidence,
      evidenceType: file?.contentType,
    },
  });
  await i.editReply(
    `Đã gửi báo cáo #${report.id}. Bot sẽ nhắn riêng khi có kết quả.`,
  );
}

export function startReportWorker(client: Client<true>) {
  const worker = new Worker<ReportJob>(
    REPORT_QUEUE,
    async (job) => {
      const r = await db.report.findUnique({
        where: { id: job.data.reportId },
        select: { id: true, status: true, reporterId: true, note: true },
      });
      if (!r) return;
      const result = r.status === "ACCEPTED" ? "được chấp nhận" : "bị từ chối";
      const user = await client.users.fetch(r.reporterId);
      await user.send({
        content: `Báo cáo #${r.id} của bạn đã ${result}.${r.note ? `\nGhi chú: ${r.note}` : ""}`,
        allowedMentions: { parse: [] },
      });
    },
    { connection: redisConnection() },
  );
  // Người dùng có thể đã tắt tin nhắn riêng, chỉ cần ghi log
  worker.on("failed", (_job, err) =>
    console.error("Không báo được kết quả:", err.message),
  );
  worker.on("error", (err) => console.error("Redis:", err.message));
}
