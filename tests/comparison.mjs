import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createQaLog } from "../qa-log.mjs";
Object.assign(process.env, {
  QWEN_BASE_URL: "https://qwen.invalid/v1",
  QWEN_API_KEY: "test-q",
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
  assert.equal(url, "https://qwen.invalid/v1/chat/completions");
  assert.equal(opts.headers.Authorization, "Bearer test-q");
  if (offline) return new Response("", { status: 503 });
  return Response.json({
    model: "Qwen3-4B-Instruct-2507",
    choices: [{ finish_reason: "stop", message: { content: "Alternative Q" } }],
  });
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
