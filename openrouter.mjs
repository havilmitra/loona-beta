import { qwenModel } from "./review-models.mjs";
export { qwenModel };
import { usage, tracked } from "./analytics.mjs";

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

export function qwenSession(system, history) {
  const messages = [
    {role:"system", content:system},
    ...history.map(m => m.type === "user" ? {role:"user",content:m.text}
      : {role:"assistant",content:m.response.join("")}),
  ];
  return {promptWithMeta: tracked(qwenModel, async (prompt, options) => {
    const {maxTokens, temperature, topP, signal, onTextChunk} = options;
    messages.push({role:"user",content:prompt});
    const r = await fetch(base + "chat/completions", {
      method: "POST", headers, redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
      body: JSON.stringify({
        model:qwenModel, messages, temperature, top_p:topP, max_tokens:maxTokens,
        provider:{data_collection:"deny",zdr:true},
        stream:true, stream_options:{include_usage:true},
      }),
    });
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      throw Error("OpenRouter HTTP " + r.status);
    }
    let text = "", buffer = "", finish, done = false, verified = false;
    const tokens = {};
    function read(line) {
      if (!line.startsWith("data:")) return;
      const raw = line.slice(5).trim();
      if (raw === "[DONE]") { done = true; return; }
      const event = JSON.parse(raw);
      if (event.error || done) throw Error("OpenRouter stream error");
      if (event.model) {
        if (![qwenModel,"qwen/qwen3-235b-a22b-07-25"].includes(event.model))
          throw Error("Unexpected model");
        verified = true;
      }
      if (event.usage) {
        tokens.input = event.usage.prompt_tokens;
        tokens.output = event.usage.completion_tokens;
      }
      const choice = event.choices?.[0];
      if (choice?.error) throw Error("Generation failed");
      if (choice?.finish_reason) finish = choice.finish_reason;
      const delta = choice?.delta?.content;
      if (!delta) return;
      if (!verified || typeof delta !== "string" || text.length + delta.length > 12000)
        throw Error("Invalid response");
      text += delta;
      onTextChunk?.(delta);
    }
    for await (const chunk of r.body.pipeThrough(new TextDecoderStream())) {
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop();
      for (const line of lines) read(line);
    }
    read(buffer);
    if (!done || finish !== "stop" || !text.trim()) throw Error("Incomplete response");
    messages.push({role:"assistant",content:text});
    return {responseText:text,stopReason:"stop",tokens};
  })};
}
