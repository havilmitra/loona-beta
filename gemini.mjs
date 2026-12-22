export const hosted = process.env.LOONA_AI === "gemini";
export const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const key = process.env.GEMINI_API_KEY?.trim();
if (hosted && (!key || !/^gemini-[a-z0-9.-]+$/.test(model)))
  throw Error("Set GEMINI_API_KEY and a valid GEMINI_MODEL on the server.");
if (
  process.env.RAILWAY_PROJECT_ID &&
  (!hosted ||
    !process.env.RAILWAY_VOLUME_MOUNT_PATH ||
    process.env.LOONA_DATA !== process.env.RAILWAY_VOLUME_MOUNT_PATH)
)
  throw Error(
    "Railway needs Gemini and a persistent volume mounted at LOONA_DATA.",
  );

const turn = (role, text) => ({ role, parts: [{ text }] });
export function geminiSession(rules, history) {
  const contents = history.map((m) =>
    turn(m.type, m.type === "user" ? m.text : m.response.join("")),
  );
  return {
    async promptWithMeta(
      prompt,
      { maxTokens, temperature, signal, onTextChunk },
    ) {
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
      let text = "",
        done = false,
        buffer = "";
      function line(s) {
        if (!s.startsWith("data:")) return;
        const data = JSON.parse(s.slice(5));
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
      return { responseText: text, stopReason: "stop" };
    },
  };
}
