import assert from "node:assert/strict";
import {cosmicMatch,matchModes} from "../cosmic-match.mjs";
import {signs} from "../astro.mjs";
const date = new Date(2027,0,1);
const targets = {Sun:0,Venus:91,Mercury:132,Mars:251};
for(const mode of matchModes){
  const feature = cosmicMatch(targets,"Pisces",mode,null,date);
  assert.ok(signs[feature.pick]);
  assert.equal(feature.pick,feature.other);
  assert.deepEqual(feature,cosmicMatch(targets,"Pisces",mode,null,new Date(2027,0,1,23)));
  assert.ok(new Set(signs.map(moon=>cosmicMatch(targets,moon,mode,null,date).pick)).size>1);
  for(let sign=0;sign<12;sign++){
    const result = cosmicMatch(targets,"Pisces",mode,sign,date);
    assert.equal(result.other,sign);
    assert.ok(result.strength && result.friction && result.idea);
    assert.doesNotMatch(JSON.stringify(result),/undefined|NaN|%/);
  }
}
assert.doesNotMatch(cosmicMatch({Sun:0},"Aries","Love",0,date).strength,/Venus/);
assert.equal(cosmicMatch({Venus:120},"Aries","Love",0,date).basis,"Leo Venus");
assert.equal(cosmicMatch({},"Aries","Work",0,date),null);
console.log("Cosmic Match modes, all signs, lunar picks and uncertain placements passed");
