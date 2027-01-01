import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { MAX_ATTACHMENT_BYTES, dropFiles, keepFile } from "./attachments";

const file = { name: "a.txt", url: "https://cdn.example/a.txt", size: 5 };

test("lưu nội dung file, xóa được khi cần", async (t) => {
  process.env.STORAGE_DIR = await mkdtemp(path.join(tmpdir(), "att-"));
  t.mock.method(globalThis, "fetch", async () => new Response("hello"));
  const saved = await keepFile(file);
  assert.equal(await readFile(path.join(process.env.STORAGE_DIR, saved.key!), "utf8"), "hello");
  await dropFiles([saved]);
  assert.deepEqual(await readdir(process.env.STORAGE_DIR), []);
});

test("404 hoặc quá lớn thì giữ link, lỗi khác thì ném ra", async (t) => {
  let status = 404;
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status }));
  assert.equal((await keepFile(file)).key, undefined);
  assert.equal((await keepFile({ ...file, size: MAX_ATTACHMENT_BYTES + 1 })).key, undefined);
  status = 500;
  await assert.rejects(keepFile(file));
});
