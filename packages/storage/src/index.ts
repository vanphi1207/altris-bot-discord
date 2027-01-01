import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // giới hạn đính kèm của server Discord chưa boost

// Web và bot đều chạy trong apps/*, nên mặc định là thư mục storage ở gốc dự án
const root = () => path.resolve(process.env.STORAGE_DIR || "../../storage");

/** Khóa do server sinh ra, không dùng tên người dùng gửi lên làm đường dẫn */
export async function saveFile(data: Uint8Array) {
  const key = randomUUID();
  await mkdir(root(), { recursive: true });
  await writeFile(path.join(root(), key), data);
  return key;
}

export const loadFile = (key: string) => readFile(path.join(root(), path.basename(key)));

export const deleteFile = (key: string) => rm(path.join(root(), path.basename(key)), { force: true });
