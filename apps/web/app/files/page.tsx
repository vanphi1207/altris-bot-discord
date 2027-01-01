import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { getSession } from "../../lib/auth";
import { publishFile, retryPublish } from "./actions";

const MESSAGES: Record<string, string> = {
  ok: "Đã tải lên và đưa vào hàng đợi đăng.",
  retry: "Đã đưa vào hàng đợi đăng lại.",
  size: "Chọn file từ 1 byte đến 10 MB.",
  invalid: "Thiếu thông tin hoặc ID không hợp lệ.",
  redis: "Đã lưu file nhưng không kết nối được Redis, chưa đăng lên Discord.",
};

const STATUS: Record<string, string> = { PENDING: "đang chờ đăng", PUBLISHED: "đã đăng", FAILED: "đăng thất bại" };

export default async function FilesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");
  const { msg } = await searchParams;
  const files = await db.fileAsset.findMany({
    orderBy: { id: "desc" }, take: 30, include: { _count: { select: { downloads: true } } },
  });
  const input = { display: "block", width: "100%", marginBottom: 12 };

  return (
    <main>
      <p><a href="/">← Trang chủ</a></p>
      <h1>File và phát hành</h1>
      {msg && <p role="status">{MESSAGES[msg]}</p>}
      <form action={publishFile}>
        <input type="file" name="file" required style={input} />
        <input name="product" placeholder="Tên sản phẩm" required maxLength={100} style={input} />
        <input name="version" placeholder="Phiên bản" required maxLength={50} style={input} />
        <textarea name="changelog" placeholder="Nội dung thay đổi" required maxLength={3000} rows={5} style={input} />
        <input name="channelId" placeholder="ID kênh đăng" required style={input} />
        <input name="roleId" placeholder="ID role được tải (để trống = miễn phí)" style={input} />
        <button>Tải lên và đăng</button>
      </form>
      <ul>
        {files.map((f) => (
          <li key={f.id}>
            {f.product} {f.version} · {f.fileName} · {f._count.downloads} lượt tải · {STATUS[f.publishStatus]}{" "}
            {f.publishStatus === "FAILED" && f.channelId && (
              <form action={retryPublish} style={{ display: "inline" }}>
                <input type="hidden" name="id" value={f.id} />
                <button>Đăng lại</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
