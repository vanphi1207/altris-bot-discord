"use client";

import { startTransition, useActionState, useState } from "react";
import { sendAnnouncement } from "./actions";

const FIELDS = [
  ["channelId", "ID kênh"],
  ["roleId", "ID role cần ping (tùy chọn)"],
  ["imageUrl", "URL ảnh (tùy chọn)"],
  ["buttonLabel", "Chữ trên nút (tùy chọn)"],
  ["buttonUrl", "Link của nút (tùy chọn)"],
] as const;

export function Editor() {
  const [message, action, pending] = useActionState(sendAnnouncement, "");
  const [values, setValues] = useState<Record<string, string>>({});
  const bind = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
    style: { display: "block", width: "100%", marginBottom: 12 },
  });

  return (
    // onSubmit thay cho action để nội dung không bị xóa sau khi gửi
    <form onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      {FIELDS.map(([name, label]) => (
        <label key={name}>{label}<input {...bind(name)} /></label>
      ))}
      <label>Nội dung (Markdown)<textarea rows={6} required maxLength={3900} {...bind("content")} /></label>

      <h2>Xem trước</h2>
      <div style={{ borderLeft: "4px solid #5865f2", padding: 12, marginBottom: 12, whiteSpace: "pre-wrap" }}>
        {values.content || "Chưa có nội dung"}
        {values.imageUrl && <img src={values.imageUrl} alt="" style={{ display: "block", maxWidth: "100%" }} />}
        {values.buttonLabel && <p><button type="button">{values.buttonLabel} ↗</button></p>}
      </div>

      <button disabled={pending}>{pending ? "Đang gửi…" : "Gửi ngay"}</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
