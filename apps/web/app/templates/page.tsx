import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { messageSchema, type Directory, type Message } from "@mc/messages";
import { env, getSession } from "../../lib/auth";
import { templateAction } from "./actions";
import { TemplateForm } from "./form";
import { DeleteButton } from "./delete-button";

const EMPTY: Message = { content: "", imageUrl: "", buttonLabel: "", buttonUrl: "", color: "", roleId: "", userId: "" };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");

  const selected = Number((await searchParams).id) || 0;
  const list = await db.messageTemplate.findMany({ orderBy: { name: "asc" } });
  const row = list.find((t) => t.id === selected);
  const config = await db.guildConfig.findUnique({ where: { guildId: env("GUILD_ID") } });
  const dir = config?.directory as Directory | null | undefined;

  return (
    <main>
      <h1>Mẫu thông báo</h1>
      <p><a href="/templates">Tạo mẫu mới</a> | <a href="/announce">Lịch sử và tin đã hẹn</a></p>
      <ul>
        {list.map((t) => (
          <li key={t.id}>
            <form action={templateAction}>
              <input type="hidden" name="id" value={t.id} />
              <a href={`/templates?id=${t.id}`}>{t.name}</a>{t.enabled ? "" : " (đang tắt)"}{" "}
              <button name="op" value="copy">Nhân bản</button>{" "}
              <button name="op" value="toggle">{t.enabled ? "Tắt" : "Bật"}</button>{" "}
              <DeleteButton name={t.name} />
            </form>
          </li>
        ))}
      </ul>
      <TemplateForm
        key={row?.id ?? "new"}
        id={row?.id ?? null}
        name={row?.name ?? ""}
        initial={row ? messageSchema.parse(row.data) : EMPTY}
        enabled={row?.enabled ?? false}
        channels={dir?.textChannels ?? []}
        roles={dir?.roles ?? []}
      />
    </main>
  );
}
