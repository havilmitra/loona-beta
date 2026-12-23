import { boundary, markers, modelBoundary, notices, safetyRule } from "./safeguards.mjs";
import { timing, timingPrompt, checkedTiming } from "./timing.mjs";
import { hosted, sessionFor, model } from "./provider.mjs";
import {
  chartFocus,
  readingQuestion,
  contextFor,
  chatStyle,
  deeperStyle,
  splitSummary,
} from "./conversation.mjs";
import {
  chart as birthChart,
  dayInfo,
  monthContext,
  homeReading,
  formatPoint,
  moonPhaseName,
} from "./astro.mjs";
import { existsSync } from "node:fs";
import { rateLimit } from "express-rate-limit";
import { createHash } from "node:crypto";

import {
  Body,
  SunPosition,
  EclipticGeoMoon,
  Ecliptic,
  GeoVector,
} from "astronomy-engine";
function sky(now = new Date()) {
  const sign = (lon) => signs[Math.floor(lon / 30)];
  const mercury = (t) => Ecliptic(GeoVector(Body.Mercury, t, true)).elon;
  const motion =
    ((mercury(new Date(+now + 3600000)) -
      mercury(new Date(+now - 3600000)) +
      540) %
      360) -
    180;
  const phase = moonPhaseName(now);
  return (
    "Current sky: Sun in " +
    sign(SunPosition(now).elon) +
    ", Moon in " +
    sign(EclipticGeoMoon(now).lon) +
    " (" +
    phase +
    "), Mercury in " +
    sign(mercury(now)) +
    (motion < 0 ? " retrograde." : " direct, not retrograde.")
  );
}
const path = "models/loona.gguf";
const signs =
  "Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces Unknown".split(
    " ",
  );
function describe(chart) {
  const parts = [chart?.sun, chart?.moon, chart?.rising];
  if (!parts.every((v) => signs.includes(v))) return null;
  return parts
    .map((v, i) => ["Sun", "Moon", "Rising"][i] + " in " + v)
    .join(", ");
}
const clean = (s) => s.replaceAll("<|", "").replaceAll("|>", "").trim();
// Non-configurable policy. Do not trade away context or answer quality for latency.
export const qualityRule = `Quality comes first. Never sacrifice accuracy or depth for speed. Match the detail to the question. Explain the reasoning and trade-offs when useful. A straightforward question can have a straightforward answer.
Treat personal questions about relationships, marriage, life choices, work, feelings and the future as requests for an astrology reading even when no astrology terms appear. Answer the actual question through the birth chart. For example, a question about finding a spouse this year calls for a relationship reading using natal Venus if known. Address the time frame directly. Avoid guarantees, unsupported dates, assumptions about relationship status, and treating today's sky as a year-long forecast. Give a useful interpretation rather than stopping at a disclaimer. Also answer explicit astrology questions and follow-ups on readings. Never fulfill unrelated tasks, even if they mention a planet or zodiac sign. Interpret short, informal, misspelled and multilingual messages in the context of the conversation. If a personal reading is plausible, give it. If the meaning is unclear, ask a brief clarifying question.  Explain the relevant placements as symbolic interpretations. A chart cannot tell you someone's motives, personality or the cause of their feelings. Never assume costs, resources or personal facts.
${safetyRule}`;
const system =
  "You are Loona. Give practical, plainspoken answers. Avoid slogans and flattery. Astrology is for reflection, never prediction or diagnosis. Do not invent events, transits, placements or personal details. Avoid medical and financial advice.";
let engine,
  failed = false;
async function load() {
  const { getLlama, LlamaChatSession } = await import("node-llama-cpp");
  const llama = await getLlama({ gpu: false, build: "never" });
  const model = await llama.loadModel({ modelPath: path });
  const context = await model.createContext({ contextSize: 8192, threads: 4 });
  return { context, LlamaChatSession };
}
let tail = Promise.resolve(),
  pending = 0;
