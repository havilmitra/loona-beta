import { Wllama } from "@wllama/wllama";
import { createSHA256 } from "hash-wasm";
// @ts-ignore Vite emits the runtime as a same-origin asset.
import wasm from "@wllama/wllama/esm/wasm/wllama.wasm?url";

const digest =
  "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597";
const quiet = () => {};
export async function openQwen(
  file: File,
  status: (text: string) => void,
  signal: AbortSignal,
) {
  if (file.size !== 2497281120)
    throw Error("Choose the linked Qwen3-4B Q4_K_M GGUF file.");
  const hash = await createSHA256();
  const step = 16 * 1024 * 1024;
  for (let i = 0; i < file.size; i += step) {
    signal.throwIfAborted();
    hash.update(new Uint8Array(await file.slice(i, i + step).arrayBuffer()));
    status(
      "Checking file · " +
        Math.floor((100 * Math.min(i + step, file.size)) / file.size) +
        "%",
    );
  }
  if (hash.digest() !== digest)
    throw Error("File verification failed. Download the linked model again.");
  status("Loading Qwen into memory…");
  const runtime = new Wllama(
    { default: wasm },
    {
      suppressNativeLog: true,
      logger: { debug: quiet, log: quiet, warn: quiet, error: quiet },
    },
  );
  const close = () => runtime.exit().catch(quiet);
  try {
    await runtime.loadModel([file], {
      n_ctx: 8192,
      n_threads: Math.min(navigator.hardwareConcurrency || 2, 4),
      n_gpu_layers: 0,
    });
    signal.throwIfAborted();
  } catch {
    await close();
    throw Error(
      "Qwen could not load. Try desktop Chrome with at least 8 GB of RAM.",
    );
  }
  return {
    close,
    async answer({ rules, history, prompt }, abortSignal: AbortSignal) {
      const messages = [
        { role: "system", content: rules },
        ...history.map((m) =>
          m.type === "user"
            ? { role: "user", content: m.text }
            : { role: "assistant", content: m.response.join("") },
        ),
        { role: "user", content: prompt },
      ];
      const result = await runtime.createChatCompletion({
        messages,
        temperature: 0.65,
        top_p: 0.9,
        max_tokens: 2048,
        cache_prompt: false,
        abortSignal,
        stream: false,
      });
      const choice = result.choices[0];
      const text = choice?.message?.content?.trim();
      if (choice?.finish_reason !== "stop" || !text || text.length > 12000)
        throw Error("Qwen returned an incomplete answer. Nothing was saved.");
      return text;
    },
  };
}
