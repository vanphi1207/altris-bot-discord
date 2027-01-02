"use client";

import { startTransition, useActionState, useState } from "react";
import { welcomeTemplate, type Directory, type Item, type Settings } from "@mc/messages";
import { DiscordPreview } from "../../components/discord-preview";
import { saveSettings } from "./actions";

const style = { display: "block", width: "100%", margin: "4px 0 16px" };

export function SettingsForm({ values, dir }: { values: Partial<Settings>; dir: Directory }) {
  const [message, action, pending] = useActionState(saveSettings, "");

  const [typed, setTyped] = useState({ serverIp: values.serverIp ?? "", version: values.version ?? "" });
  // Dữ liệu mẫu thay cho thành viên thật, giống biến mà bot truyền vào
  const sample = {
    user: "**@Thành viên mới**",
    userAvatar: "https://cdn.discordapp.com/embed/avatars/0.png",
    memberCount: 128,
    serverIp: typed.serverIp.trim() || "chưa cấu hình",
    version: typed.version.trim() || "chưa cấu hình",
  };

  const select = (name: keyof Settings, label: string, items: Item[]) => {
    const value = String(values[name] ?? "");
    return (
      <label>
        {label}
        <select name={name} defaultValue={value} style={style}>
          <option value="">— chưa đặt —</option>
          {/* Giữ giá trị cũ để bấm Lưu không vô tình xóa nó */}
          {value && !items.some((i) => i.id === value) && <option value={value}>Không tìm thấy ({value})</option>}
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>
    );
  };
  const input = (name: keyof Settings, label: string, type = "text") => (
    <label>
      {label}
      <input name={name} type={type} defaultValue={values[name] ?? ""} min={0} max={720} style={style} />
    </label>
  );

  return (
    <div className="split">
    {/* onSubmit thay cho action để React không tự xóa trắng form sau khi lưu */}
    <form onChange={(e) => {
      const t = e.target as unknown as HTMLInputElement;
      if (t.name === "serverIp" || t.name === "version") setTyped((v) => ({ ...v, [t.name]: t.value }));
    }} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      {input("serverIp", "IP máy chủ")}
      {input("version", "Phiên bản")}
      {select("welcomeChannelId", "Kênh chào mừng", dir.textChannels)}
      {select("ticketCategoryId", "Danh mục ticket", dir.categories)}
      {select("ticketStaffRoleId", "Role xử lý ticket", dir.roles)}
      {input("ticketIdleHours", "Giờ chờ trước khi nhắc đóng ticket (0 = tắt, trống = theo .env)", "number")}
      <button disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</button>
      {message && <p role="status">{message}</p>}
    </form>
    <DiscordPreview template={welcomeTemplate} vars={sample} />
    </div>
  );
}
