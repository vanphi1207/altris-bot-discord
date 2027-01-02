import assert from "node:assert/strict";
import { test } from "node:test";
import { settingsSchema, unknownRefs } from "./settings";

const ID = "123456789012345678";

test("ô trống thành null, 0 giờ vẫn giữ là 0", () => {
  const s = settingsSchema.parse({ serverIp: "  ", ticketIdleHours: "0" });
  assert.equal(s.serverIp, null);
  assert.equal(s.ticketIdleHours, 0);
  assert.equal(settingsSchema.parse({ ticketIdleHours: "" }).ticketIdleHours, null);
  assert.equal(settingsSchema.safeParse({ welcomeChannelId: "abc" }).success, false);
});

test("chặn ID không thuộc server, trừ giá trị đang lưu", () => {
  const dir = { textChannels: [], categories: [], roles: [] };
  const next = settingsSchema.parse({ welcomeChannelId: ID });
  assert.deepEqual(unknownRefs(next, {}, dir), ["welcomeChannelId"]);
  assert.deepEqual(unknownRefs(next, { welcomeChannelId: ID }, dir), []);
});
