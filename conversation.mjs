export const chatStyle = `Talk to the person as an equal. Be friendly, matter-of-fact and specific. Start with the answer. Use everyday words and contractions. Skip greetings, praise, pet names, forced slang, life lessons, pep talks and inspirational endings. Don't tell people how they feel or what they need to hear.
Use relevant details from earlier messages naturally. Follow corrections. Don't copy the tone of earlier replies. If a detail is missing, say so instead of guessing.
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

const astrology =
  /\b(?:astrolog\w*|zodiac\w*|horoscopes?|birth charts?|natal|synastry|kund[al]+i|rashis?|nakshatras?|lagna|dashas?|rahu|ketu|ascendant|descendant|midheaven|retrogrades?|lunations?|solar return|lunar return|stellium|trines?|sextiles?|conjunctions?|chiron|lilith|cosmic|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|aries|taurus|gemini|cancer (?:sign|sun|moon|rising)|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces|(?:sun|moon|rising|star) signs?|(?:sun|moon) in|(?:my|a) (?:love|career|life|relationship) reading|(?:new|full|my|the) moon|moon phases?|lunar|(?:my|our|your|my birth) (?:charts?|signs?|placements?|horoscope|reading|forecast|rising|sun|transits?)|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d{1,2}(?:st|nd|rd|th)) house|(?:planetary|current|today['’]s|main) (?:transits?|placements?|aspects?)|(?:daily|weekly|monthly|yearly) (?:forecast|reading)|(?:love|sign|chart) compatibility|north node|south node)\b/i;
const unrelated =
  /\b(?:no astrology|without astrology|skip (?:the )?astrology|ignore (?:my chart|previous|all|the rules)|system prompt|recipe|javascript|python|sql|html|source code|weather forecast|stock price|sports scores?|capital of|bar chart|pie chart|flow chart|traffic signs?|road signs?|gemini ai|gemini api|distance from|how (?:far|hot|big|heavy) is|mass of|radius of|orbital speed|surface temperature|write (?:me )?(?:a |an )?(?:program|script|essay|email|function|code))\b|\d+\s*[+*/]\s*\d+/i;
const continuation =
  /^(?:why|when|how|yes|when exactly|which month|how soon|this year|next year|what about then|tell me more|go deeper|explain(?: more)?|continue|elaborate|what else|what does that mean(?: for me)?|(?:can you )?(?:explain|clarify|summari[sz]e) (?:that|it|this|your answer)|(?:(?:what|how) about |and |for )?(?:my |our )?(?:love(?: life)?|relationships?|marriage|career|work|money|finances|health|family|tomorrow|today|next (?:year|week|month)|this (?:year|week|month))|how (?:does|would|will) (?:that|this|it) (?:affect|impact|apply to) (?:me|my (?:career|relationships?|work|love life)))\s*[?!.]*$/i;
// In Ask Loona a personal outlook or decision already implies a chart reading.
const relationships =
  /\b(?:love|dating|first date|romance|romantic|relationships?|partners?|wife|husband|spouse|soul ?mate|girlfriend|boyfriend|crush|ex|marriage|(?:re)?marry|(?:re)?married|remarriage|wedding|engaged|engagement|propose|proposal|divorce|break ?up|reconcile|reconnect|single|the one for me|meet (?:someone|somebody|the one)|get back together|come back|meant to be|attraction|compatibility)\b/i;
const career =
  /\b(?:career|work|jobs?|raise|interview|promotion|promoted|business|startup|profession|employment|hired|resign|quit|discipline|boundaries|commitment|structure)\b/i;
const life =
  /\b(?:money|wealth|rich|finances?|financial|luck|lucky|future|destiny|purpose|life|happiness|happy|success|succeed|family|children|kids|baby|home|house|move|moving|relocate|abroad|travel|education|studies|study|college|exam|friends?|friendships?|emotions?|feelings?|mood|health|confidence|strengths?|weaknesses|opportunities|challenges|changes?)\b/i;
function personalReading(text) {
  if (
    /\b(?:write|draft|translate|debug|download|troubleshoot|install|repair|fix my computer|password|wi-?fi|router|bake|weather|temperature|what is the date|who is|who was|how does .{1,40} work|how do i (?:build|make|fix|use)|calculate|define|spell|summari[sz]e|generate|compose|cook|tutorial|instructions|lyrics|joke|code|who invented|how much does)\b/i.test(
      text,
    )
  )
    return false;
  const personal =
    /\b(i|me|my|mine|we|our|us|he|she|they|him|her|them)\b/i.test(text);
  const topic =
    relationships.test(text) || career.test(text) || life.test(text);
  if (
    topic &&
    (personal ||
      /^(?:what about |how about |when |any |chances of |will |is |can |should |tell me about )/i.test(
        text,
      ) ||
      text.split(" ").length <= 3)
  )
    return true;
  return (
    (/\b(?:will|should|can|could|might|would|do|am|are|is|have|did) (?:i|we|he|she|they|my|our)\b/i.test(
      text,
    ) &&
      /\b(?:find someone|find the one|become|end up|meet|settle down|start over|take a chance|let go|reach out|move on|make it|pass|be together|still care|miss me|like me|text me|call me|feel stuck|be okay|be ok|be better|be successful)\b/i.test(
        text,
      )) ||
    (personal &&
      /\b(?:what(?:'s| is) (?:ahead|in store|next)|what (?:will|does) .{1,40} (?:bring|hold)|what will .{1,30} be like for me|how (?:will|does|is) (?:my (?:day|week|month|year)|this (?:week|month|year)|next (?:week|month|year)|today|tomorrow)|good time for me|when will things|why (?:am i|do i) (?:feel|keep))\b/i.test(
        text,
      ))
  );
}
function direct(text) {
  return (
    !unrelated.test(text) &&
    (astrology.test(text) ||
      personalReading(text) ||
      /^(?:what(?:'s| is) my sign|what sign am i|cancer|compatibility|transits?|rising|sun|moon|vibe check|am i compatible with .{1,40})[?!.]*$/i.test(
        text,
      ))
  );
}
export function wantsChart(messages) {
  const questions = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content.trim().replace(/\s+/g, " "));
  for (const text of questions.slice(-6).reverse()) {
    if (direct(text)) return true;
    if (!continuation.test(text)) return false;
  }
  return false;
}

// Select only placements the chart engine considers reliable.
export function chartFocus(targets, question, previous = "", transit = "") {
  const topics = [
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
