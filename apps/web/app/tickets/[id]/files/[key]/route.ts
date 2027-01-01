import { db } from "@mc/db";
import { loadFile } from "@mc/storage";
import { getSession } from "../../../../../lib/auth";

type Line = { files: { name: string; key?: string }[] };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; key: string }> }) {
  if (!(await getSession())) return new Response("Không có quyền", { status: 401 });
  const { id, key } = await params;
  const ticketId = Number(id);
  if (!Number.isInteger(ticketId) || ticketId < 1 || ticketId > 2147483647) return new Response(null, { status: 404 });

  // Chỉ phục vụ khóa có trong transcript của đúng ticket này, không đọc file tùy ý trong storage
  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, select: { transcript: true } });
  const file = ((ticket?.transcript ?? []) as Line[]).flatMap((l) => l.files).find((f) => f.key === key);
  if (!file) return new Response(null, { status: 404 });

  const data = await loadFile(key).catch(() => null);
  if (!data) return new Response(null, { status: 404 });
  // Luôn tải xuống: file do người dùng gửi, không cho chạy trong trình duyệt
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
