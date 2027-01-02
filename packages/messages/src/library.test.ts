import assert from "node:assert/strict";
import { test } from "node:test";
import { announcementInput } from "./announcement";
import { fromMessage } from "./library";

const m = { content: "Xin chào", imageUrl: "", buttonLabel: "", buttonUrl: "", color: "", roleId: "", userId: "" };

test("mặc định không ping ai", () => {
  assert.equal(fromMessage(m).template.blocks.length, 1);
});

test("ping role và user, mở lại để sửa vẫn giữ đúng nội dung", () => {
  const a = fromMessage({ ...m, roleId: "111111111111111111", userId: "222222222222222222" });
  assert.deepEqual(a.template.blocks[0], { type: "text", content: "<@&111111111111111111> <@222222222222222222>" });
  assert.equal(announcementInput(a.template, a.roleId!, a.userId!).content, "Xin chào");
});
