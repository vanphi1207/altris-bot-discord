import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { announcementInput, templateSchema, type Directory } from "@mc/messages";
import { env, getSession } from "../../lib/auth";
import { cancelAnnouncement } from "./actions";
import { Editor } from "./editor";

const time = (d: Date) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function AnnouncePage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");

  const editId = Number((await searchParams).edit) || 0;
  const list = await db.announcement.findMany({ orderBy: { id: "desc" }, take: 20 });
  const target = editId ? await db.announcement.findUnique({ where: { id: editId } }) : null;

  const config = await db.guildConfig.findUnique({ where: { guildId: env("GUILD_ID") } });
  const dir = config?.directory as Directory | null | undefined;
  const names = Object.fromEntries((dir?.roles ?? []).map((r) => [r.id, r.name]));

  let initial: Record<string, string> | undefined;
  if (target) {
    const a = announcementInput(templateSchema.parse(target.template), target.roleId ?? undefined, target.userId ?? undefined);
    initial = {
      channelId: target.channelId,
      roleId: a.roleId ?? "",
      userId: a.userId ?? "",
      content: a.content,
      imageUrl: a.imageUrl ?? "",
      buttonLabel: a.buttonLabel ?? "",
      buttonUrl: a.buttonUrl ?? "",
      useColor: a.accentColor === undefined ? "" : "1",
      color: `#${(a.accentColor ?? 0x5865f2).toString(16).padStart(6, "0")}`,
    };
  }

  return (
    <main>
      <h1>{target ? `Sửa thông báo #${target.id}` : "Soạn thông báo"}</h1>
      {target && <p><a href="/announce">Soạn tin mới</a></p>}
      <Editor key={target?.id ?? "new"} id={target?.id} sent={!!target?.messageId} initial={initial} names={names} />

      <h2>Gần đây</h2>
      <p><a href={target ? `/announce?edit=${target.id}` : "/announce"}>Tải lại danh sách</a></p>
      <ul>
        {list.map((a) => (
          <li key={a.id} style={{ marginBottom: 8 }}>
            #{a.id} · {a.status} · {a.sendAt ? `hẹn ${time(a.sendAt)}` : time(a.createdAt)}{" "}
            {a.status === "PENDING" ? (
              <form action={cancelAnnouncement} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={a.id} />
                <button>Hủy</button>
              </form>
            ) : (
              a.status !== "CANCELLED" && <a href={`/announce?edit=${a.id}`}>Sửa</a>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
