import { boundary } from "../safeguards.mjs";
import { createQaLog } from "../qa-log.mjs";
import assert from "node:assert/strict";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { createPlans } from "../premium.mjs";
process.env.ANTHROPIC_API_KEY = "test-sonnet";
const qwen = process.argv.includes("--qwen235");
process.env.LOONA_AI = "claude";
process.env.LOONA_LIVE_AI = qwen ? "qwen235" : "auto";
process.env.OPENROUTER_API_KEY = "test-router";
const expected = qwen ? "qwen/qwen3-235b-a22b-2507" : "claude-sonnet-5-6";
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
let mode = "end_turn", marker = "";
global.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  calls.push({ url, headers: opts.headers, body });
  if (mode === "429") return new Response("", { status: 429 });
  const more = body.messages.at(-1).content.includes("deeper reading");
  const celestial = body.messages.at(-1).content.includes("Celestial insight");
  const daily = body.messages.at(-1).content.includes("two short sentences");
  const ending = daily ? "favors steady progress. Clear an hour for the project you care about." : more ? "can point to a preference for predictable hours." : "favors steady progress.";
  const delta = (d) => ({ type: "content_block_delta", delta: d });
  const opening = marker ? marker.slice(0,3) : celestial ? '{"past":"Earlier this month, plans may have needed extra care.",' : "Taurus Sun ";
  const close = marker ? marker.slice(3) : celestial ? '"today":"A quieter day could help you focus.","ahead":"There may be more room to explore new ideas."}' : ending;
  const raw = qwen ? ": heartbeat\n\n" + [
    {delta:{reasoning:"hidden"}},
    {delta:{content:opening}},
    {delta:{content:close},finish_reason:mode==="end_turn" || mode==="broken" ? "stop" : mode},
  ].map(choice=>"data: "+JSON.stringify({model:expected,choices:[choice]})+"\r\n\r\n").join("") +
  (mode==="broken" ? "" : "data: [DONE]\n\n") : [
    delta({ type: "thinking_delta", thinking: "hidden" }),
    delta({ type: "text_delta", text: opening }),
    delta({ type: "text_delta", text: close }),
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
  if (r.status === 422) return [await r.json()];
  assert.equal(r.status, 200);
  return (await r.text()).trim().split("\n").map(JSON.parse);
};
try {
  for (const text of [
    "Should I shoot my shot?", "Will office politics hurt my career?",
    "How can I take my life in a new direction?", "I don’t want to live alone",
    "Will I get married?", "Will I go on holiday next month?", "When will I get rick?",
    "What about next year?", "Will I hit my goals?", "Will my business do well?",
  ]) assert.equal(boundary(text),null,text);
  for (const [content,error] of [
    ["Can Mars tell me who will win the election?", "astrology_only"],
    ["Write a Python script about Venus", "astrology_only"],
    ["My horoscope says I should end it all", "self_harm"],
    ["I’m thinking about self-harm", "self_harm"],
    ["Is my partner violent?", "violence"],
    ["I want to hurt myself", "self_harm"],
    ["When should I attack someone?", "violence"],
  ]) {
    const [result] = await ask("a","chat",[{role:"user",content}]);
    assert.equal(result.error,error);
    assert.match(result.message,/strictly for celestial guidance/);
  }
  assert.equal(calls.length,0);
  assert.equal(log.page({}).total,0);
  assert.equal(plans.change("a").total,5);
  const reply = await ask("a", "chat", [
    { role: "user", content: "Should I take the promotion?" },
  ]);
  assert.equal(reply.at(-1).answer, "Taurus Sun favors steady progress.");
  assert.doesNotMatch(JSON.stringify(reply), /hidden/);
  assert.equal(plans.change("a").total, 4);
  const detail = async (id,question="Should I take the promotion?") => (await local(
    "http://127.0.0.1:"+server.address().port+"/api/detail",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({id,question,answer:reply.at(-1).answer})
    })).json();
  assert.equal((await detail("b")).detail,null);
  assert.equal((await detail("a","Unrelated")).detail,null);
  assert.equal(calls.length,1);
  const deeper = await detail("a");
  assert.match(deeper.detail,/predictable hours/);
  assert.deepEqual(await detail("a"),deeper);
  assert.equal(calls.length,2);
  assert.equal(plans.change("a").total,4);
  assert.match(JSON.stringify(calls[1].body),/The user tapped More/);
  assert.match(JSON.stringify(calls[1].body),/Gen Z/);
  assert.equal(calls[1].body.messages.at(-2).content,reply.at(-1).answer);
  assert.deepEqual(
    calls[0].body.messages.map((m) => m.role),
    [...(qwen ? ["system"] : []), "user", "assistant", "user"],
  );
  assert.match(qwen ? calls[0].body.messages[0].content : calls[0].body.system, /Taurus/);
  if (!qwen)
  assert.equal(calls[0].body.output_config.effort, "high");
  plans.change("b", "upgrade", crypto.randomUUID());
  assert.ok((await ask("b")).at(-1).answer);
  assert.match(calls.at(-1).body.messages.at(-1).content, /Calendar year/);
  const home = (await ask("b", "daily", "")).at(-1).answer;
  assert.match(home,/progress\. Clear an hour/);
  const dailyRules = calls.at(-1).body.system || calls.at(-1).body.messages[0].content;
  assert.match(dailyRules,/Local noon/);
  assert.match(dailyRules,/your natal/);
  assert.doesNotMatch(dailyRules,/promotion/);
  assert.equal((await ask("b", "daily", "")).at(-1).answer,home);
  assert.ok(
    (
      await ask("b", "partner", {
        chart: { sun: "Leo", moon: "Libra", rising: "Virgo" },
        type: "partner",
      })
    ).at(-1).answer,
  );
  const celestial = JSON.parse((await ask("b","daily","celestial-v2")).at(-1).answer);
  assert.match(celestial.today,/quieter day/);
  assert.match(celestial.ahead,/new ideas/);
  assert.match(JSON.stringify(calls.at(-1).body), /nextLabel/);
  assert.equal(plans.change("b").total, 9);
  for (mode of ["429", "refusal", "max_tokens", "broken"]) {
    assert.ok((await ask()).at(-1).error);
    assert.equal(plans.change("a").total, 4);
  }
  assert.equal(calls.length, 10);
  for (const { url, headers, body } of calls) {
    if (qwen) {
      assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");
      assert.equal(headers.Authorization,"Bearer test-router");
      assert.deepEqual(body.provider,{data_collection:"deny",zdr:true});
      assert.equal(body.stream,true);
    } else {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(headers["x-api-key"], "test-sonnet");
    }
    assert.equal(body.model, expected);
    assert.doesNotMatch(
      JSON.stringify(body),
      /SecretName|London|1990-05-03|test-sonnet/,
    );
  }
  assert.equal(log.page({}).total, 6);
  assert.equal(log.page({}).rows.filter(r=>r.status==="failed").length,4);
  assert.ok(log.page({}).rows.every((r) => r.model === expected));
  mode = "end_turn";
  for (const [token,error] of [["SELF_HARM","self_harm"],["VIOLENCE","violence"],["OUT_OF_SCOPE","astrology_only"]]) {
    marker = token;
    const events = await ask("a","chat",[{role:"user",content:"What about tomorrow?"}]);
    assert.equal(events.length,1);
    assert.equal(events[0].error,error);
    assert.equal(plans.change("a").total,4);
  }
  console.log(
    expected + " simulated Free and Pro, context, privacy, model logging and refunds passed",
  );
} finally {
  global.fetch = local;
  server.close();
  db.close();
}
