import {
  ButtonStyle, ComponentType, SeparatorSpacingSize,
  type APIComponentInContainer, type APIContainerComponent,
} from "discord-api-types/v10";
import { templateSchema, type Block } from "./schema";

export type Variables = Record<string, string | number>;

/** Thay {ten} trong mọi chuỗi; biến không có giá trị được giữ nguyên để dễ phát hiện */
function fill(value: unknown, vars: Variables): unknown {
  if (typeof value === "string") {
    return value.replace(/\{(\w+)\}/g, (raw, key) => (Object.hasOwn(vars, key) ? String(vars[key]) : raw));
  }
  if (Array.isArray(value)) return value.map((v) => fill(v, vars));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, vars)]));
  }
  return value;
}

const textDisplay = (content: string) => ({ type: ComponentType.TextDisplay as const, content });

function toComponent(b: Block): APIComponentInContainer {
  switch (b.type) {
    case "text":
      return textDisplay(b.content);
    case "separator":
      return {
        type: ComponentType.Separator,
        spacing: b.large ? SeparatorSpacingSize.Large : SeparatorSpacingSize.Small,
      };
    case "section":
      return {
        type: ComponentType.Section,
        components: b.texts.map(textDisplay),
        accessory: { type: ComponentType.Thumbnail, media: { url: b.thumbnail } },
      };
    case "gallery":
      return { type: ComponentType.MediaGallery, items: b.urls.map((url) => ({ media: { url } })) };
    case "links":
      return {
        type: ComponentType.ActionRow,
        components: b.buttons.map((x) => ({
          type: ComponentType.Button, style: ButtonStyle.Link, label: x.label, url: x.url,
        })),
      };
  }
}

/** Đếm cả component lồng nhau, đúng như cách Discord tính giới hạn 40 */
function count(node: { components?: unknown[]; accessory?: unknown }): number {
  const children = (node.components ?? []) as (typeof node)[];
  return 1 + (node.accessory ? 1 : 0) + children.reduce((sum, c) => sum + count(c), 0);
}

export function render(template: unknown, vars: Variables = {}): APIContainerComponent {
  const { accentColor, blocks } = templateSchema.parse(fill(template, vars));
  const container: APIContainerComponent = {
    type: ComponentType.Container,
    accent_color: accentColor,
    components: blocks.map(toComponent),
  };
  if (count(container) > 40) throw new Error("Tin nhắn vượt quá 40 component");

  const length = blocks.reduce(
    (sum, b) => sum + (b.type === "text" ? b.content.length : b.type === "section" ? b.texts.join("").length : 0),
    0,
  );
  if (length > 4000) throw new Error("Tin nhắn vượt quá 4000 ký tự");
  return container;
}
