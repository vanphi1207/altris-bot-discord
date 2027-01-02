export const ANNOUNCE_QUEUE = "announcements";
export type AnnounceJob = { announcementId: number };

export { redisConnection } from "./connection";

export const REPORT_QUEUE = "reports";
export type ReportJob = { reportId: number };

export const RELEASE_QUEUE = "releases";
export type ReleaseJob = { fileId: number; channelId: string };

export const GREETING_QUEUE = "greeting-tests";
export type GreetingJob = { kind: "welcome" | "goodbye"; userId: string };

export const announceJobOptions = (id: number, delay = 0) => ({
  jobId: `ann-${id}`, delay, attempts: 3, backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: true, removeOnFail: true,
});
