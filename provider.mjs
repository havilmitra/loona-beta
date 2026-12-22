import * as claude from "./claude.mjs";
import * as gemini from "./gemini.mjs";

const env = process.env;
// Existing Railway installations stay online during key provisioning.
// Select once at startup. No per-plan routing or cross-provider retries.
const useClaude =
  env.LOONA_AI === "claude" ||
  (env.LOONA_AI !== "qwen" && !!env.ANTHROPIC_API_KEY?.trim());
const useGemini = !useClaude && ["auto", "gemini"].includes(env.LOONA_AI);
export const hosted = useClaude || useGemini;
export const model = useClaude
  ? claude.model
  : useGemini
    ? gemini.model
    : "Qwen3-4B-Instruct-2507";
export const sessionFor = useClaude
  ? claude.claudeSession
  : gemini.geminiSession;
export const provider = useClaude ? "claude" : useGemini ? "gemini" : "local";
if (useClaude && !env.ANTHROPIC_API_KEY?.trim())
  throw Error("Set ANTHROPIC_API_KEY on the server.");
if (
  useGemini &&
  (!env.GEMINI_API_KEY?.trim() || !/^gemini-[a-z0-9.-]+$/.test(model))
)
  throw Error("Set ANTHROPIC_API_KEY or configure the legacy Gemini service.");
if (
  env.RAILWAY_PROJECT_ID &&
  (!hosted ||
    !env.RAILWAY_VOLUME_MOUNT_PATH ||
    env.LOONA_DATA !== env.RAILWAY_VOLUME_MOUNT_PATH)
)
  throw Error(
    "Railway needs a hosted model and a persistent volume at LOONA_DATA.",
  );
