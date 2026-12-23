import assert from "node:assert/strict";
import {dailyVibes} from "../daily-vibe.mjs";
import {dayInfo} from "../astro.mjs";

const profile = {date:"1990-05-03",time:"09:00",lat:51.5,lon:0};
const recent = [];
for(let i=0;i<35;i++){
  const date = new Date(2026,11,20+i,1);
  const info = dayInfo(profile,date);
  const vibes = dailyVibes(info,date);
  assert.equal(vibes.length,6);
  date.setHours(22);
  assert.deepEqual(dailyVibes(dayInfo(profile,date),date),vibes);
  const lines = vibes.map(v=>v.suggestion);
  assert.equal(new Set(lines).size,6);
  assert.ok(lines.every(line=>line.length<=76 && !recent.flat().includes(line)));
  recent.push(lines);
  if (recent.length>6) recent.shift();
}
const date = new Date(2027,0,5);
const read = weight => dailyVibes({hits:[{body:"Venus",target:"Jupiter",weight}]},date);
assert.notDeepEqual(read(1)[2],read(-1)[2]);
assert.deepEqual(read(1)[4],read(-1)[4]);
console.log("Daily Vibe Check rotation, topic relevance and same-day stability passed");
