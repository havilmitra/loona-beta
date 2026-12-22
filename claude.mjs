import { tracked } from "./analytics.mjs";
export const model = "claude-sonnet-5-6";
const key = process.env.ANTHROPIC_API_KEY?.trim();

export function claudeSession(system, history) {
  const messages = history.map((m) =>
    m.type === "user"
      ? { role: "user", content: m.text }
      : { role: "assistant", content: m.response.join("") },
  );
  return {
    promptWithMeta: tracked(
      model,
      async function (prompt, { maxTokens, signal, onTextChunk }) {
        messages.push({ role: "user", content: prompt });
        const response = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          redirect: "error",
          headers: {
            "content-type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
          body: JSON.stringify({
            model,
            system,
            messages,
            stream: true,
            // Allow room for adaptive thinking alongside the visible answer.
            max_tokens: maxTokens + 4096,
            output_config: { effort: maxTokens >= 2048 ? "high" : "medium" },
          }),
        });
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw Error("Anthropic HTTP " + response.status);
        }
        const tokens = {};
        let text = "",
          buffer = "",
          reason,
          done = false;
        function readLine(line) {
          if (!line.startsWith("data:")) return;
          const event = JSON.parse(line.slice(5));
          const u = event.message?.usage ?? event.usage;
          if (u?.input_tokens != null) tokens.input = u.input_tokens;
          if (u?.output_tokens != null) tokens.output = u.output_tokens;
          if (event.type === "error") throw Error("Anthropic stream error");
          if (event.type === "message_delta" && event.delta?.stop_reason)
            reason = event.delta.stop_reason;
          if (event.type === "message_stop") done = true;
          if (
            event.type !== "content_block_delta" ||
            event.delta?.type !== "text_delta"
          )
            return;
          const delta = event.delta.text;
          if (typeof delta !== "string") throw Error("Invalid text");
          text += delta;
          if (text.length > 12000) throw Error("Oversized response");
          onTextChunk?.(delta);
        }
        for await (const chunk of response.body.pipeThrough(
          new TextDecoderStream(),
        )) {
          const lines = (buffer + chunk).split("\n");
          buffer = lines.pop();
          for (const line of lines) readLine(line);
        }
        readLine(buffer);
        if (!done || reason !== "end_turn" || !text.trim())
          throw Error("Incomplete response");
        messages.push({ role: "assistant", content: text });
        return { responseText: text, stopReason: "stop", tokens };
      },
    ),
  };
}
