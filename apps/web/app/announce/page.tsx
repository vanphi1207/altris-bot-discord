import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { Editor } from "./editor";

export default async function AnnouncePage() {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");
  return (
    <main>
      <p><a href="/">← Trang chủ</a></p>
      <h1>Soạn thông báo</h1>
      <Editor />
    </main>
  );
}
