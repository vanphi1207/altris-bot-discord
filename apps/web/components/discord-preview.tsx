import { ComponentType as T } from "discord-api-types/v10";
import { render, type Variables } from "@mc/messages";
import { Markdown, type Names } from "./markdown";

/** Vẽ đúng kết quả của render(), tức là đúng dữ liệu bot gửi lên Discord */
export function DiscordPreview({ template, vars, names }: { template: unknown; vars?: Variables; names?: Names }) {
  let box: ReturnType<typeof render> | undefined;
  try {
    box = render(template, vars);
  } catch {
    // Đang gõ dở: chưa đủ nội dung hoặc URL chưa hợp lệ
  }
  const color = box?.accent_color;
  return (
    <aside className="preview" aria-label="Xem trước trên Discord">
      <div className="bot">Altris<span>APP</span></div>
      {!box ? <p>Nhập nội dung và URL hợp lệ để xem trước.</p> : (
        <div className="card" style={color === undefined || color === null ? undefined : { borderLeft: `4px solid #${color.toString(16).padStart(6, "0")}` }}>
          {box.components.map((c, i) => {
            if (c.type === T.TextDisplay) return <div key={i}><Markdown text={c.content} names={names} /></div>;
            if (c.type === T.Separator) return <hr key={i} />;
            if (c.type === T.Section) return (
              <div key={i} className="section">
                <div>{c.components.map((t, n) => <Markdown key={n} text={t.content} names={names} />)}</div>
                {c.accessory.type === T.Thumbnail && <img src={c.accessory.media.url} alt="" />}
              </div>
            );
            if (c.type === T.MediaGallery) return (
              <div key={i} className="gallery">{c.items.map((g, n) => <img key={n} src={g.media.url} alt="" />)}</div>
            );
            if (c.type === T.ActionRow) return (
              <div key={i}>{c.components.map((b, n) => "url" in b && "label" in b &&
                <a key={n} className="button" href={b.url} target="_blank" rel="noreferrer">{b.label} ↗</a>)}</div>
            );
            return null;
          })}
        </div>
      )}
    </aside>
  );
}
