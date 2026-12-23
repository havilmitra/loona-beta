import {
  SunPosition,
  EclipticGeoMoon,
  SiderealTime,
  Body,
  GeoVector,
  Ecliptic,
  MakeTime,
  e_tilt,
  MoonPhase,
} from "astronomy-engine";
import tz from "tz-lookup";
import { DateTime } from "luxon";

export const signs =
  "Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces".split(
    " ",
  );
export const elements = ["Fire", "Earth", "Air", "Water"];
export const planets =
  "Mars Venus Mercury Moon Sun Mercury Venus Pluto Jupiter Saturn Uranus Neptune".split(
    " ",
  );
const bodies =
  "Sun Moon Mercury Venus Mars Jupiter Saturn Uranus Neptune Pluto".split(" ");
const norm = (x) => ((x % 360) + 360) % 360;
const index = (x) => Math.floor(norm(x) / 30);
const distance = (x, y) => Math.abs(norm(x - y + 180) - 180);
const rad = Math.PI / 180;
export const position = (name, d) =>
  name === "Sun"
    ? SunPosition(d).elon
    : name === "Moon"
      ? EclipticGeoMoon(d).lon
      : Ecliptic(GeoVector(Body[name], d, true)).elon;
export function formatPoint(x) {
  const arc = Math.floor(norm(x) * 60) / 60;
  return (
    signs[index(arc)] +
    " " +
    Math.floor(arc % 30) +
    "°" +
    String(Math.round(arc * 60) % 60).padStart(2, "0") +
    "′"
  );
}
function rising(d, p) {
  const a = (15 * SiderealTime(d) + p.lon) * rad,
    e = e_tilt(MakeTime(d)).tobl * rad;
  const lambda = Math.atan2(
    Math.cos(a),
    -Math.sin(a) * Math.cos(e) - Math.tan(p.lat * rad) * Math.sin(e),
  );
  const east =
    Math.sin(lambda) * Math.cos(e) * Math.cos(a) -
    Math.cos(lambda) * Math.sin(a);
  return norm(lambda / rad + (east < 0 ? 180 : 0));
}
const natal = new WeakMap();
export function chart(p) {
  if (!p)
    return {
      s: 0,
      sun: "General",
      moon: "Unknown",
      rising: "Unknown",
      points: {},
      targets: {},
      notes: [],
      planet: "",
      element: "",
      zone: "",
    };
  if (natal.has(p)) return natal.get(p);
  const zone = tz(p.lat, p.lon);
  const local = DateTime.fromISO(p.date + "T" + (p.time || "12:00"), { zone });
  const repeats = local.getPossibleOffsets().length > 1;
  const skipped =
    local.toISODate() !== p.date ||
    (!!p.time && local.toFormat("HH:mm") !== p.time);
  const precise = p.time && !repeats && !skipped;
  const d = local.toJSDate(),
    notes = [];
  const points = Object.fromEntries(
    bodies.map((name) => [name, position(name, d)]),
  );
  const targets = { ...points };
  if (precise) points.Rising = targets.Rising = rising(d, p);
  else {
    notes.push(
      !p.time
        ? "Birth time unknown. Positions use local noon. Rising and exact Moon contacts are omitted."
        : repeats
          ? "This local time occurred twice. Rising and exact Moon contacts are omitted."
          : "The local clock skipped this time. Check your birth time. Rising and exact Moon contacts are omitted.",
    );
    delete targets.Moon;
    const start = local.startOf("day").toJSDate(),
      end = local.endOf("day").toJSDate();
    for (const name of bodies) {
      const a = signs[index(position(name, start))],
        b = signs[index(position(name, end))];
      if (a !== b) {
        notes.push(name + " changed from " + a + " to " + b + " that day.");
        delete targets[name];
      }
    }
  }
  const s = index(points.Sun),
    counts = [0, 0, 0, 0];
  for (const [name, x] of Object.entries(targets))
    counts[index(x) % 4] +=
      name === "Sun" || name === "Moon" || name === "Rising" ? 2 : 1;
  const result = {
    s,
    points,
    targets,
    notes,
    zone,
    element: elements
      .filter((_, i) => counts[i] === Math.max(...counts))
      .join(" & "),
    planet: planets[s],
    sun: signs[s],
    moon: signs[index(points.Moon)],
    rising: precise ? signs[index(points.Rising)] : "Unknown",
  };
  natal.set(p, result);
  return result;
}
const angles = [0, 60, 90, 120, 180],
  labels = ["conjunct", "sextile", "square", "trine", "opposite"];
