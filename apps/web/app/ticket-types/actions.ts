"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { ticketTypeSchema, type TicketTypeInput } from "@mc/messages";
import { getSession } from "../../lib/auth";

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");
  return session;
}

export async function saveType(id: string | null, input: TicketTypeInput): Promise<string> {
  const session = await requireAdmin();
  const parsed = ticketTypeSchema.safeParse(input);
  if (!parsed.success) return `Kiểm tra lại: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`;
  if (!id && (await db.ticketType.count()) >= 20) return "Tối đa 20 loại ticket.";
  const data = { data: parsed.data };
  const row = id ? await db.ticketType.update({ where: { id }, data }) : await db.ticketType.create({ data });
  await db.auditLog.create({ data: { actorId: session.id, action: `ticket-type.save:${row.id}` } });
  revalidatePath("/ticket-types");
  if (!id) redirect(`/ticket-types?id=${row.id}`);
  return "Đã lưu. Chạy lại /ticket-panel để cập nhật nút.";
}

export async function deleteType(id: string) {
  const session = await requireAdmin();
  await db.ticketType.deleteMany({ where: { id } });
  await db.auditLog.create({ data: { actorId: session.id, action: `ticket-type.delete:${id}` } });
  redirect("/ticket-types");
}
