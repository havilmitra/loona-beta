export const chatStyle = `Talk to the person as an equal. Be friendly, matter-of-fact and specific. Start with the answer. Use everyday words and contractions. Skip greetings, praise, pet names, forced slang, life lessons, pep talks and inspirational endings. Don't tell people how they feel or what they need to hear.
Explain how the specific chart detail relates to the question in plain language. Pick the strongest connection and give one concrete example that fits the person's situation. Keep hypothetical scenarios clearly hypothetical. When timing matters, distinguish a lifelong placement from a dated transit and only use supplied dates. If two influences pull in different directions, explain the trade-off. Never fill gaps with a generic personality description.
Use relevant details from earlier messages naturally. On follow-ups address what changed or what the person still needs to know. Skip repeating previous interpretations. Follow corrections. Don't copy the tone of earlier replies. If a detail is missing, say so instead of guessing.
For an everyday decision, give your take and the specific reason in a few sentences. Don't lecture, list obvious benefits, add a “why this works” section or end with a recap. Stop when you've answered. Speak naturally, as if continuing the conversation. Use first person when it helps. Avoid starting every answer with “Your chart” or a planet definition.
Example of tone only, never reuse its facts: “I'd try the smaller launch first. If people come back for a second order, you'll have a much better reason to expand.” Tie your actual answer to the supplied chart.
For complex questions, explain the details. Use Markdown headings and bullets where useful. Use > for an important quote or example message. No invented inspirational quotes. Honor the format requested.`;

const clean = (s) => s.replaceAll("<|", "").replaceAll("|>", "").trim();
const keywords = (text) =>
  new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).filter(
      (w) =>
        ![
          "from",
          "about",
          "this",
          "that",
          "with",
          "what",
          "when",
          "should",
          "could",
          "would",
          "please",
          "have",
          "want",
          "like",
          "help",
          "more",
          "make",
          "your",
          "into",
          "them",
          "just",
          "there",
          "they",
          "does",
          "earlier",
          "will",
          "some",
          "think",
          "today",
          "give",
          "really",
          "would",
          "something",
        ].includes(w),
    ),
  );

