import { aspect, formatPoint, position, signs } from "./astro.mjs";
import {
  chartFocus,
  financeTopic,
  readingQuestion,
  continuesReading,
} from "./conversation.mjs";

const day = 86400000;
const cache = new Map();
const themes = [
  [
    /\b(holidays?|vacations?|trips?|travel(?:ling|ing|s)?|getaways?|abroad|journeys?|flights?)\b/i,
    "travel",
    ["Jupiter", "Mercury", "Moon", "Uranus"],
  ],
  [
    /\b(business|clients?|startup|company|sales|revenue|customers?|launch|entrepreneur\w*|venture|profit\w*)\b/i,
    "business",
    ["Saturn", "Jupiter", "Mercury", "Venus", "Sun"],
  ],
  [
    /\b(career|work|job|promotion|interview|profession|employment)\b/i,
    "career",
    ["Saturn", "Sun", "Mercury", "Jupiter"],
  ],
  [
    /\b(marri\w*|marry|partner|love|spouse|husband|wife|relationship\w*|dating|wedding|romance|ex)\b/i,
    "relationships",
    ["Venus", "Moon", "Saturn", "Mars"],
  ],
  [financeTopic, "money", ["Venus", "Jupiter", "Saturn"]],
];
function period(text, today) {
  const y = today.getUTCFullYear();
  const year = text.match(/\b(20\d\d)\b/)?.[1];
  if (year && +year >= y && +year <= y + 10) return +year;
  if (/\bnext year\b/i.test(text)) return y + 1;
  if (/\b(this year|rest of the year)\b/i.test(text)) return y;
}
function samples(year) {
  if (!cache.has(year)) {
    const days = [];
    for (
      let t = Date.UTC(year, 0, 1, 12);
      t < Date.UTC(year + 1, 0, 1);
      t += day
    ) {
      const date = new Date(t);
      days.push({
        t,
        Jupiter: position("Jupiter", date),
        Saturn: position("Saturn", date),
        Mars: position("Mars", date),
      });
    }
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    cache.set(year, days);
  }
  return cache.get(year);
}
const month = (t) =>
  new Date(t).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });
