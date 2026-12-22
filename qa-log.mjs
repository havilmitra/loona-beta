import { createHash } from "node:crypto";

const userCode = (account) =>
  createHash("sha256")
    .update("loona-qa:" + account)
    .digest("hex")
    .slice(0, 12);
const lifetime = 90 * 86400000;
export function createQaLog(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS qaLog(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      question TEXT NOT NULL, answer TEXT NOT NULL,
      model TEXT NOT NULL, created INTEGER NOT NULL, elapsed INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS qaLogAge ON qaLog(created);
    CREATE INDEX IF NOT EXISTS qaLogAccount ON qaLog(account);
    CREATE TRIGGER IF NOT EXISTS clearQaLog AFTER UPDATE OF chat ON accounts
      WHEN NEW.chat='[]' BEGIN DELETE FROM qaLog WHERE account=NEW.id; END;
  `);
  for (const column of ["snapshot", "review"]) {
    if (
      !db
        .prepare("PRAGMA table_info(qaLog)")
        .all()
        .some((c) => c.name === column)
    )
      db.exec("ALTER TABLE qaLog ADD COLUMN " + column + " TEXT");
  }
  db.function("qa_user", { deterministic: true }, userCode);
  const insert = db.prepare(
    "INSERT INTO qaLog(account,question,answer,model,created,elapsed,snapshot) VALUES(?,?,?,?,?,?,?)",
  );
  const purge = db.prepare("DELETE FROM qaLog WHERE created<=?");
  const prune = () => purge.run(Date.now() - lifetime);
  prune();
  return {
    prune,
    record(account, question, answer, model, started, snapshot = null) {
      const now = Date.now();
      insert.run(
        account,
        question,
        answer,
        model,
        now,
        Math.max(0, now - started),
        JSON.stringify(snapshot),
      );
    },
    entry(id) {
      return db
        .prepare("SELECT * FROM qaLog WHERE id=? AND created>?")
        .get(id, Date.now() - lifetime);
    },
    save(id, review) {
      if (
        !db
          .prepare("UPDATE qaLog SET review=? WHERE id=? AND created>?")
          .run(JSON.stringify(review), id, Date.now() - lifetime).changes
      )
        throw Error();
    },
    page({ search = "", before = null, bulk = false }) {
      if (
        typeof search !== "string" ||
        search.length > 150 ||
        (before !== null && (!Number.isSafeInteger(before) || before < 1))
      )
        return null;
      const where =
        "created>? AND (instr(lower(question),lower(?)) OR instr(lower(answer),lower(?)) OR qa_user(account)=lower(?))";
      const args = [
        Date.now() - lifetime,
        search.trim(),
        search.trim(),
        search.trim(),
      ];
      const total = db
        .prepare("SELECT count(*) AS n FROM qaLog WHERE " + where)
        .get(...args).n;
      const size = bulk === true ? 500 : 50;
      const rows = db
        .prepare(
          "SELECT id,account,created,elapsed,question,answer,model,review, snapshot IS NOT NULL AND snapshot != 'null' AS hasContext FROM qaLog WHERE " +
            where +
            " AND id<? ORDER BY id DESC LIMIT ?",
        )
        .all(...args, before ?? Number.MAX_SAFE_INTEGER, size + 1);
      const next = rows.length > size ? rows[size - 1].id : null;
      return {
        total,
        next,
        rows: rows
          .slice(0, size)
          .map(({ account, created, review, ...rest }) => ({
            ...rest,
            review: JSON.parse(review || "null"),
            date: new Date(created).toISOString(),
            user: userCode(account),
          })),
      };
    },
  };
}
