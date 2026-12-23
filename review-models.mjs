export const qwenModel = "qwen/qwen3-235b-a22b-2507";
export const names = { claude: "Claude", qwen: "Qwen3-235B", gemini: "Google Gemini" };

export function original(model) {
  if ([qwenModel, "qwen/qwen3-235b-a22b-07-25"].includes(model)) return "qwen";
  if (/claude/i.test(model)) return "claude";
  if (/gemini/i.test(model)) return "gemini";
  return "original";
}

export function delivered(row) {
  return { [original(row.model)]: { answer: row.answer, model: row.model, original: true } };
}

// Older reviews used a separate "original" slot for the delivered 235B
// response and sometimes filled "qwen" with a different model.
export function normalizeReview(review) {
  if (!review) return review;
  const {answers, scores} = review;
  if (answers.qwen && original(answers.qwen.model) !== "qwen") {
    if (answers.qwen.original) {
      answers.original = answers.qwen;
      if (scores.qwen) scores.original = scores.qwen;
    }
    delete answers.qwen;
    delete scores.qwen;
  }
  if (answers.original && original(answers.original.model) === "qwen") {
    answers.qwen = answers.original;
    delete answers.original;
    if (scores.original) scores.qwen = scores.original;
    delete scores.original;
  }
  return review;
}