export function timing(natal, question, previous = "", today = new Date()) {
  question = readingQuestion(question);
  previous = readingQuestion(previous);
  const follow = continuesReading(question);
  const find = (q) => themes.find(([re]) => re.test(q));
  const sameTopic = !find(question) || find(previous) === find(question);
  const source = follow && sameTopic &&
    !/\b(today|week|month ahead|(?:this|next|last) month|tomorrow|yesterday|20\d\d|year)\b/i.test(question)
      ? previous : question;
  const relative = source.match(/\b(this|next) month\b/i);
  const first = relative && Date.UTC(today.getUTCFullYear(),
    today.getUTCMonth() + Number(relative[1].toLowerCase() === "next"), 1);
  const year = relative ? new Date(first).getUTCFullYear() : period(source, today);
  const calendarMonth = relative ? month(first) : null;
  const end = relative ? Date.UTC(year, new Date(first).getUTCMonth()+1, 1) : Infinity;
  if (!year) return null;
  const theme = find(question) || (follow && sameTopic && find(previous));
  const focus = chartFocus(
    natal.targets,
    question,
    follow ? previous : "",
  )?.body;
  const targets = [
    ...new Set([
      ...(theme?.[2] || [focus, "Sun", "Jupiter", "Saturn", "Venus"]),
    ]),
  ].filter((n) => Number.isFinite(natal.targets[n]));
  const start = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
    12,
  );
  const peaks = [];
  // Keep the closest daily sample in each contiguous two-degree contact.
  for (const moving of ["Jupiter", "Saturn", "Mars"]) {
    for (const target of targets) {
      let peak;
      for (const row of samples(year)) {
        if (row.t >= end) break;
        if (row.t < Math.max(start, first ?? 0)) continue;
        const { orb, label } = aspect(row[moving], natal.targets[target]);
        if (orb > 2) {
          peak = undefined;
          continue;
        }
        if (!peak) {
          peak = { moving, target, label, orb: Infinity };
          peaks.push(peak);
        }
        if (orb < peak.orb) Object.assign(peak, { orb, t: row.t });
      }
    }
  }
  const rank = (h) =>
    targets.indexOf(h.target) * 0.32 + h.orb + (h.moving === "Mars" ? 1.1 : 0);
  peaks.sort((a, b) => rank(a) - rank(b));
  const selected = [];
  for (const test of [
    (h) => /trine|sextile/.test(h.label),
    (h) => /square|opposite/.test(h.label),
    () => true,
  ]) {
    if (selected.length === 2 && theme?.[1] !== "business") break;
    const available = peaks.filter(
      (h) =>
        test(h) &&
        !selected.some(
          (x) =>
            x.target === h.target &&
            x.moving === h.moving &&
            x.label === h.label,
        ),
    );
    const pick =
      available.find((h) =>
        selected.every(
          (x) => x.target !== h.target && month(x.t) !== month(h.t),
        ),
      ) ||
      available.find((h) => selected.every((x) => month(x.t) !== month(h.t))) ||
      available[0];
    if (
      pick &&
      (selected.length < 2 || selected.every((x) => x.target !== pick.target))
    )
      selected.push(pick);
  }
  const hits = selected
    .sort((a, b) => a.t - b.t)
    .map((h) => {
      const lon = natal.targets[h.target];
      const placement = natal.notes.length
        ? signs[Math.floor(lon / 30)]
        : formatPoint(lon);
      const tone = /trine|sextile/.test(h.label)
        ? "opening"
        : /square|opposite/.test(h.label)
          ? "pressure"
          : "focus";
      return { ...h, month: month(h.t), tone, placement };
    });
  return {
    year,
    calendarMonth,
    topic: theme?.[1] || "personal",
    hits,
    estimated: !!natal.notes.length,
  };
}
export function timingPrompt(plan) {
  const rows = plan.hits.map(
    (h) =>
      h.month +
      " " +
      plan.year +
      " — transiting " +
      h.moving +
      " " +
      h.label +
      " natal " +
      h.target +
      " in " +
      h.placement +
      " (" +
      h.tone +
      ")",
  );
  return (
    (plan.calendarMonth ? "Calendar month " + plan.calendarMonth + " " : "Calendar year ") +
    plan.year +
    ". Calculated transit samples for the requested period, from today onward: " +
    (rows.join("; ") || "no close contacts found. Give no specific timing.") +
    ". Use only these months and aspects for timing. They are separate samples. Never join them into a date range or imply an aspect lasts between them. Give the takeaway first, then connect one or two contrasting windows to the question. Name the year. Treat these as symbolic themes, never promises. Avoid exact dates. " +
    (plan.topic === "travel" ? "Focus on travel. Never predict a booking, likelihood, duration, destination, companion or invitation. Explain what the strongest supplied transit could mean for planning a holiday. Use only the requested period. Skip invented examples. " : "") +
    (plan.estimated ? "Birth time uncertain. Timing is approximate. " : "") +
    (plan.topic === "business"
      ? "Address the actual business decision. Translate growth or pressure into concrete tests of customer demand, repeat sales or delivery capacity. Don't assume an industry, staff or revenue. "
      : "")
  );
}

