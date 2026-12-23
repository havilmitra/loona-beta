import { signs } from "./astro.mjs";

// Whole-sign comparisons only. A sign selection gives us no birth degree
// or partner chart. Use today's Moon to vary the featured sign.
const gap = (a, b) => Math.min(Math.abs(a - b), 12 - Math.abs(a - b));
const ease = [2, 0, 3, -1, 4, 0, 1];
const themes = [
  ["Familiar territory", "You may share a similar pace."],
  ["Different rhythms", "One of you can bring a fresh angle to an old routine."],
  ["Easy exchange", "Ideas can bounce back and forth easily."],
  ["Creative tension", "A difference of opinion could reveal a better option."],
  ["Natural flow", "You could find common ground without much effort."],
  ["A fresh perspective", "You may notice details the other person misses."],
  ["Opposite pulls", "Two different approaches could balance each other out."],
];
const modes = {
  Love: {
    planet:"Venus",
    watch:[
      "Assuming you both want the same kind of date.",
      "Reading a slow reply as a lack of interest.",
      "Flirting all week without making a plan.",
      "Turning a small disagreement into a test of loyalty.",
      "Falling back on the same date every time.",
      "Mistaking a practical favor for a romantic hint.",
      "Letting one person decide how fast things move.",
    ],
    lens:["a direct invitation","small signs of care","playful conversation","a little emotional honesty"],
    ideas:[
      "Suggest a date you’d both be excited to try.",
      "Share a favorite spot and ask about theirs.",
      "Ask what their perfect free evening looks like.",
      "Tell them one small thing you appreciate.",
      "Send a song that reminds you of them.",
      "Offer two plans and let them choose.",
      "Make time for a walk without your phones.",
    ],
  },
  Friends: {
    planet:"Mercury",
    watch:[
      "Assuming you know how they feel before they finish talking.",
      "Expecting an instant yes to a last-minute invite.",
      "Saying “let’s hang out” without picking a day.",
      "Giving advice when they just want to vent.",
      "Replaying old stories and missing what’s new in their life.",
      "Taking a short text more seriously than they meant it.",
      "Doing all the talking when you both have news.",
    ],
    lens:["a spontaneous plan","reliable follow-through","a good exchange of ideas","a thoughtful check-in"],
    ideas:[
      "Invite them along on a quick errand.",
      "Ask how something they mentioned last week turned out.",
      "Swap recommendations for something new to watch.",
      "Send a voice note about a memory you share.",
      "Let them pick the next place you meet.",
      "Offer a specific time for a catch-up.",
      "Ask what they’d try if you had a whole day free.",
    ],
  },
  Work: {
    planet:"Mars",
    watch:[
      "Assuming the other person has the deadline covered.",
      "Starting work before you agree on priorities.",
      "Leaving a good brainstorm without assigning the next step.",
      "Debating whose idea wins before testing either one.",
      "Agreeing so quickly that you skip a useful second look.",
      "Using the same word for two different deliverables.",
      "Giving the team conflicting instructions.",
    ],
    lens:["taking initiative","a practical first step","talking through options","checking how the team feels"],
    ideas:[
      "Agree on one small result you can finish today.",
      "Ask which part of the task they’d like to own.",
      "Trade rough ideas before you settle on a direction.",
      "Check what’s getting in the way before offering a fix.",
      "Show a draft and ask for one specific change.",
      "Write down what you both mean by done.",
      "Compare priorities before adding another deadline.",
    ],
  },
};
export const matchModes = Object.keys(modes);
export function cosmicMatch(targets, moon, mode, selected, date) {
  const {planet, lens, ideas, watch} = modes[mode];
  const signOf = body => Number.isFinite(targets[body]) ? Math.floor(targets[body]/30) : null;
  const sun = signOf("Sun");
  const personal = signOf(planet);
  const lunar = signs.indexOf(moon);
  const base = sun ?? personal;
  if (base == null || lunar < 0) return null;
  const day = Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
  const rank = i => ease[gap(base,i)] + (personal != null && sun != null ? ease[gap(personal,i)] : 0)
    + 2 * ease[gap(lunar,i)];
  const order = signs.map((_,i)=>(i+day%12+12)%12);
  const pick = order.reduce((a,b)=>rank(b)>rank(a)?b:a);
  const other = selected ?? pick;
  const [title,strength] = themes[gap(base,other)];
  const cue = personal == null ? "" : " Your " + planet + " in " + signs[personal] +
    " points to " + lens[personal%4] + ".";
  const friction = watch[gap(personal ?? base,other)];
  const prompt = (day + 3*other) % ideas.length;
  return {pick, other, title, strength:strength+cue, friction,
    basis:signs[base] + (sun == null ? " " + planet : ""),
    idea:ideas[(prompt+ideas.length)%ideas.length]};
}
