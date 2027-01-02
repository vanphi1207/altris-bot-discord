import { getSession } from "../lib/auth";

const ERRORS: Record<string, string> = {
  state: "Phiên đăng nhập đã hết hạn, hãy thử lại.",
  token: "Discord từ chối đăng nhập. Kiểm tra Client Secret và Redirect URL.",
  member: "Không lấy được thông tin thành viên. Bạn đã ở trong server chưa?",
  forbidden: "Bạn không có quyền vào dashboard.",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await getSession();
  const { error } = await searchParams;

  return (
    <main>
      <h1>Altris Dashboard</h1>
      {error && <p role="alert">{ERRORS[error] ?? "Đăng nhập thất bại."}</p>}
      {session ? (
        <>
          <p>Xin chào <b>{session.name}</b> ({session.role})</p>
          {session.role !== "STAFF" && <p><a href="/announce">Soạn thông báo</a> · <a href="/settings">Cài đặt</a></p>}
          <p><a href="/tickets">Ticket</a> · <a href="/reports">Báo cáo</a> · <a href="/files">File</a></p>
          <form action="/api/auth/logout" method="post"><button>Đăng xuất</button></form>
        </>
      ) : (
        <a href="/api/auth/login">Đăng nhập bằng Discord</a>
      )}
    </main>
  );
}
