import {createQaLog} from "../qa-log.mjs";
import assert from "node:assert/strict";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { createPlans } from "../premium.mjs";
delete process.env.ANTHROPIC_API_KEY;
process.env.LOONA_AI = "gemini";
process.env.GEMINI_API_KEY = "fake-test-key";
delete process.env.RAILWAY_PROJECT_ID;
const { installAI } = await import("../live.mjs");
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE accounts(id TEXT PRIMARY KEY, chat TEXT); INSERT INTO accounts(id) VALUES('a'),('b')",
);
const plans = createPlans(db, false, Date.now, true);
const app = express();
app.use(express.json(), (req, res, next) => {
  req.account = {
    id: req.body.id,
    profile: JSON.stringify({
      name: "SecretName",
      city: "London",
      date: "1990-05-03",
      lat: 51.5,
      lon: 0,
      time: "09:00",
    }),
    chat: JSON.stringify([
      { role: "user", content: "What about my career?" },
      { role: "assistant", content: "You mentioned a promotion." },
    ]),
  };
  next();
});
const log = createQaLog(db);
installAI(app, plans, log);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const local = global.fetch;
let mode = "STOP",
  active = 0,
  peak = 0;
const sent = [];
global.fetch = async (url, opts) => {
  assert.match(
    url,
    /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-[\w.-]+:streamGenerateContent\?alt=sse$/,
  );
  assert.equal(opts.headers["x-goog-api-key"], "fake-test-key");
  assert.doesNotMatch(opts.body, /SecretName|1990-05-03|London|fake-test-key/);
  sent.push(JSON.parse(opts.body));
  if (mode === "429") return new Response("", { status: 429 });
  peak = Math.max(peak, ++active);
  await new Promise((resolve) => setTimeout(resolve, 25));
  active--;
  const data = (c) =>
    "data: " + JSON.stringify({ candidates: [c] }) + "\r\n\r\n";
  const raw =
    data({
      content: {
        parts: [{ text: "hidden", thought: true }, { text: "Taurus " }],
      },
    }) +
    data({
      content: { parts: [{ text: "Sun favors steady progress." }] },
      finishReason: mode || undefined,
    });
  return new Response(
    new ReadableStream({
      start(controller) {
        const bytes = new TextEncoder().encode(raw);
        controller.enqueue(bytes.slice(0, 23));
        controller.enqueue(bytes.slice(23));
        controller.close();
      },
    }),
  );
};
const ask = async (
  id = "a",
  kind = "chat",
  extra = [{ role: "user", content: "Will I get married this year?" }],
) => {
  const r = await local(
    "http://127.0.0.1:" + server.address().port + "/api/ai",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        kind,
        extra,
        date: new Date().toDateString(),
      }),
    },
  );
  assert.equal(r.status, 200);
  return (await r.text()).trim().split("\n").map(JSON.parse);
};
try {
  const [events] = await Promise.all([ask(), ask("b")]);
  assert.equal(peak, 2);
  assert.equal(events.at(-1).answer, "Taurus Sun favors steady progress.");
  assert.doesNotMatch(JSON.stringify(events), /hidden/);
  assert.deepEqual(
    sent[0].contents.map((t) => t.role),
    ["user", "model", "user"],
  );
  assert.match(
    sent[0].contents[2].parts[0].text,
    /No opening disclaimer/,
  );
  assert.match(sent[0].systemInstruction.parts[0].text, /Quality comes first/);
  assert.match(sent[0].systemInstruction.parts[0].text, /Taurus/);
  for (mode of ["MAX_TOKENS", "SAFETY", "", "429"]) {
    assert.ok((await ask()).at(-1).error);
    assert.equal(plans.change("a").total, 9);
  }
  mode = "STOP";
  for (const [kind, extra] of [
    ["daily", ""],
    [
      "partner",
      {
        type: "partner",
        chart: { sun: "Leo", moon: "Libra", rising: "Virgo" },
      },
    ],
  ]) {
    assert.ok((await ask("a", kind, extra)).at(-1).answer);
    assert.equal(sent.at(-1).contents.length, 1);
  }
  assert.equal(plans.change("a").total, 9);
  const followUp = "Should I say yes?";
  const reply = await ask("a", "chat", [{ role: "user", content: followUp }]);
  assert.ok(reply.at(-1).answer);
  assert.equal(sent.at(-1).contents.at(-1).parts[0].text, followUp);
  assert.equal(plans.change("a").total, 8);
  const businessQuestion = "how will my business do next year";
  await ask("a", "chat", [{role:"user",content:businessQuestion}]);
  const forecast = sent.at(-1).systemInstruction.parts[0].text;
  assert.match(forecast,/customer demand/);
  assert.ok(forecast.includes("Calendar year "+(new Date().getFullYear()+1)));
  assert.match(forecast,/transiting (Jupiter|Saturn|Mars)/);
  assert.doesNotMatch(forecast,/chart cannot confirm|exactly two/);
  assert.equal(sent.at(-1).generationConfig.temperature,0.65);
  const page = log.page({});
  assert.equal(page.total, 8);
  assert.equal(page.rows[0].question, businessQuestion);
  assert.equal(page.rows[0].answer, reply.at(-1).answer);
  assert.equal(log.page({search:"yes?"}).total,1);
  assert.equal(log.page({search:"progress"}).total,4);
  assert.equal(new Set(page.rows.map(r=>r.user)).size,2);
  assert.ok(!("account" in page.rows[0]));
  db.exec("UPDATE accounts SET chat='[]' WHERE id='a'");
  assert.equal(log.page({}).total,1);
  db.exec("DELETE FROM accounts WHERE id='b'");
  assert.equal(log.page({}).total,0);
  for(let i=0;i<55;i++) log.record("a","q"+i,"answer","model",Date.now());
  const first=log.page({});
  assert.equal(first.rows.length,50);
  assert.equal(log.page({before:first.next}).rows.length,5);
  db.exec("UPDATE qaLog SET created=0");
  assert.equal(log.page({}).total,0);
  log.prune();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM qaLog").get().n,0);
  console.log(
    "Gemini simulated streaming, chart, context, privacy, concurrency, daily, partner and quota tests passed",
  );
} finally {
  global.fetch = local;
  server.close();
  db.close();
}
