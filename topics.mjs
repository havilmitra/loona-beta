const categories = [
  [
    "Relationships",
    /\b(love|dating|relationships?|marri\w*|marry|crush|wife|husband|partner|spouse|romance|compatib\w*|soulmate|ex|wedding|divorce|boyfriend|girlfriend|breakup|reconcile)\b/i,
  ],
  [
    "Career & business",
    /\b(entrepreneur\w*|work|career|jobs?|promotion|interview|business|company|clients?|sales|startup|profession|hired|resign|employ\w*)\b/i,
  ],
  [
    "Money",
    /\b(wealth\w*|rich|money|financ\w*|invest\w*|salary|earn\w*|savings?|income|profit|debt|millionaire|get rick)\b/i,
  ],
  [
    "Family & home",
    /\b(home|family|child\w*|kids?|parents?|mother|father|baby|pregnan\w*|house move|moving)\b/i,
  ],
  [
    "Wellbeing",
    /\b(health|sleep|anxi\w*|wellbeing|stress|mood|feel\w*|energy|healing|confidence|happy|sad)\b/i,
  ],
  [
    "Birth chart",
    /\b(chart|rising|moon|ascendant|natal|zodiac|planet\w*|venus|mars|mercury|saturn|jupiter|sun sign|house|aspect\w*)\b/i,
  ],
  [
    "Forecasts",
    /\b(tomorrow|today|week|month|year|future|202\d|horoscope|forecast|transit\w*)\b/i,
  ],
];
export const topicFor = (q) =>
  categories.find(([, re]) => re.test(q))?.[0] || "Other";
export const topics = [...categories.map(([name]) => name), "Other"];
