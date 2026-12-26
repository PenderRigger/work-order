import fs from "fs";
import path from "path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "penders.db");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const RECORDINGS_DIR = path.join(UPLOADS_DIR, "recordings");
export const TMP_DIR = path.join(DATA_DIR, "tmp");

export function ensureDataDirs() {
  for (const dir of [DATA_DIR, UPLOADS_DIR, RECORDINGS_DIR, TMP_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}
