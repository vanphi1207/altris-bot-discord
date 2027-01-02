"use client";

import { useState, useTransition } from "react";
import { fromMessage, type Item, type Message } from "@mc/messages";
import { DiscordPreview } from "../../components/discord-preview";
import { saveTemplate, sendTemplate } from "./actions";

const style = { display: "block", width: "100%", margin: "4px 0 16px" };
const FIELDS = [
  ["imageUrl", "URL ảnh"], ["buttonLabel", "Chữ trên nút"], ["buttonUrl", "Link của nút"],
  ["userId", "ID người dùng cần ping (để trống là không ping)"],
] as const;

type Props = { id: number | null; name: string; initial: Message; enabled: boolean; channels: Item[]; roles: Item[] };

export function TemplateForm({ id, name: savedName, initial, enabled, channels, roles }: Props) {
  const [name, setName] = useState(savedName);
  const [m, setM] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify([savedName, initial]));
  const [channelId, setChannelId] = useState("");
  const [sendAt, setSendAt] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const dirty = saved !== JSON.stringify([name, m]);
  const set = (key: keyof Message, value: string) => setM((v) => ({ ...v, [key]: value }));
  const names = Object.fromEntries(roles.map((r) => [r.id, r.name]));

  return (
    <div className="split">
      <div>
        <label>Tên mẫu<input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} style={style} /></label>
        <label>Nội dung (Markdown)<textarea rows={6} value={m.content} onChange={(e) => set("content", e.target.value)} style={style} /></label>
        <label>Role được ping
          <select value={m.roleId} onChange={(e) => set("roleId", e.target.value)} style={style}>
            <option value="">— không ping —</option>
            {m.roleId && !names[m.roleId] && <option value={m.roleId}>Không tìm thấy ({m.roleId})</option>}
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        {FIELDS.map(([key, label]) => (
          <label key={key}>{label}<input value={m[key]} onChange={(e) => set(key, e.target.value)} style={style} /></label>
        ))}
        <p>
          <label><input type="checkbox" checked={!!m.color} onChange={(e) => set("color", e.target.checked ? "#c56f44" : "")} /> Vạch màu</label>{" "}
          {m.color && <input type="color" value={m.color} onChange={(e) => set("color", e.target.value)} />}
        </p>
        <button disabled={pending || !dirty} onClick={() => start(async () => {
          const result = await saveTemplate(id, name, m);
          setMessage(result);
          if (result === "Đã lưu.") setSaved(JSON.stringify([name, m]));
        })}>Lưu mẫu</button>

        {id && (
          <fieldset style={{ marginTop: 24, borderColor: "var(--line)" }}>
            <legend>Gửi mẫu này</legend>
            <select aria-label="Kênh" value={channelId} onChange={(e) => setChannelId(e.target.value)} style={style}>
              <option value="">— chọn kênh —</option>
              {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label>Hẹn giờ (để trống là gửi ngay)
              <input type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} style={style} />
            </label>
            <button disabled={pending || dirty || !enabled || !channelId} onClick={() => start(async () =>
              // Đổi sang ISO trên trình duyệt để giữ đúng múi giờ của người hẹn
              setMessage(await sendTemplate(id, channelId, sendAt ? new Date(sendAt).toISOString() : "")))}>
              {sendAt ? "Hẹn giờ" : "Gửi ngay"}
            </button>
          </fieldset>
        )}
        {message && <p role="status">{message}</p>}
      </div>
      <DiscordPreview template={fromMessage(m).template} names={names} />
    </div>
  );
}
