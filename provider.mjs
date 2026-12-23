import {qwenModel,qwenSession,router} from "./openrouter.mjs";
import * as claude from "./claude.mjs";
import * as gemini from "./gemini.mjs";

const env = process.env;
// Docker's live setting supersedes the previous Railway LOONA_AI setting.
const mode = env.LOONA_LIVE_AI || env.LOONA_AI;
const useRouter = mode === "qwen235";
const useClaude = !useRouter && (mode === "claude" ||
  (mode !== "qwen" && mode !== "gemini" && !!env.ANTHROPIC_API_KEY?.trim()));
const useGemini = !useClaude && ["auto", "gemini"].includes(mode);
export const hosted = useRouter || useClaude || useGemini;
export const model = useRouter ? qwenModel : useClaude ? claude.model :
  useGemini ? gemini.model : "Qwen3-4B-Instruct-2507";
export const sessionFor = useRouter ? qwenSession : useClaude ? claude.claudeSession : gemini.geminiSession;
export const provider = useRouter ? "openrouter" : useClaude ? "claude" : useGemini ? "gemini" : "local";
if (useRouter && !router) throw Error("Set OPENROUTER_API_KEY on the server.");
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
