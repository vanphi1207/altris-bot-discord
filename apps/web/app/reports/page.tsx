import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { getSession } from "../../lib/auth";
import { updateReport } from "./actions";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  if (!(await getSession())) redirect("/");
  const done = (await searchParams).done === "1";
  const reports = await db.report.findMany({
    where: { status: { in: done ? ["ACCEPTED", "REJECTED"] : ["NEW", "REVIEWING"] } },
    orderBy: { id: done ? "desc" : "asc" },
    take: 30,
    select: { id: true, reporterId: true, target: true, detail: true, status: true, note: true, evidenceType: true },
  });

  return (
    <main>
      <p><a href="/">← Trang chủ</a></p>
      <h1>Báo cáo</h1>
      <p><a href="/reports">Đang chờ</a> · <a href="/reports?done=1">Đã xử lý</a></p>
      {reports.length === 0 && <p>Không có báo cáo nào.</p>}
      {reports.map((r) => (
        <section key={r.id} style={{ border: "1px solid #ccc", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <b>#{r.id} · {r.target}</b> · {r.status}
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{r.detail}</p>
          <small>Người báo {r.reporterId}</small>
          {r.evidenceType && (
            <a href={`/reports/${r.id}/evidence`} target="_blank">
              <img src={`/reports/${r.id}/evidence`} alt="Bằng chứng" style={{ display: "block", maxWidth: "100%" }} />
            </a>
          )}
          {done ? r.note && <p>Ghi chú: {r.note}</p> : (
            <form action={updateReport}>
              <input type="hidden" name="id" value={r.id} />
              <input name="note" maxLength={500} placeholder="Ghi chú gửi người báo (tùy chọn)" style={{ width: "100%", margin: "8px 0" }} />
              <button name="status" value="REVIEWING">Đang xử lý</button>{" "}
              <button name="status" value="ACCEPTED">Chấp nhận</button>{" "}
              <button name="status" value="REJECTED">Từ chối</button>
            </form>
          )}
        </section>
      ))}
    </main>
  );
}
