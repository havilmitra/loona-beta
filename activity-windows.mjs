// Local clock hours and durations in quarter-hours. These weights are
// interpretive preferences, not probabilities or a measure of performance.
const activities = [
  {name:"Focus", preferred:10.5, from:8, until:18, length:7, bodies:["Saturn","Mercury","Sun","Mars"],
    ideas:["Work through a task that needs patience.","Write or edit without notifications.","Pick your most important task and give it your full attention.","Make a start on the part you’ve been putting off."]},
  {name:"Communication", preferred:14, from:9, until:20, length:6, bodies:["Mercury","Jupiter","Moon"],
    ideas:["Bring up the detail you need clarified.","Pitch an idea and ask for feedback.","Make time for a conversation that needs a little care."]},
  {name:"Connection", preferred:18.5, from:11, until:22, length:8, bodies:["Venus","Moon","Jupiter"],
    ideas:["Invite someone to do something you both enjoy.","Check in with someone you’ve missed.","Try something new with a friend or date."]},
  {name:"Recharge", preferred:21, from:19, until:23, length:6, bodies:["Moon","Venus","Saturn"],
    ideas:["Set aside a quiet stretch to unwind.","Put on a favorite playlist and switch off alerts.","Wrap up loose ends and give work a stopping point."]},
  {name:"Caution", from:8, until:22, length:4},
];
const clock = minutes => {
  const h = Math.floor(minutes / 60);
  return (h % 12 || 12) + ":" + String(minutes % 60).padStart(2,"0") + (h < 12 ? " AM" : " PM");
};

function evaluate(activity, interval) {
  if (activity.name === "Caution") {
    // Require the SAME close hard lunar aspect for at least 45 minutes
    // of a one-hour block, with tension outweighing supportive lunar contacts.
    const pressure = new Map();
    for (const hits of interval) {
      const lunar = hits.filter(h => h.body === "Moon" || (h.target === "Moon" && !h.natal));
      if (lunar.reduce((sum,h)=>sum+h.weight,0) >= 0) continue;
      for (const hit of lunar) {
        if (hit.orb > 1 || !["square","opposite"].includes(hit.label)) continue;
        const key = [hit.body,hit.label,hit.target].join("/");
        const item = pressure.get(key) || {count:0,score:0,hit};
        item.count++;
        item.score -= hit.weight;
        pressure.set(key,item);
      }
    }
    const strongest = [...pressure.values()].filter(p=>p.count>=3).sort((a,b)=>b.score-a.score)[0];
    if (!strongest) return null;
    const {body,target} = strongest.hit;
    const other = body === "Moon" ? target : body;
    const advice = other === "Mercury" ? "Reread important messages before you send them."
      : other === "Venus" ? "Check what someone meant before taking it personally."
      : other === "Saturn" ? "Leave some space between commitments."
      : "Give yourself time before making a quick decision.";
    return {score:strongest.score,advice};
  }
  let score = 0, best = -Infinity, index = 0;
  for (const hits of interval) {
    for (const hit of hits) {
      const i = activity.bodies.findIndex(b => b === hit.body || b === hit.target);
      const lunar = hit.body === "Moon" || (!hit.natal && hit.target === "Moon");
      if (i < 0 && !lunar) continue;
      const contribution = hit.weight * (i < 0 ? 0.15 : (1 - 0.15*i) * (lunar ? 1.5 : 1));
      score += contribution;
      if (i >= 0 && contribution > best) {
        best = contribution;
        index = i;
      }
    }
  }
  return {score:score/interval.length, advice:activity.ideas[index]};
}

export function scheduleWindows(samples) {
  const candidates = samples.map(()=>[]);
  let required = 0;
  activities.forEach((activity,i)=>{
    for (let start = (activity.from-8)*4; start+activity.length <= (activity.until-8)*4; start++) {
      const end = start + activity.length;
      const result = evaluate(activity,samples.slice(start,end));
      if (!result) continue;
      // Favor practical times when the chart varies little across the day.
      const midpoint = 8 + (start + end) / 8;
      if (activity.preferred) result.score -= 0.06 * (midpoint - activity.preferred) ** 2;
      const bit = 1 << i;
      required |= bit;
      candidates[start].push({...result,name:activity.name,bit,end});
    }
  });
  // Optimize the whole schedule so no two recommendations overlap.
  const cache = new Map();
  function choose(at, left) {
    if (!left) return {score:0,rows:[]};
    if (at >= samples.length) return null;
    const key = at * 32 + left;
    if (cache.has(key)) return cache.get(key);
    let best = choose(at+1,left);
    for (const slot of candidates[at]) {
      if (!(left & slot.bit)) continue;
      const rest = choose(slot.end,left ^ slot.bit);
      if (!rest || (best && best.score > rest.score + slot.score)) continue;
      const start = 480 + at*15, end = 480 + slot.end*15;
      best = {score:rest.score+slot.score,rows:[
        {name:slot.name, start, end, time:clock(start)+" – "+clock(end), advice:slot.advice},
        ...rest.rows,
      ]};
    }
    cache.set(key,best);
    return best;
  }
  return choose(0,required).rows;
}
