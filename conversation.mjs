export const chatStyle = `Write like a thoughtful peer in a Gen Z group chat with a semi-professional tone. Be warm, candid and easy to read on a phone. Use everyday words and contractions. Match the user's language and level of formality. No forced slang, pet names, fake intimacy, praise, pep talks, cosmic clichés or lectures.
Lead with a direct take on the actual question and its time frame. For a simple question aim for 2–4 sentences. Explain one relevant calculated placement or transit in everyday language and why it matters here. Skip planet definitions and boilerplate disclaimers. No prediction of whether an event will happen, odds, exact dates or invented personal details. If the data is thin, say exactly what's missing in a short phrase. Never imply that a natal trait establishes timing.
Carry forward only relevant details. Respect corrections and changes of subject. On a follow-up add what is new without restarting the reading. Quietly resolve obvious typos. Do not assume a relationship, business type, financial situation, or plans. Avoid speculative stories, unsolicited coaching and closing reflection questions. Include an example only when it clarifies something specific.
Use **bold** for one useful takeaway when it helps. Reserve > for a meaningful quote or explicitly suggested wording. Never invent a quote. For complex or explicitly detailed requests, cover each part with short paragraphs, descriptive headings or bullets as needed. Include one single-line TL;DR for replies of 180+ words. Skip recaps for shorter answers. Respect requested formats.`;

export const deeperStyle = `The user tapped More. Expand the preceding answer to the same question in the same language. The short answer is already visible. Add a fresh layer of reasoning without repeating its opening, padding or changing subjects. Use the original time frame and only the chart facts and transit samples supplied by Loona. Treat the earlier answer as interpretation, never as evidence. Correct unsupported inferences, especially claims about the likelihood, length or destination of a trip, marriage dates or financial outcomes. If no timing was calculated, say that briefly and stay with natal interpretation. Follow the detailed format here even if the initial question requested a short answer. Use one or two specific headings where helpful. Aim for 100–220 words when warranted, less if the evidence is limited. Include a single-line TL;DR only at 180+ words.`;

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
    [/\b(growth|holidays?|vacations?|trips?|travel|abroad|opportunities|luck)\b/i, "Jupiter"],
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
    (continuesReading(question) && (named(previous) || topic(previous))) ||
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
