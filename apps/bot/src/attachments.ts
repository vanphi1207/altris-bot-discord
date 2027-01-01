import { deleteFile, saveFile } from "@mc/storage";

/** File lớn hơn mức này chỉ giữ link, để đóng một ticket không ngốn hết RAM và đĩa */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export type SavedFile = { name: string; url: string; key?: string };
type Source = { name: string; url: string; size: number };

/**
 * Tải file đính kèm về storage vì link Discord sẽ hết hạn.
 * Lỗi mạng thì ném ra để kênh không bị xóa; file đã mất (404) thì chỉ giữ link.
 */
export async function keepFile(file: Source): Promise<SavedFile> {
  const link = { name: file.name, url: file.url };
  if (file.size > MAX_ATTACHMENT_BYTES) return link;
  const res = await fetch(file.url, { signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) return link;
  if (!res.ok) throw new Error(`Không tải được ${file.name}: HTTP ${res.status}`);
  return { ...link, key: await saveFile(new Uint8Array(await res.arrayBuffer())) };
}

export const dropFiles = (files: SavedFile[]) =>
  Promise.all(files.map((f) => (f.key ? deleteFile(f.key).catch(console.error) : undefined)));