export function contextFor(extra, saved) {
  const prior = extra.slice(0, -1);
  // Only look farther back if the client and the signed-in account agree on recent turns.
  const matches =
    prior.length > 0 &&
    prior.every((m, i) => {
      const other = saved.at(i - prior.length);
      return other?.role === m.role && other.content === m.content;
    });
  const source = matches ? saved : prior;
  const pairs = [];
  for (let i = 0; i + 1 < source.length; i++) {
    if (source[i].role === "user" && source[i + 1].role === "assistant")
      pairs.push([source[i], source[i + 1]]);
  }
  const terms = keywords(extra.at(-1).content);
  const older = pairs
    .slice(0, -5)
    .map(([user], index) => ({
      index,
      user,
      score: [...keywords(user.content)].filter((w) => terms.has(w)).length,
    }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 2)
    .reverse();
  const recent = pairs.slice(-5);
  const history = recent.flatMap(([u, a], i) => {
    const n = recent.length - i;
    const answer = clean(a.content);
    const limit = n === 1 ? 4000 : n === 2 ? 2200 : 800;
    const excerpt =
      answer.length > limit
        ? answer.slice(0, limit - 250) + " … " + answer.slice(-240)
        : answer;
    return [
      { type: "user", text: clean(u.content).slice(0, n <= 2 ? 1000 : 500) },
      { type: "model", response: [excerpt] },
    ];
  });
  const notes = older.map((o) => clean(o.user.content).slice(0, 450));
  return { history, notes };
}

export function splitSummary(text) {
  const lines = text.split("\n");
  const index = lines.findIndex((line) =>
    /^\s*(?:#{1,6}\s*|>\s*)?[*_]*tl\s*[;:]?\s*dr\b/i.test(line),
  );
  if (index === -1) return { body: text, summary: "" };
  const summary = lines[index]
    .replace(/^\s*(?:#{1,6}\s*|>\s*)?[*_]*tl\s*[;:]?\s*dr\b[*_: —–-]*/i, "")
    .trim();
  if (summary) {
    lines.splice(index, 1);
    return { body: lines.join("\n").trim(), summary };
  }
  let next = index + 1;
  while (next < lines.length && !lines[next].trim()) next++;
  if (next === lines.length) return { body: text, summary: "" };
  const line = lines[next].trim();
  lines.splice(index, next - index + 1);
  return { body: lines.join("\n").trim(), summary: line };
}

export const scopeNotice =
  "I can read your chart for questions about love, work or what’s ahead. Try “Will I find love this year?” No question used.";

// Normalize intent for chart selection only. Preserve the original chat text.
export function readingQuestion(text = "") {
  return text
    .trim()
    .replace(
      /\b(get|become|be) rick(?=\s*(?:[?.!]*$|this year\b|next year\b|in 20\d\d\b))/g,
      "$1 rich",
    );
}
export function continuesReading(text) {
  return (
    /^(?:why|when|how soon|and then|next year|this year|which month|what about (?:that|me|next year|this year)|when (?:exactly|will (?:it|that) happen)|tell me more|go deeper|explain(?: that)?|can you elaborate|what else|yes|continue)[?.! ]*$/i.test(
      text.trim(),
    ) ||
    /^(?:and |what about |how about |how does that|what does that|does that|why (?:is|would|does) (?:it|that)\b)/i.test(
      text.trim(),
    )
  );
}
export const financeTopic =
  /\b(?:money|financ(?:ial(?:ly)?|es?)|wealth(?:y)?|income|rich(?:er|est)?|salary|savings|millionaire|earnings)\b/i;

const relationships =
  /\b(?:love|dating|first date|romance|romantic|relationships?|partners?|wife|husband|spouse|soul ?mate|girlfriend|boyfriend|crush|ex|marriage|(?:re)?marry|(?:re)?married|remarriage|wedding|engaged|engagement|propose|proposal|divorce|break ?up|reconcile|reconnect|single|the one for me|meet (?:someone|somebody|the one)|get back together|come back|meant to be|attraction|compatibility)\b/i;
const career =
  /\b(?:career|work|jobs?|raise|interview|promotion|promoted|business|startup|profession|employment|hired|resign|quit|discipline|boundaries|commitment|structure)\b/i;
// Select only placements the chart engine considers reliable.
export function chartFocus(targets, question, previous = "", transit = "") {
  question = readingQuestion(question);
  previous = readingQuestion(previous);
  const topics = [
    [financeTopic, "Jupiter"],
    [relationships, "Venus"],
    [career, "Saturn"],
    [/\b(money|values|finances?|wealth)\b/i, "Venus"],
    [
      /\b(communicat\w*|study|learning|writing|conversation|text|thinking)\b/i,
      "Mercury",
    ],
    [
      /\b(emotions?|feel\w*|family|children|home|move|moving|comfort|mood)\b/i,
      "Moon",
    ],
    [/\b(motivation|action|energy|conflict|anger)\b/i, "Mars"],
    [/\b(growth|travel|abroad|opportunities|luck)\b/i, "Jupiter"],
    [/\b(ascendant|first impressions?)\b/i, "Rising"],
  ];
  const names = Object.keys(targets);
  const named = (text) =>
    names.find((name) => new RegExp("\\b" + name + "\\b", "i").test(text));
  const topic = (text) =>
    topics.find(
      ([pattern, body]) => targets[body] != null && pattern.test(text),
    )?.[1];
  const body =
    named(question) ||
    topic(question) ||
    named(previous) ||
    topic(previous) ||
    named(transit) ||
    names[0];
  if (!body) return null;
  const sign = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
  ][Math.floor(targets[body] / 30)];
  return { body, sign };
}
