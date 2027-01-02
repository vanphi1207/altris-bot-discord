"use client";

import { startTransition, useActionState, useState } from "react";
import { announcementTemplate } from "@mc/messages";
import { DiscordPreview } from "../../components/discord-preview";
import type { Names } from "../../components/markdown";
import { saveAnnouncement } from "./actions";

const FIELDS = [
  ["channelId", "ID kênh"],
  ["roleId", "ID role cần ping (tùy chọn)"],
  ["userId", "ID người dùng cần ping (tùy chọn)"],
  ["imageUrl", "URL ảnh (tùy chọn)"],
  ["buttonLabel", "Chữ trên nút (tùy chọn)"],
  ["buttonUrl", "Link của nút (tùy chọn)"],
] as const;

type Props = { id?: number; sent?: boolean; initial?: Record<string, string>; names?: Names };

export function Editor({ id, sent, initial = {}, names }: Props) {
  const [message, action, pending] = useActionState(saveAnnouncement, "");
  const [values, setValues] = useState<Record<string, string>>(initial);
  const bind = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
    style: { display: "block", width: "100%", marginBottom: 12 },
  });

  // Cùng hàm dựng mẫu với lúc lưu, nên preview và tin thật không lệch nhau
  const template = announcementTemplate({
    content: (values.content ?? "").trim(),
    imageUrl: values.imageUrl?.trim(),
    buttonLabel: values.buttonLabel?.trim(),
    buttonUrl: values.buttonUrl?.trim(),
    roleId: values.roleId?.trim() || undefined,
    userId: values.userId?.trim() || undefined,
    accentColor: values.useColor ? parseInt((values.color ?? "#5865f2").slice(1), 16) : undefined,
  });

  return (
    <div className="split">
    {/* onSubmit thay cho action để nội dung không bị xóa sau khi gửi */}
    <form onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      // datetime-local không có múi giờ, nên đổi sang ISO ngay trên trình duyệt
      const at = String(data.get("sendAt") ?? "");
      if (at) data.set("sendAt", new Date(at).toISOString());
      startTransition(() => action(data));
    }}>
      {id && <input type="hidden" name="id" value={id} />}
      {FIELDS.map(([name, label]) => (
        <label key={name}>{label}<input {...bind(name)} readOnly={sent && name === "channelId"} /></label>
      ))}
      <label>Nội dung (Markdown)<textarea rows={6} required maxLength={3900} {...bind("content")} /></label>

      <label style={{ display: "block", marginBottom: 12 }}>
        <input type="checkbox" name="useColor" checked={!!values.useColor}
          onChange={(e) => setValues((v) => ({ ...v, useColor: e.target.checked ? "1" : "" }))} />
        {" "}Hiện vạch màu{" "}
        <input type="color" {...bind("color")} value={values.color ?? "#5865f2"} style={{}} />
      </label>
      {!sent && <label>Hẹn giờ (để trống là gửi ngay)<input type="datetime-local" {...bind("sendAt")} /></label>}

      <button disabled={pending}>{pending ? "Đang lưu…" : sent ? "Cập nhật tin" : values.sendAt ? "Hẹn giờ" : "Gửi ngay"}</button>
      {message && <p role="status">{message}</p>}
    </form>
    <DiscordPreview template={template} names={names} />
    </div>
  );
}
