"use server";

import { revalidatePath } from "next/cache";
import { Queue } from "bullmq";
import { db } from "@mc/db";
import { REPORT_QUEUE, redisConnection, type ReportJob } from "@mc/queue";
import { getSession } from "../../lib/auth";

let queue: Queue<ReportJob> | undefined;

export async function updateReport(form: FormData) {
  const session = await getSession();
  if (!session) throw new Error("Không có quyền");
  const id = Number(form.get("id"));
  const status = String(form.get("status"));
  if (!["REVIEWING", "ACCEPTED", "REJECTED"].includes(status)) return;

  // Báo cáo đã có kết quả thì không đổi nữa, tránh hai staff ghi đè nhau
  const { count } = await db.report.updateMany({
    where: { id, status: { in: ["NEW", "REVIEWING"] } },
    data: { status, handlerId: session.id, note: String(form.get("note") ?? "").trim().slice(0, 500) || null },
  });
  if (!count) return;
  await db.auditLog.create({ data: { actorId: session.id, action: `report.${status.toLowerCase()}:${id}` } });

  if (status !== "REVIEWING") {
    queue ??= new Queue<ReportJob>(REPORT_QUEUE, {
      connection: { ...redisConnection(), maxRetriesPerRequest: 1 },
    });
    await queue.add("notify", { reportId: id }, { removeOnComplete: true, removeOnFail: true })
      .catch((err) => console.error("Không xếp được thông báo:", err));
  }
  revalidatePath("/reports");
}
