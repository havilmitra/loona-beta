import { userCode } from "./qa-log.mjs";
const day = 86400000;
import { topicFor } from "./topics.mjs";
let insert;
export function usage(model, kind, ok, tokens = {}) {
  try {
    insert?.run(
      Date.now(),
      model,
      kind,
      +ok,
      tokens.input ?? null,
      tokens.output ?? null,
    );
  } catch {
    console.warn("Usage unavailable");
  }
}
export function tracked(model, generate) {
  return async function (prompt, options) {
    const kind = options.kind || "Comparison";
    try {
      const result = await generate(prompt, options);
      usage(model, kind, true, result.tokens);
      return result;
    } catch (e) {
      usage(model, kind, false);
      throw e;
    }
  };
}
export function installMetrics(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS activity(account TEXT REFERENCES accounts(id) ON DELETE CASCADE,bucket INTEGER,ts INTEGER,PRIMARY KEY(account,bucket));
 CREATE INDEX IF NOT EXISTS activityTS ON activity(ts);
 CREATE TABLE IF NOT EXISTS aiCalls(ts INTEGER,model TEXT,kind TEXT,ok INTEGER,input INTEGER,output INTEGER);
 CREATE INDEX IF NOT EXISTS callsTS ON aiCalls(ts);
 CREATE TABLE IF NOT EXISTS measurement(start INTEGER PRIMARY KEY);
 INSERT INTO measurement SELECT unixepoch()*1000 WHERE NOT EXISTS(SELECT 1 FROM measurement);`);
  insert = db.prepare("INSERT INTO aiCalls VALUES(?,?,?,?,?,?)");
  const touch = db.prepare(
    "INSERT INTO activity VALUES(?,?,?) ON CONFLICT(account,bucket) DO UPDATE SET ts=excluded.ts WHERE excluded.ts-activity.ts>=60000",
  );
  const purge = () => {
    for (const name of ["aiCalls", "activity"])
      db.prepare("DELETE FROM " + name + " WHERE ts<?").run(
        Date.now() - 90 * day,
      );
  };
  purge();
  setInterval(purge, 3600000).unref();
  return (id) => {
    const now = Date.now();
    touch.run(id, Math.floor(now / 300000), now);
  };
}
export function dashboard(db, days, now = Date.now()) {
  const start = Math.floor(now / day) * day - (days - 1) * day;
  const series = Array.from({ length: days }, (_, i) => ({
    ts: start + i * day,
    questions: 0,
    users: new Set(),
  }));
  const grid = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => new Set()),
  );
  const people = new Map(),
    outcomes = {},
    topics = {},
    models = {},
    times = [],
    recent = [];
  function seen(account, ts, question = false) {
    const key = userCode(account),
      dt = new Date(ts),
      point = series[Math.floor((ts - start) / day)];
    point.users.add(key);
    grid[(dt.getUTCDay() + 6) % 7][dt.getUTCHours()].add(key);
    if (!people.has(key))
      people.set(key, { key, days: new Set(), last: 0, count: 0 });
    const person = people.get(key);
    person.days.add(point.ts);
    person.last = Math.max(person.last, ts);
    if (question) {
      person.count++;
      point.questions++;
    }
    return key;
  }
  for (const row of db
    .prepare("SELECT account,ts FROM activity WHERE ts BETWEEN ? AND ?")
    .iterate(start, now))
    seen(row.account, row.ts);
  for (const { account, question, model, elapsed, created, status } of db
    .prepare(
      "SELECT account,question,model,elapsed,created,coalesce(status,'answered') AS status FROM qaLog WHERE created BETWEEN ? AND ? ORDER BY created DESC,id DESC",
    )
    .iterate(start, now)) {
    const user = seen(account, created, true),
      topic = topicFor(question);
    outcomes[status] = (outcomes[status] || 0) + 1;
    if (status === "answered") {
      times.push(elapsed);
      models[model] = (models[model] || 0) + 1;
    }
    topics[topic] = (topics[topic] || 0) + 1;

    if (recent.length < 8)
      recent.push({ user, question, topic, created, elapsed, model, status });
  }
  times.sort((a, b) => a - b);
  const calls = db
    .prepare(
      "SELECT model,kind,count(*) n,sum(1-ok) failed,sum(input) input,sum(output) output,count(input) metered FROM aiCalls WHERE ts BETWEEN ? AND ? GROUP BY model,kind ORDER BY n DESC",
    )
    .all(start, now);
  const users = [...people.values()]
    .map((p) => ({ ...p, days: p.days.size }))
    .sort((a, b) => b.last - a.last);
  const active = db
    .prepare(
      `SELECT count(*) month,coalesce(sum(last>=?),0) week,coalesce(sum(last>=?),0) today,coalesce(sum(last>=?),0) recent
    FROM (SELECT account,max(ts) last FROM (
      SELECT account,ts FROM activity WHERE ts BETWEEN ? AND ?
      UNION ALL SELECT account,created ts FROM qaLog WHERE created BETWEEN ? AND ?
    ) GROUP BY account)`,
    )
    .get(
      now - 7 * day,
      now - day,
      now - 300000,
      now - 30 * day,
      now,
      now - 30 * day,
      now,
    );
  return {
    active,
    now,
    start,
    days,
    since: db.prepare("SELECT start FROM measurement").get().start,
    members: db
      .prepare(
        "SELECT count(*) total,sum(active) enabled,sum(joined>=?) joined FROM betaMembers",
      )
      .get(start),
    invites: db
      .prepare("SELECT count(*) n FROM betaInvites WHERE expires>?")
      .get(now).n,
    feedback: db
      .prepare("SELECT count(*) n FROM betaFeedback WHERE created>=?")
      .get(start).n,
    series: series.map((d) => ({ ...d, users: d.users.size })),
    grid: grid.map((r) => r.map((s) => s.size)),
    users,
    topics,
    models,
    recent,
    calls,
    outcomes,
    total: series.reduce((n, s) => n + s.questions, 0),
    median: times.length
      ? (times[Math.floor((times.length - 1) / 2)] +
          times[Math.floor(times.length / 2)]) /
        2
      : null,
    p95: times[Math.ceil(times.length * 0.95) - 1] ?? null,
  };
}
