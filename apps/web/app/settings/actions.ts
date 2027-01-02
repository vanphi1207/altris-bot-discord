"use server";

import { revalidatePath } from "next/cache";
import { db } from "@mc/db";
import { settingsSchema, unknownRefs, type Directory, type Settings } from "@mc/messages";
import { env, getSession } from "../../lib/auth";

export async function saveSettings(_prev: string, form: FormData): Promise<string> {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");

  const parsed = settingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return `Giá trị không hợp lệ: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`;

  const guildId = env("GUILD_ID");
  const current = await db.guildConfig.findUnique({ where: { guildId } });
  const dir = (current?.directory ?? { textChannels: [], categories: [], roles: [] }) as Directory;
  if (unknownRefs(parsed.data, current ?? {}, dir).length) return "Kênh hoặc role không còn trong server, hãy tải lại trang.";

  const changed = (Object.keys(parsed.data) as (keyof Settings)[])
    .filter((k) => parsed.data[k] !== (current?.[k] ?? null));
  if (!changed.length) return "Không có gì thay đổi.";

  await db.$transaction([
    db.guildConfig.upsert({ where: { guildId }, update: parsed.data, create: { guildId, ...parsed.data } }),
    db.auditLog.create({ data: { actorId: session.id, action: `settings.update:${changed.join(",")}` } }),
  ]);
  revalidatePath("/settings");
  return "Đã lưu. Bot áp dụng ngay.";
}
