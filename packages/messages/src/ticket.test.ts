import assert from "node:assert/strict";
import { test } from "node:test";
import { ticketTypeSchema } from "./ticket";

const t = {
  name: "Hỗ trợ", emoji: "🎫", style: "primary", prefix: "ho-tro", intro: "", categoryId: "", staffRoleId: "",
  pingStaff: true, enabled: true, questions: [{ label: "Vấn đề", long: false, required: true }],
};

test("emoji và số câu hỏi được kiểm tra", () => {
  assert.ok(ticketTypeSchema.safeParse(t).success);
  assert.ok(ticketTypeSchema.safeParse({ ...t, emoji: "<:ok:123456789012345678>" }).success);
  assert.equal(ticketTypeSchema.safeParse({ ...t, emoji: "abc" }).success, false);
  assert.equal(ticketTypeSchema.safeParse({ ...t, questions: Array(6).fill(t.questions[0]) }).success, false);
});
