import { db } from "@mc/db";
import { getSession } from "../../../../lib/auth";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return new Response("Not found", { status: 404 });
  const r = await db.report.findUnique({ where: { id }, select: { evidence: true, evidenceType: true } });
  if (!r?.evidence) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(r.evidence), {
    headers: {
      "Content-Type": r.evidenceType ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
