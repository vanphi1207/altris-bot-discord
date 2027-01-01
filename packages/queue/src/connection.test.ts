import assert from "node:assert/strict";
import { test } from "node:test";
import { redisConnection } from "./connection";

test("giữ username, mật khẩu đã mã hóa, TLS và số database", () => {
  const c = redisConnection("rediss://user:p%40ss@redis.example.com:6380/2");
  assert.deepEqual(c, { host: "redis.example.com", port: 6380, username: "user", password: "p@ss", db: 2, tls: {} });
});

test("URL tối giản không bật TLS", () => {
  const c = redisConnection("redis://localhost");
  assert.equal(c.port, 6379);
  assert.equal(c.tls, undefined);
  assert.equal(c.password, undefined);
});
