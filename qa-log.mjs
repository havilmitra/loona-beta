import { normalizeReview } from "./review-models.mjs";
import { topicFor, topics } from "./topics.mjs";
import { createHash } from "node:crypto";

export const userCode = (account) =>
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
  for (const column of ["snapshot", "review", "status", "detail"]) {
    if (
      !db
        .prepare("PRAGMA table_info(qaLog)")
        .all()
        .some((c) => c.name === column)
    )
      db.exec("ALTER TABLE qaLog ADD COLUMN " + column + " TEXT");
  }
  db.function("qa_topic", { deterministic: true }, topicFor);
  db.function("qa_user", { deterministic: true }, userCode);
  const insert = db.prepare(
    "INSERT INTO qaLog(account,question,answer,model,created,elapsed,snapshot) VALUES(?,?,?,?,?,?,?)",
  );
  const purge = db.prepare("DELETE FROM qaLog WHERE created<=?");
  const prune = () => purge.run(Date.now() - lifetime);
  prune();
  return {
    prune,
    start(account, question, model, started) {
      const entry = db
        .prepare(
          "INSERT INTO qaLog(account,question,answer,model,created,elapsed,status) VALUES(?,?,'',?,?,0,'pending')",
        )
        .run(account, question, model, started).lastInsertRowid;
      return (status, answer = "", snapshot = null) => {
        try {
          db.prepare(
            "UPDATE qaLog SET status=?,answer=?,snapshot=?,elapsed=? WHERE id=? AND status='pending'",
          ).run(
            status,
            answer,
            JSON.stringify(snapshot),
            Date.now() - started,
            entry,
          );
        } catch {
          console.warn("Could not finish Q&A entry");
        }
      };
    },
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
    forDetail(account, question, answer) {
      return db.prepare(`SELECT id,model,snapshot,detail FROM qaLog
        WHERE account=? AND question=? AND answer=? AND status='answered'
        AND created>? ORDER BY id DESC LIMIT 1`).get(account,question,answer,Date.now()-lifetime);
    },
    storeDetail(account, id, detail) {
      return db.prepare("UPDATE qaLog SET detail=? WHERE account=? AND id=? AND created>? AND detail IS NULL")
        .run(detail, account, id, Date.now()-lifetime).changes === 1;
    },
    entry(id) {
      return db
        .prepare(
          "SELECT * FROM qaLog WHERE id=? AND created>? AND coalesce(status,'answered')='answered'",
        )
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
    page({
      search = "",
      before = null,
      bulk = false,
      outcome = "",
      topic = "",
    }) {
      if (
        ![
          "",
          "failed",
          "answered",
          "cancelled",
          "declined",
          "pending",
          "interrupted",
        ].includes(outcome) ||
        !["", ...topics].includes(topic) ||
        typeof search !== "string" ||
        search.length > 150 ||
        (before !== null && (!Number.isSafeInteger(before) || before < 1))
      )
        return null;
      let where =
        "created>? AND (instr(lower(question),lower(?)) OR instr(lower(answer),lower(?)) OR qa_user(account)=lower(?))";
      const args = [
        Date.now() - lifetime,
        search.trim(),
        search.trim(),
        search.trim(),
      ];
      if (outcome) {
        where += " AND coalesce(status,'answered')=?";
        args.push(outcome);
      }
      if (topic) {
        where += " AND qa_topic(question)=?";
        args.push(topic);
      }
      const total = db
        .prepare("SELECT count(*) AS n FROM qaLog WHERE " + where)
        .get(...args).n;
      const size = bulk === true ? 500 : 50;
      const rows = db
        .prepare(
          "SELECT id,account,created,elapsed,question,answer,model,review,coalesce(status,'answered') AS status, snapshot IS NOT NULL AND snapshot != 'null' AS hasContext FROM qaLog WHERE " +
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
            topic: topicFor(rest.question),
            review: normalizeReview(JSON.parse(review || "null")),
            date: new Date(created).toISOString(),
            user: userCode(account),
          })),
      };
    },
  };
}
