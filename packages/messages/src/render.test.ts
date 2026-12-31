import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "./render";

test("thay biến và giữ biến không xác định", () => {
  const out = render({ blocks: [{ type: "text", content: "{a} {b}" }] }, { a: 1 });
  assert.deepEqual(out.components[0], { type: 10, content: "1 {b}" });
});

test("chặn URL không phải http", () => {
  assert.throws(() => render({ blocks: [{ type: "gallery", urls: ["javascript:alert(1)"] }] }));
});

test("chặn tin quá 40 component", () => {
  const blocks = Array.from({ length: 40 }, () => ({ type: "separator" }));
  assert.throws(() => render({ blocks }), /40 component/);
});
