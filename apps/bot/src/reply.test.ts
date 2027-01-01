import assert from "node:assert/strict";
import { test } from "node:test";
import type { RepliableInteraction } from "discord.js";
import { safeReply } from "./reply";

test("không ném lỗi khi Discord từ chối phản hồi", async (t) => {
  t.mock.method(console, "error", () => {});
  const fail = async () => { throw new Error("Unknown interaction"); };
  const i = { deferred: false, replied: false, reply: fail } as unknown as RepliableInteraction;
  await assert.doesNotReject(safeReply(i, "x"));
});
