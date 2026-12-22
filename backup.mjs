import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
process.umask(0o077);
const src = join(process.env.LOONA_DATA || "private", "loona.sqlite"),
  folder = process.env.LOONA_BACKUP_DIR || "backups";
if (!existsSync(src)) throw Error("Database not found");
mkdirSync(folder, { recursive: true, mode: 0o700 });
const path = join(
  folder,
  new Date().toISOString().replaceAll(":", "-") +
    "-" +
    randomUUID() +
    ".sqlite",
);
const db = new DatabaseSync(src, { readOnly: true });
try {
  await backup(db, path);
} finally {
  db.close();
}
const copy = new DatabaseSync(path);
try {
  copy.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM;",
  );
  if (
    copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
    copy.prepare("PRAGMA foreign_key_check").all().length
  )
    throw Error("Backup integrity check failed");
  console.log("Verified backup", path);
} finally {
  copy.close();
}
