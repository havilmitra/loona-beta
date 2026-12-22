import { tracked } from "./analytics.mjs";
export const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const key = process.env.GEMINI_API_KEY?.trim();
const turn = (role, text) => ({ role, parts: [{ text }] });
export function geminiSession(rules, history) {
  const contents = history.map((m) =>
    turn(m.type, m.type === "user" ? m.text : m.response.join("")),
  );
  return {
    promptWithMeta: tracked(
      model,
      async function (prompt, { maxTokens, temperature, signal, onTextChunk }) {
        contents.push(turn("user", prompt));
        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" +
            model +
            ":streamGenerateContent?alt=sse",
          {
            method: "POST",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": key,
            },
            signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: rules }] },
              contents,
              generationConfig: {
                temperature,
                topP: 0.9,
                maxOutputTokens: maxTokens + 4096,
              },
            }),
          },
        );
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw Error("Gemini request failed");
        }
        const tokens = {};
        let text = "",
          done = false,
          buffer = "";
        function line(s) {
          if (!s.startsWith("data:")) return;
          const data = JSON.parse(s.slice(5));
          const u = data.usageMetadata;
          if (u?.promptTokenCount != null) tokens.input = u.promptTokenCount;
          if (u?.totalTokenCount != null && tokens.input != null)
            tokens.output = Math.max(0, u.totalTokenCount - tokens.input);
          if (data.error || data.promptFeedback?.blockReason)
            throw Error("Unavailable response");
          const candidate = data.candidates?.[0];
          if (!candidate) return;
          if (candidate.finishReason && candidate.finishReason !== "STOP")
            throw Error("Incomplete response");
          for (const part of candidate.content?.parts || []) {
            if (part.thought || !part.text) continue;
            text += part.text;
            if (text.length > 12000) throw Error("Oversized response");
            onTextChunk?.(part.text);
          }
          if (candidate.finishReason === "STOP") done = true;
        }
        for await (const chunk of response.body.pipeThrough(
          new TextDecoderStream(),
        )) {
          const lines = (buffer + chunk).split("\n");
          buffer = lines.pop();
          for (const s of lines) line(s);
        }
        line(buffer);
        if (!done || !text.trim()) throw Error("Incomplete response");
        contents.push(turn("model", text));
        return { responseText: text, stopReason: "stop", tokens };
      },
    ),
  };
}
