/** Đọc đủ các phần của REDIS_URL, để dùng được Redis hosted (có username, TLS, số database) */
export function redisConnection(raw = process.env.REDIS_URL || "redis://localhost:16379") {
  const url = new URL(raw);
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""), // IPv6 nằm trong ngoặc vuông
    port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: Number(url.pathname.slice(1)) || 0,
    tls: url.protocol === "rediss:" ? {} : undefined,
  };
}
