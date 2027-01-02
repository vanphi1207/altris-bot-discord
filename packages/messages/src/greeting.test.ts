import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_GREETINGS, greetingTemplate } from "./greeting";
import { render } from "./render";

const vars = { user: "Phi", user_mention: "<@1>", userAvatar: "https://x.y/a.png", server: "S", member_count: 3, ip: "a", version: "b" };

test("hai mẫu mặc định dựng được và thay hết biến", () => {
  for (const g of Object.values(DEFAULT_GREETINGS)) {
    const out = JSON.stringify(render(greetingTemplate(g), vars));
    assert.doesNotMatch(out, /\{\w+\}/);
  }
});
