import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createQaLog } from "../qa-log.mjs";
import { betaAccess } from "../beta.mjs";
import { installMetrics, dashboard, tracked } from "../analytics.mjs";

const db = new DatabaseSync(":memory:");
db.exec(
  "PRAGMA foreign_keys=ON; CREATE TABLE accounts(id TEXT PRIMARY KEY,chat TEXT); INSERT INTO accounts VALUES('owner','[1]'),('test-user','[1]');",
);
betaAccess(db);
const log = createQaLog(db);
const touch = installMetrics(db);
assert.equal(dashboard(db, 7).median, null);
touch("owner");
touch("owner");
touch("test-user");
assert.equal(db.prepare("SELECT COUNT(*) n FROM activity").get().n, 2);
const now = Date.now();
for (const [q, status, ms] of [
  ["business next year", "answered", 1000],
  ["will i get married", "answered", 4000],
  ["when will i get rick", "failed", 20],
]) {
  log.start(
    "test-user",
    q,
    "claude",
    now - ms,
  )(status, status === "answered" ? "test answer" : "");
  db.prepare("update qaLog set elapsed=? where question=?").run(ms, q);
}
db.prepare("update qaLog set created=? where status='failed'").run(
  now - 8 * 86400000,
);
await tracked("claude", async () => ({ tokens: { input: 320, output: 92 } }))(
  "test",
  { kind: "chat" },
);
await assert.rejects(
  tracked("claude", async () => {
    throw Error();
  })("test", { kind: "chat" }),
);
const week = dashboard(db, 7),
  month = dashboard(db, 30);
assert.equal(week.active.today, 2);
assert.equal(week.total, 2);
assert.equal(week.users.length, 2);
assert.equal(week.median, 2500);
assert.equal(week.p95, 4000);
assert.equal(week.calls[0].n, 2);
assert.equal(week.calls[0].failed, 1);
assert.equal(week.calls[0].output, 92);
assert.equal(month.outcomes.failed, 1);
assert.equal(month.topics.Money, 1);
assert.equal(month.users.find((u) => u.count === 3).days, 2);
assert.equal(Math.max(...week.grid.flat()), 2);
assert.equal(log.page({ topic: "Money", outcome: "failed" }).total, 1);
assert.equal(log.page({ topic: "Money", outcome: "answered" }).total, 0);
assert.equal(log.page({ outcome: "bad" }), null);
assert.ok(!JSON.stringify(month).includes("test-user"));
const done = log.start("test-user", "question", "claude", now);
db.exec("UPDATE accounts SET chat='[]' WHERE id='test-user'");
done("answered", "answer");
assert.equal(dashboard(db, 90).total, 0);
db.exec("DELETE FROM accounts WHERE id='test-user'");
assert.equal(dashboard(db, 7).users.length, 1);
db.close();
console.log(
  "Dashboard counts, privacy, outcomes, deletion, date ranges and token usage passed",
);
