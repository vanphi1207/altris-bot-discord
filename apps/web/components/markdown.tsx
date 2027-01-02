import type { ReactNode } from "react";

/** id -> tên, để hiện mention như trên Discord */
export type Names = Record<string, string>;

const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|\*(.+?)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|<(@&|@|#)(\d+)>/g;

// Dựng thành phần tử React, không dùng innerHTML, nên nội dung nhập vào không chạy được mã
function inline(text: string, names: Names): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const [all, code, bold, under, strike, italic, label, url, kind, id] = m;
    const key = m.index;
    out.push(text.slice(last, key));
    if (code) out.push(<code key={key}>{code}</code>);
    else if (bold) out.push(<strong key={key}>{inline(bold, names)}</strong>);
    else if (under) out.push(<u key={key}>{inline(under, names)}</u>);
    else if (strike) out.push(<s key={key}>{inline(strike, names)}</s>);
    else if (italic) out.push(<em key={key}>{inline(italic, names)}</em>);
    else if (url) out.push(<a key={key} href={url} target="_blank" rel="noreferrer">{label}</a>);
    else out.push(<span key={key} className="mention">{kind === "#" ? "#" : "@"}{names[id!] ?? id}</span>);
    last = key + all.length;
  }
  out.push(text.slice(last));
  return out;
}

export function Markdown({ text, names = {} }: { text: string; names?: Names }) {
  // Các đoạn ở vị trí lẻ là khối ``` ```
  return text.split(/```(?:\w+\n)?([\s\S]*?)```/).map((part, i) => {
    if (i % 2) return <pre key={i}>{part}</pre>;
    return part.split("\n").map((line, n) => {
      const key = `${i}-${n}`;
      const h = /^(#{1,3}) (.*)/.exec(line);
      if (h) {
        const Tag = `h${h[1]!.length}` as "h1" | "h2" | "h3";
        return <Tag key={key}>{inline(h[2]!, names)}</Tag>;
      }
      if (line.startsWith("-# ")) return <p key={key} className="sub">{inline(line.slice(3), names)}</p>;
      if (line.startsWith("> ")) return <blockquote key={key}>{inline(line.slice(2), names)}</blockquote>;
      const text = line.replace(/^\s*[-*] /, "• ");
      return <p key={key}>{text ? inline(text, names) : "\u00a0"}</p>;
    });
  });
}
