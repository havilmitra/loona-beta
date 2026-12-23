import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createQaLog } from "../qa-log.mjs";
Object.assign(process.env, {
  OPENROUTER_API_KEY: "test-router",
  ANTHROPIC_API_KEY: "test-a",
  GEMINI_API_KEY: "test-g",
});
const { compare } = await import("../comparison.mjs");
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE accounts(id TEXT PRIMARY KEY,chat TEXT); INSERT INTO accounts VALUES('private-account','[1]')",
);
const log = createQaLog(db);
const question = "how will my business do next year";
log.record(
  "private-account",
  question,
  "Delivered answer",
  "claude-sonnet-5-6",
  Date.now(),
  {
    rules: "Saturn in Scorpio",
    prompt: question + " Calendar year 2027",
    history: [
      { type: "user", text: "My shop" },
      { type: "model", response: ["Previous answer"] },
    ],
  },
);
const lookup = () => log.entry(1);
const run = () => compare(lookup(), (r) => log.save(1, r), lookup);
let calls = 0,
  badScore = true,
  offline = true;
const stream = (events) =>
  new Response(
    events.map((e) => "data: " + JSON.stringify(e) + "\n\n").join(""),
  );
global.fetch = async (url, opts) => {
  calls++;
  const body = JSON.parse(opts.body);
  assert.ok(!opts.body.includes("private-account"));
  if (url.includes("anthropic")) {
    const input = JSON.parse(body.messages[0].content);
    assert.ok(input.answers.every((a) => Object.keys(a).join() === "id,text"));
    const scores = input.answers
      .map((a) => ({
        id: a.id,
        direct: badScore ? 51 : a.text === "Delivered answer" ? 48 : 30,
        context: 25,
        focus: 20,
        reason: "Addresses the trade-off.",
      }))
      .reverse();
    return stream([
      {
        type: "content_block_delta",
        delta: { type: "text_delta", text: JSON.stringify(scores) },
      },
      { type: "message_delta", delta: { stop_reason: "end_turn" } },
      { type: "message_stop" },
    ]);
  }
  assert.match(opts.body, /Saturn in Scorpio/);
  assert.match(opts.body, /Previous answer/);
  assert.match(opts.body, /2027/);
  if (url.includes("googleapis"))
    return stream([
      {
        candidates: [
          {
            content: { parts: [{ text: "Alternative G" }] },
            finishReason: "STOP",
          },
        ],
      },
    ]);
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(opts.headers.Authorization, "Bearer test-router");
  assert.equal(body.model, "qwen/qwen3-235b-a22b-2507");
  assert.deepEqual(body.provider,{data_collection:"deny",zdr:true});
  if (offline) return new Response("", { status: 503 });
  const event = {model:body.model,choices:[{finish_reason:"stop",delta:{content:"Alternative Q"}}]};
  return new Response("data: " + JSON.stringify(event) + "\n\ndata: [DONE]\n\n");
};
const first = await run();
assert.equal(first.errors.length, 2);
assert.equal(first.review.answers.gemini.answer, "Alternative G");
assert.deepEqual(first.review.scores, {});
offline = badScore = false;
const second = await run();
assert.equal(second.review.answers.qwen.answer, "Alternative Q");
assert.equal(second.review.scores.claude.total, 93);
assert.equal(second.review.scores.gemini.total, 75);
await run();
assert.equal(calls, 5);
const gateway = await import("../openrouter.mjs");
global.fetch = async (url, opts) => {
  assert.equal(url, "https://openrouter.ai/api/v1/key");
  assert.equal(opts.headers.Authorization, "Bearer test-router");
  return Response.json({data:{label:"private"}});
};
await gateway.checkRouter();
assert.equal(gateway.routerState, "authenticated");
let routedCalls = 0, fail = true;
global.fetch = async (url, opts) => {
  routedCalls++;
  assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");
  assert.equal(opts.headers.Authorization,"Bearer test-router");
  assert.equal(opts.redirect,"error");
  assert.ok(!opts.body.includes("private-account"));
  const {provider,model,messages} = JSON.parse(opts.body);
  assert.deepEqual(provider,{data_collection:"deny",zdr:true});
  let content = "Router Gemini reply";
  if(model === gateway.router.judge) {
    if (fail) return new Response("private failure",{status:402});
    const {answers} = JSON.parse(messages[1].content);
    assert.ok(answers.every(a => Object.keys(a).join() === "id,text"));
    content = JSON.stringify(answers.map(({id})=>({id,direct:40,context:25,focus:15,reason:"Relevant"})));
  } else {
    assert.equal(model,gateway.router.gemini);
    assert.equal(messages[1].content,"My shop");
  }
  return Response.json({model,choices:[{finish_reason:"stop",message:{content}}]});
};
const reviewViaRouter = () => compare(lookup(),r=>log.save(1,r),lookup,true);
const failed = await reviewViaRouter();
assert.equal(failed.errors.length,1);
assert.equal(failed.review.judge,second.review.judge);
assert.equal(failed.review.scores.claude.total,93);
fail = false;
assert.equal((await reviewViaRouter()).review.scores.claude.total,80);
await reviewViaRouter();
assert.equal(routedCalls,2);
const fresh = structuredClone(second.review);
delete fresh.answers.gemini;
log.save(1,fresh);
const result = await reviewViaRouter();
assert.equal(result.review.answers.gemini.answer,"Router Gemini reply");
assert.equal(result.review.answers.qwen.answer,"Alternative Q");
assert.match(result.review.judge,/OpenRouter/);
assert.equal(routedCalls,4);
// A legacy comparison of a delivered 235B reply must not keep a local
// alternative or its score in the active Qwen column.
const legacy = structuredClone(second.review);
legacy.answers.original = {model:gateway.qwenModel,answer:"Delivered Q",original:true};
legacy.answers.claude.original = false;
legacy.answers.qwen = {model:"retired-local",answer:"Obsolete answer"};
legacy.scores.original = {...legacy.scores.qwen,total:91};
log.save(1,legacy);
const migrated = log.page({}).rows[0].review;
assert.equal(migrated.answers.qwen.answer,"Delivered Q");
assert.equal(migrated.scores.qwen.total,91);
assert.equal(migrated.answers.original,undefined);
const reused = await run();
assert.deepEqual(reused.review,migrated);
assert.equal(routedCalls,4);
const row = log.page({}).rows[0];
assert.equal(log.page({ search: row.user }).total, 1);
assert.ok(!JSON.stringify(row).includes("My shop"));
db.exec("UPDATE accounts SET chat='[]'");
assert.ok(!lookup());
assert.throws(() => log.save(1, second.review));
db.close();
console.log(
  "Comparison context, partial failure, blind scoring, cache and deletion passed",
);