const business = {
  Saturn: [
    "delivery capacity",
    "Try a limited run with a firm delivery date. See what you can repeat without working longer hours.",
    "Before taking on another commitment, check where a delay would leave a customer waiting.",
  ],
  Jupiter: [
    "expansion",
    "Test one new customer group with an offer you already know how to deliver. Watch for repeat orders.",
    "Compare the time taken by a new opportunity with the work it would displace. A busy launch can hide that trade-off.",
  ],
  Mercury: [
    "sales conversations",
    "Try two ways of explaining the same offer. See which one gets a specific follow-up from customers.",
    "Put scope, timing and changes in writing. Look for the point where customers and you expect different things.",
  ],
  Venus: [
    "customer loyalty",
    "Ask returning customers what made them come back. Use their words to explain the offer to new buyers.",
    "Check whether discounts are bringing people back or just moving a sale forward.",
  ],
  Sun: [
    "visibility",
    "Show a concrete example of your strongest work and track which enquiries it attracts.",
    "Look at which promises depend on you personally. Decide what can be simplified before increasing visibility.",
  ],
};
const businessLens = {
  Saturn: [
    "How much more could you deliver at the same quality?",
    "Where would an extra order slow things down?",
  ],
  Jupiter: [
    "Which offer deserves a wider audience?",
    "What would you have to put on hold to grow?",
  ],
  Mercury: [
    "Which part of your pitch gets people talking?",
    "Where could a customer misunderstand the offer?",
  ],
  Venus: [
    "What gives customers a reason to return?",
    "Would buyers still come back at the regular price?",
  ],
  Sun: [
    "What do you want customers to remember you for?",
    "Which parts of the business still depend entirely on you?",
  ],
};
const actions = {
  travel: [
    "If you have a destination in mind, compare the dates you can take off with the routes available.",
    "Before booking, check which dates you can change without losing the fare.",
  ],
  relationships: [
    "Make a specific plan together and see whether interest turns into follow-through.",
    "If your timelines differ, ask what each of you is actually ready to commit to.",
  ],
  career: [
    "Show a recent result to someone who can help you take on a wider role.",
    "Before accepting more work, clarify what would come off your plate.",
  ],
  money: [
    "Compare recent sources of income and see which ones look repeatable.",
    "Check recurring commitments against a quieter month before making new ones.",
  ],
  personal: [
    "Try one small change and see how it fits your usual week.",
    "Give yourself room to revise a commitment if the first version proves too demanding.",
  ],
};
const movers = {
  Jupiter: "growth",
  Saturn: "limits and long-term commitments",
  Mars: "initiative",
};
const travelFocus = {
  Moon: ["rest", "Would you come home rested if you kept the itinerary you have in mind?"],
  Mercury: ["connections", "Leave enough time between connections for a delay."],
  Jupiter: ["exploration", "Pick the experience you most want from the trip before deciding how far to go."],
  Uranus: ["flexibility", "If a change of scenery is the draw, leaving a day unplanned might be part of the appeal."],
};
export function timingReading(plan) {
  const parts = [
    "## " +
      (plan.topic === "travel" ? "Travel in " : plan.topic === "business" ? "Your business in " : "A closer look at ") +
      (plan.calendarMonth ? plan.calendarMonth + " " : "") +
      plan.year,
  ];
  if (!plan.hits.length)
    parts.push(
      plan.calendarMonth ? "None of the transits checked comes within 2° of a major aspect to the selected placements this month. There’s no particular date to highlight." :
      "The remaining dates don’t show a close match among the transits checked. There’s no clear month to single out from this calculation.",
    );
  const used = new Set();
  for (const h of plan.hits) {
    const pressure = h.tone === "pressure";
    const entry = plan.topic === "business" ? business[h.target] : null;
    const travel = plan.topic === "travel" && travelFocus[h.target];
    const area =
      travel?.[0] ||
      entry?.[0] ||
      {
        Venus: "shared values",
        Saturn: "commitment",
        Mars: "initiative",
        Moon: "emotional needs",
        Sun: "direction",
        Jupiter: "opportunity",
        Mercury: "communication",
      }[h.target] ||
      "priorities";
    const action = travel ? (pressure ? actions.travel[1] : travel[1]) : entry
      ? entry[pressure ? 2 : 1]
      : actions[plan.topic][pressure ? 1 : 0];
    const advice = used.has(action) ? "" : " " + action;
    used.add(action);
    const meaning = pressure
      ? "can put " + movers[h.moving] + " in tension with " + area
      : h.tone === "opening"
        ? "links " + movers[h.moving] + " with " + area
        : "puts extra emphasis on " + area;
    parts.push(
      "### " +
        h.month + (plan.calendarMonth ? " " + new Date(h.t).getUTCDate() : "") +
        " · " +
        (travel && pressure ? "Scheduling constraints" : area === "expansion" && pressure
          ? "Limits on expansion"
          : area.charAt(0).toUpperCase() + area.slice(1)),
      "**Transiting " +
        h.moving +
        " " +
        h.label +
        " your natal " +
        h.target +
        " in " +
        h.placement +
        "**",
      travel ? (pressure
        ? "The tension here is between " + movers[h.moving] + " and the pull of " + area + "."
        : "For travel, " + h.moving + " brings a theme of " + movers[h.moving] + " to " + area + ".") + advice :
      entry && advice
        ? businessLens[h.target][pressure ? 1 : 0] + advice
        : (h.target === h.moving
            ? "This aspect draws attention to " +
              area +
              (pressure ? " under pressure" : " as a possible strength")
            : "This aspect " + meaning) +
            "." +
            advice,
    );
  }
  if (plan.topic === "business" && plan.hits.length)
    parts.push(
      "## What to track",
      "Compare repeat orders, time per order and late deliveries across these periods. If sales rise but delivery slips, that’s a reason to review capacity before expanding.",
    );
  parts.push(
    (plan.calendarMonth ? "Dates mark the closest daily samples within this month. " : "") + "Timing is approximate. Loona checks Jupiter, Saturn and Mars daily at noon UTC and highlights contacts within 2° of a major aspect." +
      (plan.estimated
        ? " Birth time is uncertain, so Moon and Rising contacts are excluded."
        : ""),
  );
  return parts.join("\n\n");
}

