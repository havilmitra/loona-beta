import { createQaLog } from "../qa-log.mjs";
import assert from "node:assert/strict";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { createPlans } from "../premium.mjs";
process.env.ANTHROPIC_API_KEY = "test-sonnet";
process.env.LOONA_AI = "auto";
process.env.GEMINI_API_KEY = "fake-test-key";
delete process.env.RAILWAY_PROJECT_ID;
const { installAI } = await import("../live.mjs");
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE accounts(id TEXT PRIMARY KEY, chat TEXT); INSERT INTO accounts(id) VALUES('a'),('b')",
);
const plans = createPlans(db, true);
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
const calls = [];
let mode = "end_turn";
global.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  calls.push({ url, headers: opts.headers, body });
  if (mode === "429") return new Response("", { status: 429 });
  const delta = (d) => ({ type: "content_block_delta", delta: d });
  const raw = [
    delta({ type: "thinking_delta", thinking: "hidden" }),
    delta({ type: "text_delta", text: "Taurus Sun " }),
    delta({ type: "text_delta", text: "favors steady progress." }),
    { type: "message_delta", delta: { stop_reason: mode } },
    ...(mode === "broken" ? [] : [{ type: "message_stop" }]),
  ]
    .map((e) => "data: " + JSON.stringify(e) + "\r\n\r\n")
    .join("");
  return new Response(
    new ReadableStream({
      start(c) {
        const b = new TextEncoder().encode(raw);
        c.enqueue(b.slice(0, 26));
        c.enqueue(b.slice(26));
        c.close();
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
  const reply = await ask("a", "chat", [
    { role: "user", content: "Should I take the promotion?" },
  ]);
  assert.equal(reply.at(-1).answer, "Taurus Sun favors steady progress.");
  assert.doesNotMatch(JSON.stringify(reply), /hidden/);
  assert.equal(plans.change("a").total, 4);
  assert.deepEqual(
    calls[0].body.messages.map((m) => m.role),
    ["user", "assistant", "user"],
  );
  assert.match(calls[0].body.system, /Taurus/);
  assert.equal(calls[0].body.output_config.effort, "high");
  plans.change("b", "upgrade", crypto.randomUUID());
  assert.ok((await ask("b")).at(-1).answer);
  assert.match(calls.at(-1).body.messages.at(-1).content, /Calendar year/);
  assert.ok((await ask("b", "daily", "")).at(-1).answer);
  assert.ok(
    (
      await ask("b", "partner", {
        chart: { sun: "Leo", moon: "Libra", rising: "Virgo" },
        type: "partner",
      })
    ).at(-1).answer,
  );
  assert.equal(plans.change("b").total, 9);
  for (mode of ["429", "refusal", "max_tokens", "broken"]) {
    assert.ok((await ask()).at(-1).error);
    assert.equal(plans.change("a").total, 4);
  }
  assert.equal(calls.length, 8);
  for (const { url, headers, body } of calls) {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(headers["x-api-key"], "test-sonnet");
    assert.equal(body.model, "claude-sonnet-5-6");
    assert.doesNotMatch(
      JSON.stringify(body),
      /SecretName|London|1990-05-03|test-sonnet/,
    );
  }
  assert.equal(log.page({}).total, 6);
  assert.equal(log.page({}).rows.filter(r=>r.status==="failed").length,4);
  assert.ok(log.page({}).rows.every((r) => r.model === "claude-sonnet-5-6"));
  console.log(
    "Sonnet simulated Free and Pro, context, privacy, model logging and refunds passed",
  );
} finally {
  global.fetch = local;
  server.close();
  db.close();
}
