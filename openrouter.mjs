import { usage } from "./analytics.mjs";

const key = process.env.OPENROUTER_API_KEY?.trim();
const base = "https://openrouter.ai/api/v1/";
const headers = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
export const router = key ? {
  gemini: "google/gemini-3.8-flash",
  judge: "openai/gpt-4.1-mini",
} : null;

export let routerState = key ? "checking" : "unset";
export async function checkRouter() {
  if (!key) return;
  try {
    const r = await fetch(base + "key", { headers, redirect: "error", signal: AbortSignal.timeout(8000) });
    routerState = r.ok && (await r.json()).data ? "authenticated"
      : [401,403].includes(r.status) ? "rejected" : "unknown";
  } catch { routerState = "unknown"; }
}

export async function routed(kind, rules, history, prompt, signal) {
  if (!router) throw Error();
  const scoring = kind === "Scoring";
  const model = scoring ? router.judge : router.gemini;
  const label = "OpenRouter · " + model;
  try {
    const r = await fetch(base + "chat/completions", {
      method: "POST", headers, signal, redirect: "error",
      body: JSON.stringify({
        model,
        provider: { data_collection: "deny", zdr: true },
        messages: [
          { role: "system", content: rules },
          ...history.map(m => m.type === "user" ? {role:"user",content:m.text}
            : {role:"assistant",content:m.response.join("")}),
          { role: "user", content: prompt },
        ],
        max_tokens: scoring ? 1200 : 4096,
        temperature: scoring ? 0 : 0.65,
      }),
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    const choice = data.choices?.[0];
    const text = choice?.message?.content;
    if (!(data.model === model || data.model?.startsWith(model + "-20")) ||
        choice?.finish_reason !== "stop" || typeof text !== "string" || !text.trim()) throw Error();
    usage(label, kind, true, {input:data.usage?.prompt_tokens,output:data.usage?.completion_tokens});
    return text;
  } catch {
    usage(label, kind, false);
    throw Error("OpenRouter request failed.");
  }
}
