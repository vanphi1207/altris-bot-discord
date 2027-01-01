export const ANNOUNCE_QUEUE = "announcements";
export type AnnounceJob = { announcementId: number };

export function redisConnection() {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:16379");
  return { host: url.hostname, port: Number(url.port || 6379), password: url.password || undefined };
}

export const REPORT_QUEUE = "reports";
export type ReportJob = { reportId: number };

export const RELEASE_QUEUE = "releases";
export type ReleaseJob = { fileId: number; channelId: string };