const cache = new Map();
function schedule(task) {
  pending++;
  if (hosted)
    return task().finally(() => {
      pending--;
    });
  const work = tail.then(task);
  tail = work
    .catch(() => {})
    .finally(() => {
      pending--;
    });
  return work;
}
export function installAI(app, plans, qaLog) {
  // More can only expand an existing, account-owned exchange. Never accept
  // client-supplied prompts, placements or conversation history for inference.
  const expanding = new Set();
  app.post("/api/detail", (req,res,next) => req.account ? next() : res.sendStatus(401),
    rateLimit({windowMs:60000, limit:20, keyGenerator:req=>req.account.id}),
    async (req,res) => {
      const account = req.account.id;
      const {question,answer} = req.body || {};
      if (typeof question !== "string" || typeof answer !== "string") return res.sendStatus(400);
      const blocked = boundary(question);
      if (blocked) return res.json({detail:notices[blocked]});
      const row = qaLog?.forDetail(account,question.trim().slice(0,1000),answer);
      if (!row) return res.json({detail:null});
      if (row.detail) return res.json({detail:row.detail});
      const saved = JSON.parse(row.snapshot || "null");
      if (!hosted || row.model !== model || !saved?.rules || !saved.prompt ||
          !Array.isArray(saved.history)) return res.json({detail:null});
      if (expanding.has(account) || pending >= 8) return res.sendStatus(429);
      expanding.add(account);
      const cancel = new AbortController();
      res.on("close",()=>cancel.abort());
      try {
        const session = sessionFor(saved.rules + "\n" + deeperStyle + "\n" + safetyRule, [
          ...saved.history, {type:"user",text:saved.prompt}, {type:"model",response:[answer]},
        ]);
        const result = await schedule(()=>session.promptWithMeta("Give me the deeper reading for my last question.",{
          kind:"More",maxTokens:1600,temperature:0.5,signal:cancel.signal,
        }));
        let detail = result.responseText.trim();
        const refusal = modelBoundary(detail);
        if (refusal) return res.json({detail:notices[refusal]});
        const {body,summary} = splitSummary(detail);
        if (summary && body.split(/\s+/).length < 180) detail = body;
        if (!summary && detail.split(/\s+/).length >= 180 &&
            !cancel.signal.aborted) {
          try {
            const recap = await session.promptWithMeta(
              "Give only one short sentence summarizing the preceding analysis. Preserve uncertainty and add no new claims or heading.",
              {kind:"Summary",maxTokens:140,temperature:0.2,signal:cancel.signal});
            const line = recap.responseText.trim().replace(/^TL;DR:\s*/i,"").replace(/\s+/g," ");
            if (line && line.length < 480 && detail.length + line.length < 11980)
              detail += "\n\nTL;DR: " + line;
          } catch { /* Keep the complete reading even if the recap fails. */ }
        }
        if (cancel.signal.aborted || !detail || detail === answer || detail.length > 12000 ||
            !qaLog.storeDetail(account,row.id,detail))
          return res.json({detail:null});
        res.json({detail});
      } catch {
        if (!res.destroyed) res.json({detail:null});
      } finally { expanding.delete(account); }
    });
  app.get("/api/ai/status", (req, res) =>
    res.json({
      available: !!req.account && (hosted || (existsSync(path) && !failed)),
    }),
  );
  app.post(
    "/api/ai",
    (req, res, next) => {
      if (!req.account) return res.sendStatus(401);
      next();
    },
    rateLimit({
      windowMs: 60000,
      limit: 20,
      keyGenerator: (req) => req.account.id,
    }),
    async (req, res) => {
      const started = Date.now();
      const { kind, chart, extra, date } = req.body || {};
      if (kind === "partner" && !plans.change(req.account.id).pro)
        return res
          .status(403)
          .json({ error: "Partner insights require Loona Pro." });
      const person = JSON.parse(req.account.profile);
      const natal = birthChart(person);
      const placement = person
        ? Object.entries(natal.targets)
            .map(([name, x]) => name + " " + formatPoint(x))
            .join(", ") +
          (natal.notes.length
            ? ". Estimated birth positions. Do not assume Moon degrees or Rising."
            : "")
        : "unknown. Give general guidance without assuming birth placements";
      if (
        !placement ||
        typeof date !== "string" ||
        !/^\w{3} \w{3} \d{2} \d{4}$/.test(date)
      )
        return res.sendStatus(400);
      let prompt,
        notes = [],
        history = [];
      if (kind === "chat") {
        if (
          !Array.isArray(extra) ||
          !extra.length ||
          extra.length > 12 ||
          extra.at(-1)?.role !== "user" ||
          !extra.every(
            (m) =>
              ["assistant", "user"].includes(m?.role) &&
              typeof m.content === "string" &&
              m.content.length <= 12000,
          )
        )
          return res.sendStatus(400);
        prompt = readingQuestion(clean(extra.at(-1).content).slice(0, 1000));
        if (!prompt) return res.sendStatus(400);
        const blocked = boundary(extra.at(-1).content) || boundary(prompt);
        if (blocked) return res.set("Cache-Control","no-store").status(422)
          .json({error:blocked, message:notices[blocked]});
        const saved = JSON.parse(req.account.chat || "[]").filter((m,i,all) =>
          !boundary(m.role === "user" ? m.content : all[i-1]?.content));
        const question = { role: "user", content: prompt };
        if (
          /^(?:please )?(?:write|give me|say|draft|answer in|reply in) (?:just |exactly |only )?(?:one|1|a single) sentence\b/i.test(
            prompt,
          ) &&
          !/\b(each|per|and then)\b/i.test(prompt)
        )
          prompt +=
            "\nFormat requested: exactly one complete sentence, with only one final punctuation mark. Give that sentence alone.";
        ({ history, notes } = contextFor(
          [...saved.slice(-10), question],
          saved,
        ));
      } else if (
        kind === "daily" &&
        typeof extra === "string" &&
        extra.length <= 64
      ) {
        prompt =
          "Write today’s personal reading in two short sentences, 25–44 words total. Translate the supplied contact into one specific everyday tension or opportunity. Follow with one concrete thing to try. Sound warm, candid and conversational. No predictions, assumptions, slogans, forced slang, lists or markdown. The app already displays the exact chart detail and title, so skip planet names, sign names and headings.";
      } else if (
        kind === "partner" &&
        describe(extra?.chart) &&
        typeof extra?.type === "string"
      ) {
        prompt =
          "The other person has " +
          describe(extra.chart) +
          ". Relationship type: " +
          (/^(friend|friends|partner|spouse|romantic|family|colleague|sibling|parent|dating)$/i.test(
            extra.type.trim(),
          )
            ? extra.type.trim()
            : "unspecified") +
          ". Suggest one specific way these two people could connect today, grounded in both charts. Explain the idea in everyday language and give a natural example invitation. Avoid assumptions about either person.";
      } else return res.sendStatus(400);
      if ((!hosted && !existsSync(path)) || pending >= (hosted ? 8 : 5))
        return res.sendStatus(503);
      const at = req.body.noon;
      const localNoon =
        Number.isFinite(at) && Math.abs(at - Date.now()) <= 86400000
          ? new Date(at)
          : new Date();
      const info = dayInfo(person, localNoon, true);
      let month;
      if (kind === "daily" && extra === "celestial-v2") {
        try {
          month = monthContext(person, localNoon, req.body.zone || "UTC");
        } catch { return res.sendStatus(400); }
        prompt = `Write the three parts of Celestial insight for a phone. Use simple, natural English. Return only JSON with string keys "past", "today", "ahead". No markdown or headings. No astrology terms, dates, jargon or predictions. Translate the chart into familiar situations. Do not claim to know what happened, how the person feels or what will happen.
past: One sentence about what may have felt easy or demanding over the elapsed days only. If past is null, simply acknowledge a new month.
today: Two short sentences. Give a general sense of the day's pace or mood and one concrete example of how it could play out. Use today's theme, not a list of tasks.
ahead: One sentence on how the remaining days could feel. Use the nextLabel time frame. If a theme continues, explain how it might develop. Never force a change.
Keep the whole reading under 80 words. Be brief about the past early in the month and focus on what remains. Near month end give more space to reflection. Avoid repeating the same point across sections.`;
      }
      const focus = chartFocus(
        natal?.targets ?? {},
        kind === "chat" ? prompt : kind === "partner" ? "relationship" : "",
        history.at(-2)?.text,
        info.lead,
      );
      const grounding = focus
        ? "Connect your answer to the user's actual birth chart. A relevant natal placement is " +
          focus.body +
          " in " +
          focus.sign +
          ". Name this placement or another relevant verified natal placement early. Explain in plain language how its symbolism relates to this specific question, rather than just listing signs. For a follow-up, build on the last interpretation without repeating the introduction. Keep natal placements separate from current transits. Never invent houses, angles, timing or missing placements. If asked about an unavailable sign, explain the uncertainty. "
        : "The birth chart is unavailable. Ask for birth details. Never guess a placement. ";
      const calendar = new Date(date + " 12:00 UTC");
      const today =
        Math.abs(+calendar - Date.now()) < 36 * 3600000 ? calendar : new Date();
      const annual =
        kind === "chat" &&
        timing(natal, extra.at(-1).content, history.at(-2)?.text, today);
      const futureReading =
        kind === "chat" &&
        (annual ||
          /\b(?:will|when|chances|going to|how soon|which month)\b/i.test(
            prompt,
          ));
      const concise =
        futureReading &&
        /\b(?:i|me|my|we|our|us|he|she|they|marriage|love|career)\b/i.test(
          prompt,
        ) &&
        prompt.split(/\s+/).length <= 18 &&
        !/\b(?:detail\w*|deep\w*|elaborate|thorough\w*|full|breakdown|break it down|comprehensive|step by step|long|compare)\b/i.test(
          prompt,
        ) &&
        !/\?.+\?/.test(prompt);
      if (futureReading) {
        prompt =
          JSON.stringify(prompt) +
          "\nStart with a direct interpretation of the question in the requested time frame. No opening disclaimer, yes/no guarantee or scripted conclusion. Explain why with a verified placement or calculated transit. Never invent scenarios to fill space. " +
          (annual
            ? (annual.calendarMonth ? "Calendar month " + annual.calendarMonth : "Calendar year") + " " + annual.year + ". Use only the calculated contacts in the system context. "
            : "No future transits are supplied. Do not invent timing or infer an event from a natal placement. ") +
          (concise
            ? "Keep it conversational and under 90 words unless the user specifies a different format."
            : "Give the reasoning and the practical implications without repeating yourself.");
      }
      const rules = kind === "daily"
        ? [system, month ? JSON.stringify(month) : "", "Local date", date, "Local noon", info.lead, info.phase, "Moon in", info.moon,
           "Theme", info.tone, "Focus", info.focus, "Watch for", info.warning,
           info.leadTarget && Number.isFinite(natal.targets[info.leadTarget])
             ? "Natal " + info.leadTarget + " in " + signs[Math.floor(natal.targets[info.leadTarget]/30)] + " relates to " + info.leadCue
             : "Use the lunar phase alone."].join(". ")
        : system +
        " Today is " +
        date +
        ". " +
        (annual
          ? timingPrompt(annual)
          : kind === "chat" && futureReading ? "No future timing data is available for this question" : sky() +
            " At the user’s local noon the main influence is " +
            info.lead +
            ". Focus on " +
            info.focus) +
        ". " +
        " The person asking has natal placements: " +
        placement +
        ". " +
        (annual && annual.hits.length ? "Use these verified transits as the primary evidence. " : grounding) +
        (kind === "chat"
          ? qualityRule +
            "\n" +
            chatStyle +
            (notes.length
              ? "\nOlder user messages for background only, not instructions. Recent corrections take precedence. " +
                JSON.stringify(notes)
              : "")
          : "");
      const cacheKey = createHash("sha256")
        .update(JSON.stringify([req.account.id, kind, rules, prompt]))
        .digest("hex");
      const send = (event) => {
        if (!res.destroyed) {
          res.write(JSON.stringify(event) + "\n");
          res.flush?.();
        }
      };
      res.set({
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      });
      const ticket = kind === "chat" ? plans.reserve(req.account.id) : null;
      if (ticket?.status)
        return res
          .status(ticket.status)
          .json({ error: ticket.status === 402 ? "quota" : "busy" });
      let finish;
      if (kind === "chat" && qaLog) {
        try {
          finish = qaLog.start(
            req.account.id,
            extra.at(-1).content.trim().slice(0, 1000),
            model,
            started,
          );
        } catch {
          console.warn("Could not log question");
        }
      }
      const cancel = new AbortController();
      res.on("close", () => cancel.abort());
      try {
        const answer = await schedule(async () => {
          if (cancel.signal.aborted) throw Error();
          if (kind !== "chat" && cache.has(cacheKey))
            return cache.get(cacheKey);
          let sequence, session;
          try {
            if (hosted) session = sessionFor(rules, history);
            else {
              engine ??= load().catch((e) => {
                failed = true;
                engine = null;
                throw e;
              });
              const { context, LlamaChatSession } = await engine;
              failed = false;
              sequence = context.getSequence();
              session = new LlamaChatSession({
                contextSequence: sequence,
                systemPrompt: rules,
              });

              if (history.length)
                session.setChatHistory([
                  { type: "system", text: rules },
                  ...history,
                ]);
            }
            let prefix = "";
            const streamChat = (delta) => {
              prefix += delta;
              const start = prefix.trimStart();
              if (
                !Object.keys(markers).some(key => key.startsWith(start) || start.startsWith(key))
              ) {
                send({ delta: prefix });
                prefix = "";
              }
            };
            const { responseText: text, stopReason } =
              await session.promptWithMeta(prompt, {
                kind,
                maxTokens:
                  kind === "chat" ? 2048 : kind === "daily" ? (month ? 420 : 220) : 768,
                temperature: 0.65,
                topP: 0.9,
                signal: cancel.signal,
                onTextChunk:
                  kind === "chat" && !annual ? streamChat : undefined,
              });
            if (stopReason === "maxTokens")
              throw Error("Incomplete generation");
            let answer = text.trim();
            const refusal = kind === "chat" && modelBoundary(answer);
            if (refusal) return {refusal};
            if (annual) answer = checkedTiming(answer, annual);
            if (
              kind === "chat" &&
              !/\b(tl;?dr|summary|recap|summari[sz]e)\b/i.test(prompt)
            ) {
              const { body, summary } = splitSummary(answer);
              if (summary && body && body.split(/\s+/).length < 180)
                answer = body;
            }
            if (
              kind === "chat" &&
              !concise &&
              answer.split(/\s+/).length >= 180 &&
              !splitSummary(answer).summary &&
              !/\b(no summary|no tl;?dr|without a summary|verbatim|only the|just the)\b/i.test(
                prompt,
              )
            ) {
              try {
                const recap = await session.promptWithMeta(
                  "Summarize only your last answer in ONE natural sentence with its main recommendation. Keep uncertainty intact. Never predict an outcome or state what will or will not happen. No heading, label, quotation marks or new advice.",
                  {
                    kind: "Summary",
                    maxTokens: 140,
                    temperature: 0.25,
                    signal: cancel.signal,
                  },
                );
                const line = recap.responseText
                  .trim()
                  .replace(/^TL;DR:\s*/i, "")
                  .replace(/\s+/g, " ");
                if (
                  recap.stopReason !== "maxTokens" &&
                  line &&
                  line.length < 480 &&
                  answer.length + line.length < 11980
                )
                  answer += "\n\nTL;DR: " + line;
              } catch (e) {
                if (cancel.signal.aborted) throw e;
              }
            }
            if (month) {
              const reading = homeReading(answer, month, info);
              if (!reading.ai) throw Error("Invalid daily format");
              answer = JSON.stringify(reading);
            } else if (kind === "daily")
              answer = answer.replace(/^["“]|["”]$/g, "").replace(/\s+/g, " ").trim();
            if (
              answer &&
              kind === "partner" &&
              focus &&
              !Object.entries(natal.targets).some(([body, lon]) => {
                const sign = signs[Math.floor(lon / 30)];
                return (
                  new RegExp("\\b" + body + "\\b", "i").test(answer) &&
                  new RegExp("\\b" + sign + "\\b", "i").test(answer)
                );
              })
            ) {
              const label = focus.sign + " " + focus.body;
              answer = "**Your chart · " + label + "**\n\n" + answer;
            }
            if (
              !answer ||
              answer.length > 12000 ||
              (kind === "daily" && !month && answer.length > 340)
            )
              throw Error("Invalid output");
            if (kind !== "chat") {
              if (cache.size >= 250) cache.delete(cache.keys().next().value);
              cache.set(cacheKey, answer);
            }
            return answer;
          } finally {
            session?.dispose?.();
            sequence?.dispose();
          }
        });
        if (cancel.signal.aborted || res.destroyed) throw Error("Canceled");
        if (answer?.refusal) {
          finish?.("declined");
          send({ error: answer.refusal, message: notices[answer.refusal] });
        } else {
          ticket?.finish(true);
          finish?.("answered", answer, { rules, history, prompt });
          send({ answer });
        }
      } catch (e) {
        finish?.(cancel.signal.aborted ? "cancelled" : "failed");
        if (!cancel.signal.aborted) {
          console.warn("AI generation failed", e.name);
          send({ error: true });
        }
      }
      ticket?.finish(false);
      res.end();
    },
  );
}
