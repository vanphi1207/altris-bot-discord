import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { getSession } from "../../lib/auth";

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!(await getSession())) redirect("/");
  const status = (await searchParams).status === "CLOSED" ? "CLOSED" : "OPEN";
  const tickets = await db.ticket.findMany({
    where: { status },
    orderBy: { id: "desc" },
    take: 50,
    select: { id: true, type: true, subject: true, openerId: true, claimerId: true, createdAt: true },
  });

  const types = await db.ticketType.findMany();
  const typeNames: Record<string, string> = Object.fromEntries(types.map((r) => [r.id, (r.data as { name: string }).name]));

  return (
    <main>
      <h1>Ticket</h1>
      <p><a href="/tickets?status=OPEN">Đang mở</a> · <a href="/tickets?status=CLOSED">Đã đóng</a></p>
      {tickets.length === 0 && <p>Không có ticket nào.</p>}
      <ul>
        {tickets.map((t) => (
          <li key={t.id} style={{ marginBottom: 8 }}>
            <a href={`/tickets/${t.id}`}>#{t.id} · {typeNames[t.type] ?? "Loại đã xóa"} · {t.subject ?? "(không tiêu đề)"}</a>
            <br />
            <small>
              Người mở {t.openerId} · {t.claimerId ? `nhận bởi ${t.claimerId}` : "chưa ai nhận"} ·{" "}
              {t.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
            </small>
          </li>
        ))}
      </ul>
    </main>
  );
}
