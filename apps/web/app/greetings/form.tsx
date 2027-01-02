"use client";

import { useState, useTransition } from "react";
import { greetingTemplate, type Greeting, type GreetingKind, type Item } from "@mc/messages";
import { DiscordPreview } from "../../components/discord-preview";
import { saveGreeting, testGreeting } from "./actions";

const FIELDS = [
  ["title", "Tiêu đề"], ["content", "Nội dung"], ["banner", "URL banner"],
  ["footer", "Dòng cuối"], ["buttonLabel", "Chữ trên nút"], ["buttonUrl", "Link của nút"],
] as const;
const style = { display: "block", width: "100%", margin: "4px 0 16px" };

type Props = { kind: GreetingKind; initial: Greeting; channel: string; channels: Item[] };

export function GreetingForm({ kind, initial, channel, channels }: Props) {
  const [g, setG] = useState(initial);
  const [channelId, setChannelId] = useState(channel);
  const [saved, setSaved] = useState(JSON.stringify([initial, channel]));
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const dirty = saved !== JSON.stringify([g, channelId]);
  const set = <K extends keyof Greeting>(key: K, value: Greeting[K]) => setG((v) => ({ ...v, [key]: value }));

  const sample = {
    user: "Thành viên mới", user_mention: "**@Thành viên mới**", server: "Tên server", member_count: 128,
    userAvatar: "https://cdn.discordapp.com/embed/avatars/0.png", ip: "play.example.com", version: "1.21",
  };

  return (
    <div className="split">
      <form onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await saveGreeting(kind, g, channelId);
          setMessage(result);
          if (result.startsWith("Đã lưu")) setSaved(JSON.stringify([g, channelId]));
        });
      }}>
        <p><label><input type="checkbox" checked={g.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Bật tin này</label></p>
        <label>Kênh
          <select value={channelId} onChange={(e) => setChannelId(e.target.value)} style={style}>
            <option value="">— chưa đặt —</option>
            {channelId && !channels.some((c) => c.id === channelId) && <option value={channelId}>Không tìm thấy ({channelId})</option>}
            {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <p>Biến dùng được: {"{user} {user_mention} {server} {member_count} {ip} {version}"}</p>
        {FIELDS.map(([name, label]) => (
          <label key={name}>{label}
            {name === "content"
              ? <textarea rows={5} value={g[name]} onChange={(e) => set(name, e.target.value)} style={style} />
              : <input value={g[name]} onChange={(e) => set(name, e.target.value)} style={style} />}
          </label>
        ))}
        <p>
          <label><input type="checkbox" checked={g.showAvatar} onChange={(e) => set("showAvatar", e.target.checked)} /> Hiện avatar</label>{" "}
          <label>Màu <input type="color" value={g.color} onChange={(e) => set("color", e.target.value)} /></label>
        </p>
        <button disabled={pending || !dirty}>Lưu</button>{" "}
        <button type="button" disabled={pending || !dirty} onClick={() => { setG(initial); setChannelId(channel); }}>Khôi phục</button>{" "}
        {/* Gửi thử dùng bản đã lưu, nên khóa khi còn thay đổi */}
        <button type="button" disabled={pending || dirty || !channelId} onClick={() => start(async () => setMessage(await testGreeting(kind)))}>Gửi thử</button>
        {dirty && <p>Có thay đổi chưa lưu.</p>}
        {message && <p role="status">{message}</p>}
      </form>
      <DiscordPreview template={greetingTemplate(g)} vars={sample} />
    </div>
  );
}
