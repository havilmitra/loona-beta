import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createPlans } from "../premium.mjs";
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE accounts(id TEXT PRIMARY KEY);INSERT INTO accounts VALUES('a'),('b')",
);
let now = Date.parse("2027-01-31T23:59:00Z");
const plans = createPlans(db, true, () => now);
const change = (a = "status", receipt = randomUUID()) =>
  plans.change("a", a, receipt);
assert.throws(() => change("topup"));
const ticket = plans.reserve("a");
assert.equal(plans.reserve("a").status, 409);
ticket.finish(false);
assert.equal(change().total, 5);
plans.reserve("a").finish(true);
assert.equal(change().total, 4);
now += 60000;
assert.equal(change().total, 5);
for (let n = 0; n < 5; n++) plans.reserve("a").finish(true);
assert.equal(plans.reserve("a").status, 402);
assert.equal(change("upgrade").total, 10);
assert.equal(plans.change("b").total, 5);
const receipt = randomUUID();
assert.equal(change("topup", receipt).total, 20);
assert.equal(change("topup", receipt).total, 20);
for (let n = 0; n < 11; n++) plans.reserve("a").finish(true);
assert.equal(change().extra, 9);
now += 14 * 86400000;
assert.equal(change().total, 29);
assert.equal(change("cancel").canceled, true);
assert.equal(change("resume").total, 29);
now += 70 * 86400000;
assert.equal(change().total, 129);
now = change("cancel").end;
assert.equal(change().total, 14);
assert.equal(change().pro, false);
assert.throws(() => change("topup"));
const prod = createPlans(db, false, () => now);
assert.equal(prod.change("a").total, 5);
assert.throws(() => prod.change("a", "upgrade", randomUUID()));
console.log(
  "Weekly reset, exhausted upgrade, rollover, Pro-only top-ups, expiration, isolation passed",
);