export function aspect(x, y) {
  const gap = distance(x, y);
  let i = 0;
  for (let j = 1; j < angles.length; j++)
    if (Math.abs(gap - angles[j]) < Math.abs(gap - angles[i])) i = j;
  const orb = Math.abs(gap - angles[i]);
  return {
    orb,
    label: labels[i],
    weight: [0.65, 0.8, -0.9, 1, -0.75][i] * Math.max(0, 1 - orb / 6),
  };
}
const topics = {
  Sun: [
    "Quiet confidence",
    "priorities",
    "taking on too much",
    "Choose one thing you want to be known for today.",
    "Name one goal",
    "Extra commitments",
    "Write down what a good result would look like before starting.",
  ],
  Moon: [
    "Finding balance",
    "emotional needs",
    "quick reactions",
    "Give your feelings a moment before you answer.",
    "Take a breather",
    "Snap replies",
    "Step outside for a few minutes and notice what changes.",
  ],
  Mercury: [
    "Finding clarity",
    "communication",
    "mixed messages",
    "Ask one more question before filling in the blanks.",
    "Clarify a plan",
    "Reading into texts",
    "Confirm the detail most likely to get lost in a busy conversation.",
  ],
  Venus: [
    "Making connections",
    "relationships",
    "people pleasing",
    "Tell someone exactly what you appreciate about them.",
    "Send a kind text",
    "Forced plans",
    "Offer a specific invitation and leave room for a different preference.",
  ],
  Mars: [
    "Fresh momentum",
    "action",
    "rushing",
    "Put ten minutes into the task you keep avoiding.",
    "Start one task",
    "Multitasking",
    "Set a timer and work on a single small step without interruptions.",
  ],
  Jupiter: [
    "Room to grow",
    "learning",
    "overpromising",
    "Follow your curiosity with one small experiment.",
    "Try a new route",
    "Big promises",
    "Ask someone experienced what they wish they had known when starting out.",
  ],
  Saturn: [
    "Steady progress",
    "boundaries",
    "rigid plans",
    "Protect a little time for what matters most.",
    "Block focus time",
    "Overbooking",
    "Check your calendar and leave a realistic gap between commitments.",
  ],
};
const skyCache = new Map();
const phases = [
  "New Moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full Moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
];
export function moonPhaseName(d) {
  const angle = MoonPhase(d),
    quarter = Math.round(angle / 90);
  return phases[
    Math.abs(angle - quarter * 90) <= 6
      ? (quarter * 2) % 8
      : Math.floor(angle / 90) * 2 + 1
  ];
}
function sky(d) {
  const key = +d;
  if (skyCache.has(key)) return skyCache.get(key);
  const points = Object.fromEntries(
    bodies.slice(0, 7).map((body) => [body, position(body, d)]),
  );
  const phase = moonPhaseName(d);
  const retro =
    norm(
      position("Mercury", new Date(key + 3600000)) -
        position("Mercury", new Date(key - 3600000)),
    ) > 180;
  const result = { points, phase, retro };
  if (skyCache.size > 540) skyCache.delete(skyCache.keys().next().value);
  skyCache.set(key, result);
  return result;
}
const areas = [
  ["Mercury", "Jupiter", "Saturn"],
  ["Sun", "Moon", "Mars"],
  ["Moon", "Venus", "Mars"],
  ["Moon", "Mercury", "Saturn"],
];
const action = [
  [
    "Set a spending limit for a personal project.",
    "Notice which purchases you reach for after a hard day.",
    "Compare two quotes before committing.",
    "Plan a treat that fits your budget.",
    "Finish a task you can add to your portfolio.",
    "Compare the cost of a new opportunity with what you’d actually get from it.",
    "Review one recurring expense and its renewal date.",
  ],
  [
    "Reserve a morning for a routine you enjoy.",
    "Check your energy before making evening plans.",
    "Put short breaks between calls.",
    "Invite a friend on a relaxed walk.",
    "Try an activity that gets you moving at your own pace.",
    "Explore a new walking route.",
    "Choose a bedtime you can keep on busy days.",
  ],
  [
    "Tell someone what makes you feel appreciated.",
    "Ask what kind of support would help this week.",
    "Bring up a question you have been holding back.",
    "Plan a date around something you both enjoy.",
    "Take the lead on an invitation and offer two options.",
    "Try a shared activity that is new to both of you.",
    "Find a regular time for an unhurried conversation.",
  ],
  [
    "Write down what you would choose without outside pressure.",
    "Notice when you feel most at ease.",
    "Reread a recent journal entry and question one assumption.",
    "List the moments that made you feel valued.",
    "Think about when you last rushed a decision.",
    "Name something you would love to learn.",
    "Write down one obligation you can renegotiate.",
  ],
];
function contacts(birth, skyPoints) {
  const list = [];
  const targets = birth ? birth.targets : skyPoints;
  for (const [body, lon] of Object.entries(skyPoints)) {
    for (const [target, x] of Object.entries(targets)) {
      if (!birth && bodies.indexOf(target) <= bodies.indexOf(body)) continue;
      const hit = aspect(lon, x);
      if (hit.orb < 6)
        list.push({
          ...hit,
          body,
          target,
          description:
            body +
            " " +
            hit.label +
            (birth ? " your natal " : " ") +
            target +
            " · " +
            hit.orb.toFixed(1) +
            "°",
        });
    }
  }
  return list.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
}
const clamp = (x) => Math.round(Math.min(100, Math.max(0, x)));
const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
function contributors(hits, area) {
  return hits
    .filter((h) => area.includes(h.body) || area.includes(h.target))
    .slice(0, 5);
}
function score(hits, area) {
  const relevant = contributors(hits, area);
  return clamp(
    68 + 25 * Math.tanh(relevant.reduce((sum, h) => sum + h.weight, 0) / 2),
  );
}
function snapshot(p, d) {
  const skyNow = sky(d),
    hits = contacts(p ? chart(p) : null, skyNow.points);
  const values = areas.map((a) => score(hits, a));
  return { ...skyNow, hits, values, total: average(values.slice(0, 3)) };
}
const cues = {
  Sun: "what you want to prioritize",
  Moon: "what would feel supportive",
  Rising: "how you introduce yourself",
  Mercury: "how you explain your idea",
  Venus: "what you value in a connection",
  Mars: "where you spend your energy",
  Jupiter: "what you want to learn",
  Saturn: "which limit you want to keep",
  Uranus: "what you could try differently",
  Neptune: "which assumptions need checking",
  Pluto: "what you are ready to let go of",
};
// A complete offline reading for each natal point, paired with the
// contact's direction. Keep the two sentences on the same subject.
const dailyNotes = {
  Sun: ["Which goal still feels like yours? Give it the first open slot on your calendar.", "Someone else’s deadline can crowd out your own plans. Decide what can wait before taking on more."],
  Moon: ["Small comforts count today. Make space for a familiar ritual, even if it’s just breakfast without your phone.", "If a message lands badly, give it a second read later. A little distance can change how it sounds."],
  Mercury: ["A half-formed idea might be easier to explain out loud. Try a voice note before writing the whole thing out.", "A vague reply can mean several things. Ask about the one detail you actually need."],
  Venus: ["A specific compliment can go a long way. Tell someone which small thing they did stuck with you.", "If you’re saying yes just to keep things easy, try suggesting a plan you’d enjoy too."],
  Mars: ["Starting could be easier than deciding where to start. Give the smallest part of a project ten minutes.", "If everything feels urgent, check which deadline is real before rearranging your day."],
  Jupiter: ["Follow the question you keep coming back to. A conversation with someone who’s tried it could be more useful than another hour of searching.", "A new opportunity can sound great before you see the time it takes. Ask what a typical week would look like."],
  Saturn: ["One clear limit could free up your evening. Pick a realistic stopping point before you start.", "A packed schedule leaves little room for surprises. Which commitment could move by a day?"],
  Uranus: ["Try a different approach to a familiar task. Keep the parts that actually save you time.", "If you’re tempted to change the whole plan, test one change first."],
  Neptune: ["Give a creative idea a little room. A rough sketch or a short note is enough to come back to later.", "It’s easy to hear what you hope someone meant. Check what you both actually agreed to."],
  Pluto: ["A habit that used to help might have run its course. Try skipping one unnecessary step today.", "If a conversation turns into a tug of war, come back to the decision you’re trying to make."],
  Rising: ["A simple introduction can open a conversation. Mention what you’re working on and leave room for a question.", "If first impressions feel like pressure, start with one detail you’re comfortable sharing."],
};
export function dayInfo(p, date, exactInstant = false) {
  const d = new Date(date);
  if (!exactInstant) d.setHours(12, 0, 0, 0);
  const snap = snapshot(p, d),
    { hits, points, phase, retro } = snap;
  const lead = hits.find((h) => h.body === "Moon" && h.orb < 2.5) || hits[0];
  const body = lead?.body || "Moon";
  const [theme, focus, warning, quote, yes, no, brief] = topics[body];
  const cautious = lead?.weight < 0;
  const lunar = [
    ["Trust your instincts", "initiative", "rushing in"],
    ["A steadier pace", "comfort", "stubbornness"],
    ["Open conversation", "curiosity", "mixed signals"],
    ["Room for care", "home", "taking things personally"],
    ["Creative spark", "self-expression", "seeking approval"],
    ["Small steps", "routines", "overthinking"],
    ["Finding balance", "compromise", "people pleasing"],
    ["Honest feelings", "trust", "jumping to conclusions"],
    ["Wider horizons", "exploration", "overcommitting"],
    ["Grounded ambition", "long-term plans", "working late"],
    ["Fresh perspective", "friendships", "detachment"],
    ["Quiet intuition", "imagination", "blurred boundaries"],
  ][index(points.Moon)];
  const tone = cautious
    ? {
        Sun: "Reset priorities",
        Moon: "Space to pause",
        Mercury: "Clear the air",
        Venus: "Gentle boundaries",
        Mars: "Measured steps",
        Jupiter: "Keep it simple",
        Saturn: "Room to adjust",
      }[body]
    : body === "Moon"
      ? lunar[0]
      : theme;
  const scores = snap.values.slice(0, 3);
  const affirmation = {
    Sun: "I get to choose what matters to me.",
    Moon: "My feelings deserve a little room.",
    Mercury: "I can be both kind and clear.",
    Venus: "I can ask for what I need.",
    Mars: "A small start still counts.",
    Jupiter: "I have room to learn.",
    Saturn: "I can grow at my own pace.",
  }[body];
  function chemistry(other) {
    const gap = (i, j) => Math.min(Math.abs(i - j), 12 - Math.abs(i - j));
    const base = [
      "Familiar ground.",
      "Different rhythms.",
      "Easy conversation.",
      "A lively challenge.",
      "A natural flow.",
      "Curiosity helps.",
      "Opposites attract.",
    ][gap(chart(p).s, other)];
    const lunarGap = gap(index(points.Moon), other);
    return (
      base +
      " " +
      [
        "Make space for feelings.",
        "Let plans unfold slowly.",
        "Trade a story.",
        "Pause before reacting.",
        "Try a shared adventure.",
        "Ask before assuming.",
        "Take turns leading.",
      ][lunarGap]
    );
  }
  const reflection = lead ? "Consider " + cues[lead.target] + ". " : "";
  const finish = {
    square: "Give yourself an extra minute before you respond.",
    opposite: "Ask what the other person needs before settling on a plan.",
    trine: "Notice which part feels easiest to repeat tomorrow.",
    sextile: "A small invitation could help you take the next step.",
    conjunct: "Keep the rest of your schedule simple.",
  };

  return {
    affirmation,
    chemistry,
    tone,
    focus: body === "Moon" ? lunar[1] : focus,
    warning: body === "Moon" ? lunar[2] : warning,
    scores,
    quote,
    phase,
    retro,
    moon: signs[index(points.Moon)],
    lead: lead?.description || phase,
    fallback: dailyNotes[lead?.target]?.[Number(cautious)] || brief,
    leadTarget: lead?.target,
    leadCue: lead ? cues[lead.target] : null,
    hits,
    brief:
      reflection +
      brief +
      " " +
      (finish[lead?.label] || "Take it one step at a time."),
    yes: [
      yes,
      scores[2] >= 68 ? "Check in with a friend" : "Ask for space",
      scores[1] >= 68 ? "Take a walk" : "Rest between tasks",
    ],
    no: [
      no,
      scores[0] >= 68 ? "Impulse buys" : "Budget guesswork",
      retro ? "Unconfirmed dates" : "Late-night scrolling",
    ],
  };
}
// Use the same strongest five contacts as the score. A single contact
// illustrates the overall direction, even when other contacts are mixed.
export function dailyAreas(info) {
  return info.scores.map((value, i) => {
    const relevant = contributors(info.hits, areas[i]);
    const level = value >= 75 ? 2 : value <= 61 ? 0 : 1;
    const hit = relevant.find(h => (h.weight < 0) === (value < 68)) || relevant[0];
    const label = [
      ["Check the fine print", "Take stock", "Plan ahead"],
      ["Pace yourself", "Keep it steady", "Get moving"],
      ["Give it space", "Check in", "Reach out"],
    ][i][level];
    const example = hit ? action[i][bodies.indexOf(hit.body)] :
      ["Review your next bill.", "Leave a little space between plans.", "Check in with someone you miss."][i];
    const context = [
      ["Give yourself a pause before a purchase.", "A quick look at the numbers may be enough.", "A good prompt to revisit a goal you care about."],
      ["A lighter schedule might suit you today.", "Aim for a rhythm you can comfortably repeat.", "If you have the energy, put it toward something you enjoy."],
      ["A little more time to respond could help.", "A small, honest gesture can keep things easy.", "There’s room to make the first move."],
    ][i][level];
    return {label, example, context, contact:hit?.description, count:relevant.length};
  });
}

