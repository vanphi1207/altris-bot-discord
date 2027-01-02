import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { ticketTypeSchema, type Directory, type TicketTypeInput } from "@mc/messages";
import { env, getSession } from "../../lib/auth";
import { TypeForm } from "./form";

const EMPTY: TicketTypeInput = {
  name: "", emoji: "", style: "secondary", prefix: "ticket", intro: "", categoryId: "", staffRoleId: "",
  pingStaff: true, enabled: true, questions: [{ label: "Bạn cần hỗ trợ gì?", long: true, required: true }],
};

export default async function TicketTypesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");

  const { id } = await searchParams;
  const rows = await db.ticketType.findMany({ orderBy: { createdAt: "asc" } });
  const list = rows.map((r) => ({ id: r.id, ...ticketTypeSchema.parse(r.data) }));
  const row = list.find((t) => t.id === id);
  const config = await db.guildConfig.findUnique({ where: { guildId: env("GUILD_ID") } });
  const dir = config?.directory as Directory | null | undefined;

  return (
    <main>
      <h1>Loại ticket</h1>
      <p><a href="/ticket-types">Tạo loại mới</a></p>
      <ul>
        {list.map((t) => (
          <li key={t.id}><a href={`/ticket-types?id=${t.id}`}>{t.emoji} {t.name}</a>{t.enabled ? "" : " (đang tắt)"}</li>
        ))}
      </ul>
      <TypeForm key={row?.id ?? "new"} id={row?.id ?? null} initial={row ? ticketTypeSchema.parse(row) : EMPTY}
        categories={dir?.categories ?? []} roles={dir?.roles ?? []} />
    </main>
  );
}
