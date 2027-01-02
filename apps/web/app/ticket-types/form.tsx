"use client";

import { useState, useTransition } from "react";
import type { Item, TicketTypeInput } from "@mc/messages";
import { deleteType, saveType } from "./actions";

const style = { display: "block", width: "100%", margin: "4px 0 16px" };
type Props = { id: string | null; initial: TicketTypeInput; categories: Item[]; roles: Item[] };

export function TypeForm({ id, initial, categories, roles }: Props) {
  const [t, setT] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const set = <K extends keyof TicketTypeInput>(k: K, v: TicketTypeInput[K]) => setT((old) => ({ ...old, [k]: v }));
  const question = (n: number, patch: Partial<TicketTypeInput["questions"][number]>) =>
    set("questions", t.questions.map((q, i) => (i === n ? { ...q, ...patch } : q)));

  const text = (k: "name" | "emoji" | "prefix" | "intro", label: string) => (
    <label>{label}<input value={t[k]} onChange={(e) => set(k, e.target.value)} style={style} /></label>
  );
  const select = (k: "categoryId" | "staffRoleId", label: string, items: Item[]) => (
    <label>{label}
      <select value={t[k]} onChange={(e) => set(k, e.target.value)} style={style}>
        <option value="">— theo trang Cài đặt —</option>
        {t[k] && !items.some((i) => i.id === t[k]) && <option value={t[k]}>Không tìm thấy ({t[k]})</option>}
        {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
    </label>
  );
  const check = (k: "pingStaff" | "enabled", label: string) => (
    <label><input type="checkbox" checked={t[k]} onChange={(e) => set(k, e.target.checked)} /> {label} </label>
  );

  return (
    <div style={{ maxWidth: 640 }}>
      {text("name", "Tên")}
      {text("emoji", "Emoji (tùy chọn)")}
      <label>Màu nút
        <select value={t.style} onChange={(e) => set("style", e.target.value as TicketTypeInput["style"])} style={style}>
          <option value="primary">Xanh tím</option><option value="secondary">Xám</option>
          <option value="success">Xanh lá</option><option value="danger">Đỏ</option>
        </select>
      </label>
      {text("prefix", "Tiền tố tên kênh (không dấu cách)")}
      {text("intro", "Tin mở đầu trong ticket")}
      {select("categoryId", "Danh mục", categories)}
      {select("staffRoleId", "Role xử lý", roles)}
      <p>{check("pingStaff", "Ping staff khi mở")}{check("enabled", "Đang bật")}</p>

      <h2>Câu hỏi trong form</h2>
      {t.questions.map((q, n) => (
        <p key={n}>
          <input aria-label={`Câu hỏi ${n + 1}`} value={q.label} maxLength={45} onChange={(e) => question(n, { label: e.target.value })} />{" "}
          <label><input type="checkbox" checked={q.long} onChange={(e) => question(n, { long: e.target.checked })} /> Ô dài </label>
          <label><input type="checkbox" checked={q.required} onChange={(e) => question(n, { required: e.target.checked })} /> Bắt buộc </label>
          <button disabled={t.questions.length === 1} onClick={() => set("questions", t.questions.filter((_, i) => i !== n))}>Bỏ</button>
        </p>
      ))}
      <p>
        <button disabled={t.questions.length === 5}
          onClick={() => set("questions", [...t.questions, { label: "", long: false, required: false }])}>Thêm câu hỏi</button>
      </p>
      <button disabled={pending} onClick={() => start(async () => setMessage(await saveType(id, t)))}>Lưu</button>{" "}
      {id && <button disabled={pending} onClick={() => { if (confirm(`Xóa loại "${t.name}"?`)) start(() => deleteType(id)); }}>Xóa loại này</button>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