export function windows(p, d) {
  const slots = [8, 10, 12, 14, 16, 18]
    .map((hour) => {
      const t = new Date(d);
      t.setHours(hour + 1, 0, 0, 0);
      const hits = contacts(p ? chart(p) : null, sky(t).points);
      return {
        hour,
        value:
          hits
            .filter((h) => h.body === "Moon" || (!p && h.target === "Moon"))
            .reduce((n, h) => n + h.weight, 0) +
          score(hits, areas[3]) / 100,
      };
    })
    .sort((a, b) => b.value - a.value);
  const clock = (h) => (h % 12 || 12) + (h < 12 ? " am" : " pm");
  return [slots[0], slots.at(-1)].map(
    ({ hour }) => clock(hour) + " – " + clock(hour + 2),
  );
}

function group(label, days) {
  return {
    label,
    days,
    total: average(days.map((x) => x.total)),
    values: areas.map((_, i) => average(days.map((x) => x.values[i]))),
  };
}
function ordered(groups, metric = (x) => x.total) {
  return [...groups].sort((a, b) => metric(b) - metric(a));
}
function trend(days) {
  const strength = {};
  for (const day of days)
    for (const h of day.hits) {
      const id = h.body + " " + h.label + " " + h.target;
      const item = (strength[id] ??= { ...h, strength: 0 });
      item.strength += Math.abs(h.weight);
      if (h.orb < item.orb) Object.assign(item, h);
    }
  return Object.values(strength).sort((a, b) => b.strength - a.strength)[0];
}
export function outlook(p, d, year, zone = undefined) {
  const yr = d.getFullYear(),
    months = year ? Array.from({ length: 12 }, (_, i) => i) : [d.getMonth()];
  const groups = [],
    ranges = [];
  for (const mo of months) {
    const size = new Date(yr, mo + 1, 0).getDate(),
      name = new Date(yr, mo, 1).toLocaleString("en-US", { month: "long" });
    const days = Array.from({ length: size }, (_, i) =>
      snapshot(
        p,
        zone
          ? DateTime.fromObject(
              { year: yr, month: mo + 1, day: i + 1, hour: 12 },
              { zone },
            ).toJSDate()
          : new Date(yr, mo, i + 1, 12),
      ),
    );
    if (year) groups.push(group(name, days));
    else {
      for (let start = 0; start + 7 <= size; start++)
        groups.push(
          group(
            name + " " + (start + 1) + "–" + (start + 7),
            days.slice(start, start + 7),
          ),
        );
      for (let start = 0; start + 3 <= size; start++)
        ranges.push(
          group(
            name + " " + (start + 1) + "–" + (start + 3),
            days.slice(start, start + 3),
          ),
        );
    }
  }
  const sorted = ordered(groups),
    best = sorted[0],
    slow = [...sorted]
      .reverse()
      .find((x) => !x.days.some((a) => best.days.includes(a)));
  const all = Array.from(new Set(groups.flatMap((g) => g.days)));
  const main = trend(all);
  const theme = topics[main?.body || "Moon"];
  const rows = [
    [year ? "Yearly focus" : "Monthly focus", theme[6]],
    [
      year ? "Be bold" : "Strongest week",
      best.label + " · " + topics[trend(best.days)?.body || "Sun"][3],
    ],
    [
      year ? "Rest & reset" : "Take extra care",
      slow.label +
        " · Watch for " +
        topics[trend(slow.days)?.body || "Moon"][2] +
        ".",
    ],
  ];
  const titles = year
    ? ["Career & money", "Wellness", "Relationships", "Reflection"]
    : ["Money", "Wellness", "Romance", "Reflection"];
  titles.forEach((title, k) => {
    const target = ordered(year ? groups : ranges, (x) => x.values[k])[0];
    const contact = trend(
      target.days.map((day) => ({
        hits: day.hits.filter(
          (h) => areas[k].includes(h.body) || areas[k].includes(h.target),
        ),
      })),
    );
    rows.push([
      title + " · " + target.label,
      action[k][bodies.indexOf(contact?.body || "Sun")] +
        (contact ? " · " + contact.description.split(" · ")[0] : ""),
    ]);
  });
  return {
    title: theme[0],
    detail: main?.description.split(" · ")[0] || "Lunar rhythms",
    rows,
  };
}
export function match(p, q, d, exactInstant = false) {
  const a = chart(p),
    b = chart(q);
  function pair(x, y) {
    const values = [];
    for (const [one, two] of [
      [a, b],
      [b, a],
    ]) {
      if (one.targets[x] != null && two.targets[y] != null)
        values.push(aspect(one.targets[x], two.targets[y]).weight);
    }
    return values.length ? average(values) : 0;
  }
  const values = [
    pair("Venus", "Mars") + pair("Venus", "Sun"),
    pair("Mercury", "Mercury") + pair("Mercury", "Sun"),
    a.targets.Moon != null && b.targets.Moon != null
      ? pair("Moon", "Moon") + pair("Moon", "Venus")
      : pair("Venus", "Venus") + pair("Venus", "Mercury"),
  ];
  const ratings = values.map((v) =>
    clamp(68 + 23 * Math.tanh(v + pair("Sun", "Sun") * 0.4)),
  );
  const score = Math.round(average(ratings));
  const vibe = Math.round(
    average([
      score,
      dayInfo(p, d, exactInstant).scores[2],
      dayInfo(q, d, exactInstant).scores[2],
    ]),
  );
  return {
    ratings,
    score,
    vibe,
    summary:
      vibe >= 75
        ? "Make the first move. Suggest a plan you can both enjoy."
        : vibe >= 65
          ? "A quiet check-in could bring you closer. Ask about one highlight from today."
          : "Give each other time to answer. Leave room for a slower pace.",
    strong: [
      "A shared activity can make affection easier to show.",
      "Talking through options can help you find common ground.",
      "Small acts of care can make you both feel seen.",
    ][ratings.indexOf(Math.max(...ratings))],
    risk: [
      "Expecting the same gestures of affection.",
      "Reading too much into short replies.",
      "Assuming silence means agreement.",
    ][ratings.lastIndexOf(Math.min(...ratings))],
  };
}

