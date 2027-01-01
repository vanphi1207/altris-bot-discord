import assert from "node:assert/strict";
import { test } from "node:test";
import { GRACE_MS, WARNING, idleAction, type Line } from "./idle-rule";

const HOUR = 3600_000;
const now = 100 * 24 * HOUR;
const msg = (authorId: string, ago: number, content = "hi", bot = authorId === "bot"): Line =>
  ({ authorId, content, bot, system: false, at: now - ago });
const act = (lines: Line[]) => idleAction(lines, "opener", "bot", 48 * HOUR, now);

test("người mở đang chờ staff thì không nhắc, không đóng", () => {
  assert.equal(act([msg("opener", 500 * HOUR)]), "none");
  assert.equal(act([msg("bot", 500 * HOUR, "Ticket mở")]), "none");
});

test("staff trả lời cuối và quá giờ thì nhắc", () => {
  assert.equal(act([msg("staff", 49 * HOUR), msg("opener", 60 * HOUR)]), "warn");
  assert.equal(act([msg("staff", 47 * HOUR)]), "none");
});

test("đã nhắc: chờ hết hạn mới đóng, người mở trả lời thì hủy", () => {
  const staff = msg("staff", 90 * HOUR);
  assert.equal(act([msg("bot", HOUR, WARNING), staff]), "none");
  assert.equal(act([msg("bot", GRACE_MS, WARNING), staff]), "close");
  assert.equal(act([msg("opener", HOUR), msg("bot", GRACE_MS, WARNING), staff]), "none");
});
