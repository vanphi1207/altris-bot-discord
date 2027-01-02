import { redirect } from "next/navigation";
import { db } from "@mc/db";
import type { Directory } from "@mc/messages";
import { env, getSession } from "../../lib/auth";
import { SettingsForm } from "./form";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");

  const config = await db.guildConfig.findUnique({ where: { guildId: env("GUILD_ID") } });
  const logs = await db.auditLog.findMany({
    where: { OR: [{ action: { startsWith: "settings." } }, { action: { startsWith: "bot." } }] },
    orderBy: { id: "desc" }, take: 10,
  });
  const dir = config?.directory as Directory | null | undefined;

  return (
    <main>
      <p><a href="/">← Trang chủ</a></p>
      <h1>Cài đặt</h1>
      {!dir && <p role="alert">Chưa có danh sách kênh và role. Hãy chạy bot rồi tải lại trang.</p>}
      <SettingsForm values={config ?? {}} dir={dir ?? { textChannels: [], categories: [], roles: [] }} />
      <h2>Thay đổi gần đây</h2>
      <ul>
        {logs.map((l) => (
          <li key={l.id}>
            {l.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {l.actorId} · {l.action}
          </li>
        ))}
      </ul>
    </main>
  );
}
