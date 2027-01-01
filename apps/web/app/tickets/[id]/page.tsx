import { notFound, redirect } from "next/navigation";
import { db } from "@mc/db";
import { getSession } from "../../../lib/auth";

type Line = { author: string; at: string; content: string; files: { name: string; url: string; key?: string }[] };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) redirect("/");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) notFound();
  const ticket = await db.ticket.findUnique({ where: { id } });
  if (!ticket) notFound();
  const lines = (ticket.transcript ?? []) as Line[];

  return (
    <main>
      <p><a href={`/tickets?status=${ticket.status}`}>← Danh sách</a></p>
      <h1>#{ticket.id} · {ticket.subject ?? ticket.type}</h1>
      {ticket.status === "OPEN" && <p>Ticket đang mở, transcript được lưu khi đóng.</p>}
      {lines.map((m, n) => (
        <div key={n} style={{ marginBottom: 12 }}>
          <b>{m.author}</b>{" "}
          <small>{new Date(m.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</small>
          {/* React tự escape, nên nội dung người dùng không chạy được mã */}
          <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.content}</div>
          {m.files.map((f) => (
            <div key={f.key ?? f.url}>
              <a href={f.key ? `/tickets/${id}/files/${f.key}` : f.url} target="_blank" rel="noreferrer">📎 {f.name}</a>
              {!f.key && <small> (link Discord, có thể đã hết hạn)</small>}
            </div>
          ))}
        </div>
      ))}
    </main>
  );
}
