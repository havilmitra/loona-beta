import { timing, timingReading } from "./timing.mjs";
import { chart, aspect, formatPoint, signs, dayInfo } from "./astro.mjs";
import {
  chartFocus,
  financeTopic,
  readingQuestion,
  continuesReading,
} from "./conversation.mjs";

const symbolism = {
  Sun: "identity and personal direction",
  Moon: "emotional security and familiar routines",
  Mercury: "communication and decision-making",
  Venus: "attraction, affection and shared values",
  Mars: "initiative and how you handle conflict",
  Jupiter: "growth and opportunity",
  Saturn: "commitment, boundaries and responsibility",
  Uranus: "independence and change",
  Neptune: "imagination and ideals",
  Pluto: "power and transformation",
  Rising: "first impressions and how you approach new situations",
};
const styles = {
  Aries: [
    "direct action",
    "saying what you want before waiting for someone else to make the first move",
  ],
  Taurus: [
    "consistency",
    "looking for steady effort you can count on over time",
  ],
  Gemini: [
    "curiosity",
    "asking a specific question and staying open to a different answer",
  ],
  Cancer: [
    "emotional safety",
    "noticing where you feel comfortable sharing something personal",
  ],
  Leo: [
    "creative expression",
    "making room for the things you genuinely enjoy and want to share",
  ],
  Virgo: [
    "practical care",
    "paying attention to the small things that make a plan work day to day",
  ],
  Libra: [
    "reciprocity",
    "checking whether both sides have an equal say in decisions",
  ],
  Scorpio: [
    "trust",
    "taking time to see whether actions match private promises",
  ],
  Sagittarius: [
    "exploration",
    "leaving room for new experiences before making a long commitment",
  ],
  Capricorn: [
    "long-term planning",
    "turning a broad intention into a realistic next step",
  ],
  Aquarius: [
    "independence",
    "questioning expectations that don’t fit your situation",
  ],
  Pisces: [
    "empathy",
    "taking feelings seriously while checking assumptions against what actually happened",
  ],
};
const angles = {
  conjunct: [
    "conjunction",
    "The two themes are often read together. Notice how a choice in one area brings the other into play.",
  ],
  sextile: [
    "sextile",
    "This angle is traditionally read as an opening. Acting on one theme may help you explore the other.",
  ],
  square: [
    "square",
    "A square suggests a possible tension. If one need gets all the attention, what happens to the other?",
  ],
  trine: [
    "trine",
    "A trine is traditionally associated with ease. Look for a moment when these two needs support each other without extra effort.",
  ],
  opposite: [
    "opposition",
    "An opposition invites a balancing act. Try naming what each side needs before making a choice.",
  ],
};
const topics = [
  [
    /\b(marry|married|marriage|wife|husband|wedding|engaged|engagement|proposal|remarry|remarriage|spouse)\b/i,
    "Commitment",
    "Saturn",
    "For marriage, attraction and readiness are separate questions. A useful sign of readiness is being able to discuss a shared timeline, money and everyday responsibilities without one person having to push the conversation.",
    "A birth chart can’t establish whether or when a wedding will happen.",
  ],
  [
    /\b(ex|reconcile|come back|reconnect|breakup)\b/i,
    "Reconnecting",
    "Mercury",
    "Think about what would have to change for another try to work. A specific conversation about the old pattern tells you more than a warm message on its own.",
    "Your chart can’t reveal another person’s intentions.",
  ],
  [
    /\b(love|relationship\w*|partner|dating|romance|compatibility|soulmate|attraction)\b/i,
    "Relationships",
    "Moon",
    "Consider a recent interaction. Was there room for both people to express a preference, disagree and still feel heard? That gives you something observable to compare with the attraction you feel.",
    "One chart alone can’t establish mutual compatibility.",
  ],
  [
    /\b(job|promotion|work|career|business|raise|interview)\b/i,
    "Work and direction",
    "Jupiter",
    "Separate the opportunity from the day-to-day role. Compare what you could learn with the responsibilities you would take on. For a promotion, ask which results would show you’re ready for the next level.",
    "A placement can’t establish a hiring decision or promotion date.",
  ],
  [
    financeTopic,
    "Money and priorities",
    "Saturn",
    "Compare what feels rewarding now with what gives you stability later. One concrete way to do that is to put the cost of a decision beside the time and flexibility it would leave you.",
    "Use real figures for financial decisions. A chart can’t predict returns.",
  ],
  [
    /\b(move|moving|home|abroad|travel|relocate)\b/i,
    "A change of setting",
    "Jupiter",
    "Picture an ordinary weekday in each place. Compare the routines and people that keep you grounded with the opportunities a change would open up.",
    "The chart can’t determine which location will work out.",
  ],
  [
    /\b(family|feel\w*|emotions?|mood|stress)\b/i,
    "Emotional needs",
    "Mercury",
    "Think of a moment when you felt supported. Which part mattered most — what someone said, what they did, or the space they gave you? That distinction can make a request clearer.",
    "The chart can’t diagnose a feeling or explain its cause.",
  ],
];
const word = (name) => new RegExp("\\b" + name + "\\b", "i");
const signOf = (x) => signs[Math.floor(x / 30)];
export function expandReading(person, history, answer, now = new Date()) {
  const natal = chart(person);
  const { targets, notes } = natal;
  const questions = history
    .filter((m) => m.role === "user")
    .slice(-5)
    .reverse()
    .map((m) => readingQuestion(m.content));
  const question = questions[0] || "";
  const anchor = new Date(history.at(-1)?.askedOn + " 12:00 UTC");
  const annual = timing(
    natal,
    question,
    questions[1],
    Number.isFinite(+anchor) ? anchor : now,
  );
  if (annual && Object.keys(targets).length) return timingReading(annual);
  // Inherit the previous subject only for a short continuation.
  const followUp = continuesReading(question);
  const topic =
    topics.find(([re]) => re.test(question)) ||
    (followUp ? topics.find(([re]) => re.test(questions[1] || "")) : undefined);
  const names = Object.keys(targets);
  if (!names.length)
    return "Add your birth details in Profile to see a chart analysis.";
  const requested = Object.keys(symbolism).filter(
    (n) =>
      word(n).test(question) || (n === "Rising" && /ascendant/i.test(question)),
  );
  const unavailable = requested.filter((n) => targets[n] == null);
  const explicit = requested.find((n) => targets[n] != null);
  const mentioned = names
    .filter((n) => word(n).test(answer))
    .sort((a, b) => answer.search(word(a)) - answer.search(word(b)));
  const focus =
    explicit ||
    mentioned[0] ||
    chartFocus(targets, question, questions.slice(1).join(" "))?.body;
  const sign = signOf(targets[focus]);
  const [theme, example] = styles[sign];
  const possible = names.filter((n) => n !== focus);
  const contacts = possible
    .map((n) => ({ n, ...aspect(targets[focus], targets[n]) }))
    .sort((a, b) => a.orb - b.orb);
  const second =
    possible.find((n) => word(n).test(question)) ||
    mentioned.find((n) => n !== focus) ||
    possible.find((n) => n === topic?.[2]) ||
    contacts[0]?.n;
  const location = (name) =>
    notes.length ? signOf(targets[name]) : formatPoint(targets[name]);
  const parts = [
    "## Your birth chart",
    "**" + focus + " in " + location(focus) + "**",
    "In astrology, " +
      focus +
      " represents " +
      symbolism[focus] +
      ". " +
      sign +
      " brings a theme of **" +
      theme +
      "**. One way to explore that is by " +
      example +
      ".",
  ];
  if (unavailable.length)
    parts.splice(
      1,
      0,
      "Your saved birth details don’t establish a reliable " +
        unavailable.join(" or ") +
        " placement. The rest of this reading uses the placements that can be calculated.",
    );
  if (second) {
    const secondSign = signOf(targets[second]);
    const [quality, practice] = styles[secondSign];
    parts.push(
      "**" + second + " in " + location(second) + "**",
      second +
        " relates to " +
        symbolism[second] +
        ". " +
        (secondSign === sign
          ? "Both placements share the same sign, so " +
            quality +
            " is a recurring theme here."
          : "With " +
            second +
            " in " +
            secondSign +
            ", the emphasis shifts to " +
            quality +
            ". In practice, that could mean " +
            practice +
            "."),
    );
    const pair = contacts.find((c) => c.n === second);
    const hit = pair.orb < 6 ? pair : contacts[0];
    if (hit.orb < 6 && !notes.length) {
      const [label, interpretation] = angles[hit.label];
      parts.push(
        "## A closer look at " + focus,
        (hit.n === second
          ? ""
          : hit.n +
            " in " +
            location(hit.n) +
            " adds a theme of " +
            symbolism[hit.n] +
            ". ") +
          focus +
          " and " +
          hit.n +
          (label === "opposition" ? " form an **" : " form a **") +
          label +
          "**, " +
          hit.orb.toFixed(1) +
          "° from exact. " +
          interpretation,
      );
    }
  }
  if (
    topic?.[0] === financeTopic &&
    /\bwhen\b/i.test(question) &&
    /\b(rich|wealthy|millionaire)\b/i.test(question)
  ) {
    parts.push(
      "## Wealth and timing",
      "Your natal chart describes a pattern that stays with you. It can’t date a change in your net worth.",
      [focus, second].includes("Jupiter") && [focus, second].includes("Saturn")
        ? "Jupiter points to growth and Saturn to what lasts. A raise is one way to see the difference. Your income can rise immediately, but if your regular expenses rise just as fast, the amount you keep won’t change."
        : "Earning more and building wealth can happen on different timelines. A practical marker is whether a better month leaves you with more savings after regular expenses.",
      "Ask about a specific year to explore calculated transits around that goal.",
    );
  } else if (topic) parts.push("## " + topic[1], topic[3], topic[4]);
  else
    parts.push(
      "## What to look for",
      "Think of a recent decision involving " +
        symbolism[focus] +
        ". Where did " +
        theme +
        " help, and where would a different approach have served you better?",
    );
  if (
    !notes.length &&
    /\b(today|now|current|transits?|this week)\b/i.test(question)
  ) {
    const hit = dayInfo(person, now, true).hits.find((h) => h.target === focus);
    if (hit)
      parts.push(
        "## Current sky · " +
          now.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
        hit.description +
          ". This snapshot connects " +
          symbolism[hit.body] +
          " with " +
          symbolism[focus] +
          ". " +
          angles[hit.label][1],
      );
  }
  if (notes.length) parts.push("**Birth time note** · " + notes.join(" "));
  return parts.join("\n\n");
}
