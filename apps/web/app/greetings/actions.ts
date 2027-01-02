"use server";

import { revalidatePath } from "next/cache";
import { Queue } from "bullmq";
import { db } from "@mc/db";
import { greetingSchema, greetingTemplate, render, type Directory, type Greeting, type GreetingKind } from "@mc/messages";
import { GREETING_QUEUE, redisConnection, type GreetingJob } from "@mc/queue";
import { env, getSession } from "../../lib/auth";

let queue: Queue<GreetingJob> | undefined;

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role === "STAFF") throw new Error("Không có quyền");
  return session;
}
const isKind = (k: string): k is GreetingKind => k === "welcome" || k === "goodbye";

export async function saveGreeting(kind: GreetingKind, input: Greeting, channelId: string): Promise<string> {
  const session = await requireAdmin();
  const parsed = greetingSchema.safeParse(input);
  if (!isKind(kind) || !parsed.success) return "Kiểm tra lại nội dung, màu và URL.";
  try {
    render(greetingTemplate(parsed.data), { userAvatar: "https://example.com/a.png" });
  } catch {
    return "Tin quá dài hoặc URL không hợp lệ.";
  }

  const guildId = env("GUILD_ID");
  const column = kind === "welcome" ? "welcomeChannelId" : "goodbyeChannelId";
  const current = await db.guildConfig.findUnique({ where: { guildId } });
  const dir = current?.directory as Directory | null | undefined;
  if (channelId && channelId !== current?.[column] && !dir?.textChannels.some((c) => c.id === channelId)) {
    return "Kênh không còn trong server, hãy tải lại trang.";
  }

  const data = { [kind]: parsed.data, [column]: channelId || null };
  await db.$transaction([
    db.guildConfig.upsert({ where: { guildId }, update: data, create: { guildId, ...data } }),
    db.auditLog.create({ data: { actorId: session.id, action: `settings.${kind}` } }),
  ]);
  revalidatePath("/greetings");
  return "Đã lưu. Bot áp dụng ngay.";
}

export async function testGreeting(kind: GreetingKind): Promise<string> {
  const session = await requireAdmin();
  if (!isKind(kind)) return "Loại tin không hợp lệ.";
  queue ??= new Queue<GreetingJob>(GREETING_QUEUE, { connection: { ...redisConnection(), maxRetriesPerRequest: 1 } });
  const ok = await queue
    .add("test", { kind, userId: session.id }, { removeOnComplete: true, removeOnFail: true })
    .then(() => true, () => false);
  return ok ? "Đã yêu cầu bot gửi thử. Kiểm tra kênh đã chọn." : "Không kết nối được Redis.";
}