// Each sample describes one contact. Two samples never establish a duration.
const namedMonth =
  /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/g;
export function checkedTiming(text, plan) {
  const months = [...text.matchAll(namedMonth)];
  const invalid = months.some((m, i) => {
    const next = months[i + 1];
    const between =
      next &&
      text
        .slice(m.index + m[0].length, next.index)
        .replace(/[*_.]/g, "")
        .trim();
    if (next && /^(?:[-–—]|through|until|to|till)$/i.test(between)) return true;
    if (
      m[0] === "May" &&
      /^\s+(?:I|you|we|they|he|she)\b/.test(text.slice(m.index + 3))
    )
      return false;
    return !plan.hits.some((h) => h.month.startsWith(m[0].slice(0, 3)));
  });
  if (plan.topic === "travel" && plan.calendarMonth) {
    const period = plan.calendarMonth + " " + plan.year;
    const h = plan.hits[0];
    if (!h) return "For **" + period + "**, the transits I checked don’t point to a particular travel window. That leaves the timing open if you’re considering a holiday.";
    const prediction = /\b(likely|unlikely|probably|definitely|certainly|chances?|odds|guaranteed|will (?:go|take|travel|book|fly)|you['’]ll|short trip|long trip|weekend|last.minute|invitation|invite)\b/i;
    if (invalid || prediction.test(text) || !text.includes(period) ||
        !plan.hits.some(x => text.includes(x.moving) && text.includes(x.target) && text.includes(x.label))) {
      const opening = plan.hits.find(x => x.tone === "opening");
      const pressure = plan.hits.find(x => x.tone === "pressure");
      const contact = x => x.moving + " " + x.label + " your natal " + x.target + " in " + x.placement;
      if (opening && pressure)
        return "**" + period + "** looks mixed for a holiday. " + contact(pressure) +
          " points to commitments that could limit your options, while " + contact(opening) +
          " favors exploring alternatives. If your dates are flexible, compare them before committing to a fare.";
      return "**" + period + "** " + (pressure ? "calls for some flexibility" : "could be a good time to explore travel plans") +
        ". " + contact(h) + " highlights " + travelFocus[h.target][0] + ". " +
        (pressure ? actions.travel[1] : travelFocus[h.target][1]);
    }
  }
  if (!invalid) return text;
  if (!plan.hits.length) return timingReading(plan);
  return plan.hits
    .slice(0, 2)
    .map((h) => {
      const topic = plan.topic === "business" ? business[h.target] : null;
      const pressure = h.tone === "pressure";
      const step = topic
        ? topic[pressure ? 2 : 1]
        : actions[plan.topic][pressure ? 1 : 0];
      return (
        "**" +
        h.month +
        " " +
        plan.year +
        "** brings a " +
        (pressure ? "pressure point" : "focus") +
        " around " +
        (topic?.[0] || plan.topic + " priorities") +
        " (" +
        h.moving +
        " " +
        h.label +
        " natal " +
        h.target +
        " in " +
        h.placement +
        "). " +
        step
      );
    })
    .join("\n\n");
}
