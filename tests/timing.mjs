import assert from "node:assert/strict";
import { chart, aspect, position } from "../astro.mjs";
import {
  timing,
  timingPrompt,
  checkedTiming,
  timingReading,
} from "../timing.mjs";
import { expandReading } from "../reading.mjs";
const p = { date: "1990-05-03", time: "09:00", lat: 51.5, lon: 0 };
const today = new Date("2026-12-31T12:00:00Z");
const ask = "how will my business do next year";
const natal = chart(p);
const plan = timing(natal, ask, "", today);
assert.equal(plan.year, 2027);
assert.equal(plan.topic, "business");
assert.ok(plan.hits.some((h) => h.tone === "opening"));
assert.ok(plan.hits.some((h) => h.tone === "pressure"));
const detail = expandReading(
  p,
  [{ role: "user", content: ask, askedOn: "Thu Dec 31 2026" }],
  "",
  new Date("2027-01-01"),
);
assert.match(detail, /Your business in 2027/);
assert.match(detail, /repeat orders/);
for (const h of plan.hits) {
  const d = new Date(h.t);
  assert.equal(d.getUTCFullYear(), 2027);
  const check = aspect(position(h.moving, d), natal.targets[h.target]);
  assert.ok(check.orb <= 2);
  assert.equal(h.label, check.label);
  assert.ok(detail.includes(h.month) && timingPrompt(plan).includes(h.month));
}
assert.deepEqual(timing(natal, "Which month?", ask, today), plan);
const followMonth = timing(natal, "What about next month?", ask, today);
assert.equal(followMonth.calendarMonth, "January");
assert.equal(followMonth.topic, "business");
const holiday = "Will i go on a holiday next month";
const trip = timing(natal, holiday, "", today);
assert.equal(trip.topic, "travel");
assert.equal(trip.year, 2027);
assert.match(timingPrompt(trip), /Calendar month January 2027/);
assert.ok(trip.hits.length);
for (const h of trip.hits) {
  assert.equal(new Date(h.t).toISOString().slice(0,7),"2027-01");
  assert.ok(aspect(position(h.moving, new Date(h.t)), natal.targets[h.target]).orb <= 2);
}
const tripMore = expandReading(p,[{role:"user", content:holiday, askedOn:"Thu Dec 31 2026"}],"",new Date("2027-01-02"));
assert.match(tripMore, /Travel in January 2027/);
assert.doesNotMatch(tripMore, /Your birth chart|February|What to look for/);
const risky = "You’ll likely take a short trip, not a long one.";
assert.doesNotMatch(checkedTiming(risky,trip), /likely|short trip/);
assert.match(checkedTiming(risky,{...trip,hits:[]}), /don’t point/);
assert.equal(timing(natal,"vacation this month","",today).calendarMonth,"December");
assert.equal(timing(natal,holiday,"",new Date("2028-01-15")).calendarMonth,"February");
assert.deepEqual(timing(natal,"why?",holiday,today),trip);
const unknown = timing(
  chart({ ...p, time: "" }),
  "will i marry next year",
  "",
  today,
);
assert.ok(
  unknown.estimated &&
    unknown.hits.every((h) => !["Rising", "Moon"].includes(h.target)),
);
assert.ok(
  timing(natal, "my career this year", "", today).hits.every(
    (h) => h.t >= +today,
  ),
);
console.log(
  "Annual timing, follow-ups, year rollover and unknown birth time passed",
);
assert.doesNotMatch(
  checkedTiming("Saturn square Jupiter (Jan–Sep)", plan),
  /Jan–Sep/,
);
const valid = "Focus on " + plan.hits[0].month + " and " + plan.hits[1].month;
assert.equal(checkedTiming(valid, plan), valid);

const history = [
  { role: "user", content: "How is my relationship next year?" },
  { role: "assistant", content: "A relationship answer" },
  { role: "user", content: "when will i get rick" },
];
const wealth = expandReading(
  p,
  history,
  'I read "rick" as "rich." Jupiter and Saturn suggest gradual progress.',
  today,
);
assert.match(wealth, /Wealth and timing/);
assert.doesNotMatch(wealth, /Relationships|mutual compatibility|2027/);
assert.equal(
  timing(natal, "when will i get rick next year", "", today).topic,
  "money",
);
assert.equal(timing(natal, "when will i get rich", ask, today), null);
assert.equal(timing(natal, "what about money?", ask, today), null);
assert.match(
  expandReading(
    p,
    [
      { role: "user", content: "my relationship" },
      { role: "user", content: "when?" },
    ],
    "",
    today,
  ),
  /Relationships/,
);
assert.match(
  timingReading({
    ...plan,
    hits: [{ ...plan.hits[0], target: "Jupiter", tone: "pressure" }],
  }),
  /Limits on expansion/,
);

const {monthContext,homeReading,dayInfo} = await import("../astro.mjs");
const zone = "America/New_York";
const middle = monthContext(p,new Date("2028-02-15T17:00Z"),zone);
assert.equal(middle.past.from,"2028-02-01");
assert.equal(middle.past.through,"2028-02-14");
assert.equal(middle.ahead.from,"2028-02-16");
assert.equal(middle.ahead.through,"2028-02-29");
const first = monthContext(p,new Date("2027-01-01T17:00Z"),zone);
assert.equal(first.past,null);
assert.equal(first.stage,"early");
const last = monthContext(p,new Date("2027-01-01T02:00Z"),zone);
assert.equal(last.date,"2026-12-31");
assert.equal(last.stage,"late");
assert.equal(last.ahead.through,"2027-01-03");
assert.equal(last.nextLabel,"Early January");
const offline = homeReading("invalid",middle,dayInfo(p,today));
assert.ok(!offline.ai && offline.past && offline.today && offline.ahead);
console.log("Local month boundaries, leap day and offline home readings passed");

const { dailyTips } = await import("../daily-tips.mjs");
const recent = [];
for (let i=0;i<65;i++) {
  const date = new Date(2027,2,i+1,1);
  const info = dayInfo(p,date);
  const picks = dailyTips(info,date);
  date.setHours(23);
  assert.deepEqual(dailyTips(info,date),picks);
  const items = [...picks.yes,...picks.no];
  assert.equal(new Set(items).size,6);
  assert.ok(items.every(item => !recent.flat().includes(item)));
  recent.push(items);
  if(recent.length>7)recent.shift();
}
console.log("Daily tips stable within each date, no repeats in eight consecutive days");