export function relationshipWeek(p, q, d) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 12);
    return { date, ...match(p, q, date) };
  });
  const top = ordered(days, (x) => x.vibe)[0];
  return (
    top.date.toLocaleDateString("en-US", { weekday: "long" }) +
    " · " +
    top.summary
  );
}

// Sample each local noon independently so daylight saving changes don't shift dates.
export function monthContext(person, instant, zone) {
  const day = DateTime.fromJSDate(instant, {zone}).set({hour:12,minute:0,second:0,millisecond:0});
  if (!day.isValid) throw Error("Invalid time zone");
  const name = day.setLocale("en-US").monthLong;
  const remaining = day.daysInMonth - day.day;
  const start = day.startOf("month").set({hour:12});
  function interval(first, length) {
    if (!length) return null;
    const samples = Array.from({length}, (_, i) => snapshot(person, first.plus({days:i}).toJSDate()));
    const main = trend(samples);
    if (!main) return null;
    const gentle = main.weight >= 0;
    const themes = {
      Sun: ["making room for your own priorities","balancing your plans with what others expect"],
      Moon: ["feeling at home in a familiar routine","finding time to recharge"],
      Mercury: ["getting your point across","clearing up mixed messages"],
      Venus: ["making time for people you enjoy","being honest about what you want from others"],
      Mars: ["starting something you’ve put off","choosing where to spend your energy"],
      Jupiter: ["exploring a new interest","deciding which opportunities are worth your time"],
      Saturn: ["building a routine you can keep","making commitments that fit your schedule"],
    };
    return {
      from:first.toISODate(), through:first.plus({days:length-1}).toISODate(),
      contact:main.description, theme:themes[main.body][gentle ? 0 : 1],
      natalFocus:person ? cues[main.target] : undefined,
    };
  }
  return {
    name, date:day.toISODate(), stage:day.day<=7 ? "early" : remaining<7 ? "late" : "mid",
    past:interval(start,day.day-1),
    ahead:interval(day.plus({days:1}), remaining || 3),
    pastLabel:day.day===1 ? "New month" : day.day===2 ? "Yesterday" : name + " so far",
    nextLabel:!remaining ? "Early " + day.plus({days:1}).setLocale("en-US").monthLong :
      remaining===1 ? "Tomorrow" : remaining<7 ? "Last days of " + name : "Rest of " + name,
  };
}

export function homeReading(value, month, today) {
  let ai;
  try {
    const parsed = JSON.parse(value.trim().replace(/^```(?:json)?\s*|\s*```$/gi,""));
    if (["past","today","ahead"].every(k => typeof parsed[k] === "string" &&
        parsed[k].trim().length >= 8 && parsed[k].length <= 260) &&
        new Set([parsed.past,parsed.today,parsed.ahead]).size === 3) ai = parsed;
  } catch { /* The calculated reading is available without a model. */ }
  const past = month.past
    ? (month.pastLabel === "Yesterday" ? "Yesterday’s theme was " : "One theme so far has been ") + month.past.theme + "."
    : "A new month is just beginning.";
  const ahead = month.ahead
    ? month.past?.theme === month.ahead.theme
      ? "That theme continues. " + (month.ahead.natalFocus ? "Pay attention to " + month.ahead.natalFocus + "." : "Give yourself time to see how it develops.")
      : "There could be more room for " + month.ahead.theme + "."
    : "There’s no single theme that stands out for the days ahead.";
  return {past:month.past && ai ? ai.past : past, today:ai?.today || today.fallback,
    ahead:ai?.ahead || ahead, ai:!!ai};
}
