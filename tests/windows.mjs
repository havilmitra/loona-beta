import assert from "node:assert/strict";
import {windows} from "../astro.mjs";
import {scheduleWindows} from "../activity-windows.mjs";

const quiet = () => Array.from({length:60},()=>[]);
const caution = samples => scheduleWindows(samples).find(w=>w.name==="Caution");
const square = {body:"Moon",target:"Mercury",label:"square",orb:1,weight:-0.75,natal:true};
const samples = quiet();
assert.equal(caution(samples),undefined);
samples[8]=samples[9]=[square];
assert.equal(caution(samples),undefined);
samples[10]=[{...square,target:"Mars"}];
assert.equal(caution(samples),undefined);
samples[10]=[{...square,orb:1.01}];
assert.equal(caution(samples),undefined);
samples[10]=[square,{...square,label:"trine",target:"Venus",weight:1}];
assert.equal(caution(samples),undefined);
samples[10]=[square];
assert.match(caution(samples).advice,/messages/);
const profile={date:"1990-05-03",time:"09:00",lat:51.5,lon:0};
const totals = new Set();
for(let day=1;day<=31;day++){
  const date=new Date(2027,2,day,8);
  const rows=windows(profile,date);
  totals.add(rows.length);
  assert.deepEqual(rows,windows(profile,new Date(2027,2,day,22)));
  assert.equal(new Set(rows.map(w=>w.name)).size,rows.length);
  for (const name of ["Focus","Communication","Connection","Recharge"])
    assert.ok(rows.some(w=>w.name===name));
  let last=480;
  for (const row of rows){
    assert.ok(row.start>=last && row.end<=1380 && row.start<row.end);
    assert.equal(row.start%15+row.end%15,0);
    assert.ok(row.advice && row.time.includes(" – "));
    if(row.name==="Recharge") assert.ok(row.start>=19*60);
    last=row.end;
  }
}
assert.deepEqual(totals,new Set([4,5]));
assert.notDeepEqual(windows(profile,new Date(2027,2,7)),windows({...profile,date:"2000-02-01"},new Date(2027,2,7)));
assert.ok(windows({...profile,time:""},new Date()).length>=4);
assert.ok(windows(null,new Date()).length>=4);
console.log("Activity windows, non-overlap, chart personalization and caution thresholds passed");
