import { topics } from "./topics.mjs";
import React, { useEffect, useState } from "react";
import { Button } from "./button";
import { Download, Search } from "lucide-react";

function csvField(value) {
  let text = String(value);
  if (/^\s*[=+@-]|^[\r\n\t]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

const names = { claude: "Claude", qwen: "Qwen", gemini: "Gemini" };
const keys = Object.keys(names);
function answers(row) {
  const source =
    row.model.includes("qwen3-235b") ? "original" : keys.find((k) => row.model.toLowerCase().includes(k)) || "original";
  return (
    row.review?.answers || {
      [source]: { answer: row.answer, original: true, model: row.model },
    }
  );
}

function Comparison({ row, models: direct, run, busy, local, router }) {
  const [optIn, setOptIn] = useState(false);
  const viaRouter = !!router && optIn;
  const models = viaRouter ? {...direct, gemini: router.gemini} : direct;
  const judge = viaRouter ? "OpenRouter · " + router.judge : models.claude;
  const [message, setMessage] = useState("");
  const [waiting, setWaiting] = useState(false);
  const replies = answers(row),
    scores = row.review?.scores || {};
  const missing = keys.filter((k) => models[k] && !replies[k]);
  const canRun =
    missing.length > 0 || (judge && (!Object.keys(scores).length || (viaRouter && row.review?.judge !== judge)));
  async function start(localOnly = false) {
    if (
      localOnly &&
      !window.confirm(
        "Run Qwen on this device and save its answer in the admin log? No external AI provider will be called.",
      )
    )
      return;
    const targets = missing.map((k) => viaRouter && k === "gemini" ? router.gemini + " via OpenRouter" : k === "qwen" && local ? "Qwen on this device" : names[k]).join(", ");
    if (
      !localOnly &&
      !window.confirm(
        (targets
          ? "Send " +
            (row.hasContext
              ? "the saved prompt, chart and conversation context"
              : "this question") +
            " to " +
            targets +
            "? "
          : "") +
          (judge
            ? (viaRouter ? judge + " (OpenAI)" : "Claude") + " will receive the available answers and context for scoring. "
            : "") +
          "New scores replace previous scores. Only proceed if authorized to share this text. API charges may apply.",
      )
    )
      return;
    setWaiting(true);
    setMessage("");
    try {
      const result = await run(row.id, local && !replies.qwen, localOnly, viaRouter);
      setMessage(result.errors.join(" "));
    } catch (e) {
      setMessage(e.message);
    } finally {
      setWaiting(false);
    }
  }
  return (
    <div className="compareBox">
      <small>
        {row.hasContext
          ? "Saved chart prompt and chat context"
          : "Older entry · Alternatives use the question alone. The original may have had extra context."}
      </small>
      {replies.original && <div className="compareCard">
        <b>{row.model} · Delivered</b>
        {scores.original && <p><strong>{scores.original.total}/100</strong> {scores.original.reason}</p>}
        <p className="whitespace-pre-wrap">{row.answer}</p>
      </div>}
      {router && (
        <label className="routerChoice">
          <input type="checkbox" checked={viaRouter} disabled={busy}
            onChange={e => setOptIn(e.target.checked)} />
          <span><b>Use OpenRouter for this review</b>
            <small>{!replies.gemini && router.gemini + " for Gemini · "}{router.judge} for scoring · Saved answers are reused. API charges may apply.</small>
          </span>
        </label>
      )}
      {keys.map((k) => {
        const a = replies[k],
          score = scores[k];
        return (
          <section className="compareCard" key={k}>
            <div className="between">
              <b>
                {names[k]}
                {a?.original ? " · Delivered" : ""}
              </b>
              <strong>
                {score
                  ? score.total + "/100"
                  : a
                    ? "Unscored"
                    : models[k]
                      ? "Ready"
                      : "Disconnected"}
              </strong>
            </div>
            {a && (
              <>
                <small>{a.model}</small>
                {score && (
                  <div className="scoreReason">
                    <meter
                      value={score.total}
                      min={0}
                      max={100}
                      aria-label={names[k] + " relevance"}
                    />
                    <small>
                      Direct {score.direct}/50 · Context {score.context}/30 ·
                      Focus {score.focus}/20
                    </small>
                    {score.reason}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{a.answer}</p>
              </>
            )}
          </section>
        );
      })}
      {row.review?.judge && (
        <small>
          Scored by {row.review.judge} with model names hidden. Relevance is an
          estimate, not a fact check.
        </small>
      )}
      {local && !replies.qwen && (
        <button className="link" disabled={busy} onClick={() => start(true)}>
          Run Qwen locally
        </button>
      )}
      {canRun &&
        (!local || missing.some((k) => k !== "qwen") || judge) && (
          <Button disabled={busy} onClick={() => start()}>
            {waiting
              ? "Comparing…"
              : missing.length
                ? "Compare answers"
                : "Score answers"}
          </Button>
        )}
      {message && <p role="alert">{message}</p>}
    </div>
  );
}

export function QaReview({ id, request, initial = "" }) {
  const [input, edit] = useState(initial),
    [filter, setFilter] = useState("");
  const [page, setPage] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [cursors, setCursors] = useState<number[]>([]);
  const [filters, choose] = useState({ outcome: "", topic: "" });
  const get = (search, before, bulk = false, selected = filters) =>
    request("beta", { id, action: "qa", search, before, bulk, ...selected });
  async function load(search, history: number[] = [], selected = filters) {
    setBusy(true);
    setError("");
    try {
      const result = await get(search, history.at(-1), false, selected);
      choose(selected);
      setFilter(search);
      setCursors(history);
      setPage(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load(initial);
  }, [id]);
  const runtime =
    React.useRef<Awaited<ReturnType<typeof import("./browserQwen").openQwen>>>(
      null,
    );
  const controller = React.useRef<AbortController>(null);
  const [status, report] = useState("");
  const [local, ready] = useState(false);
  function release() {
    controller.current?.abort();
    void runtime.current?.close();
    runtime.current = null;
  }
  useEffect(() => () => release(), [id]);
  async function loadFile(file: File) {
    if (busy || !file) return;
    setBusy(true);
    setError("");
    report("Opening local model…");
    const job = (controller.current = new AbortController());
    try {
      const { openQwen } = await import("./browserQwen");
      const engine = await openQwen(file, report, job.signal);
      if (job.signal.aborted) {
        await engine.close();
        return;
      }
      runtime.current = engine;
      ready(true);
    } catch (e) {
      setError(e.message);
    } finally {
      report("");
      setBusy(false);
    }
  }
  async function run(entry, useLocal, localOnly, viaRouter) {
    setBusy(true);
    try {
      if (useLocal) {
        const job = (controller.current = new AbortController());
        report("Running Qwen locally… Keep this tab open.");
        const { input } = await request("beta", {
          id,
          entry,
          action: "qwenInput",
          confirmed: true,
        });
        job.signal.throwIfAborted();
        const answer = await runtime.current.answer(input, job.signal);
        job.signal.throwIfAborted();
        const saved = await request("beta", {
          id,
          entry,
          action: "qwenSave",
          answer,
          confirmed: true,
        });
        setPage((p) => ({
          ...p,
          rows: p.rows.map((r) =>
            r.id === entry ? { ...r, review: saved.review } : r,
          ),
        }));
        if (localOnly) return saved;
        report("Comparing saved replies…");
      }
      const result = await request("beta", {
        id,
        action: "compare",
        viaRouter,
        entry,
        confirmed: true,
      });
      setPage((p) => ({
        ...p,
        rows: p.rows.map((r) =>
          r.id === entry ? { ...r, review: result.review } : r,
        ),
      }));
      return result;
    } finally {
      report("");
      setBusy(false);
    }
  }
  async function download() {
    setBusy(true);
    setError("");
    try {
      const fields = [
        "id",
        "date",
        "user",
        "question",
        "answer",
        "model",
        "elapsed",
        "status",
        "topic",
      ];
      const lines = [
        "\uFEFFID,Logged (UTC),User code,Question,Answer,Model,Response time (ms),Status,Topic,Context,Judge,Delivered relevance,Delivered reason,Claude model,Claude answer,Claude relevance,Claude reason,Qwen model,Qwen answer,Qwen relevance,Qwen reason,Gemini model,Gemini answer,Gemini relevance,Gemini reason\r\n",
      ];
      let cursor = null;
      do {
        const result = await get(filter, cursor, true);
        for (const row of result.rows)
          lines.push(
            [
              ...fields.map((f) => row[f]),
              row.hasContext ? "saved" : "question only",
              row.review?.judge || "",
              row.review?.scores?.[Object.keys(answers(row)).find(k => answers(row)[k].original)]?.total ?? "",
              row.review?.scores?.[Object.keys(answers(row)).find(k => answers(row)[k].original)]?.reason ?? "",
              ...keys.flatMap((k) => {
                const a = answers(row)[k],
                  score = row.review?.scores?.[k];
                return [
                  a?.model || "",
                  a?.answer || "",
                  score?.total ?? "",
                  score?.reason || "",
                ];
              }),
            ]
              .map(csvField)
              .join(",") + "\r\n",
          );
        cursor = result.next;
      } while (cursor);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob(lines, { type: "text/csv;charset=utf-8" }),
      );
      link.download =
        "loona-qa-" + new Date().toISOString().slice(0, 10) + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="qaReview">
      <p>
        Compare answers on demand. No user credits are spent. Submitted Ask
        Loona conversations from the last 90 days. Messages may contain personal
        details. Keep exports private and delete them after review.
      </p>
      <section className="localQwen">
        <b>
          Qwen3-4B · {local ? "Ready on this device" : "Run in your browser"}
        </b>
        {!window.crossOriginIsolated ? (
          <p>
            <a className="link" href="/admin">
              Open the dedicated admin page
            </a>{" "}
            to load Qwen.
          </p>
        ) : local ? (
          <>
            <p>
              Questions run on this device. Results are saved in the admin log.
              Cloud scoring is optional.
            </p>
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                release();
                ready(false);
              }}
            >
              Unload model
            </button>
          </>
        ) : (
          <>
            <p>
              Use desktop Chrome with 8 GB RAM or more.{" "}
              <a
                className="link"
                href="https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf?download=true"
                target="_blank"
                rel="noreferrer"
              >
                Download the 2.5 GB model
              </a>{" "}
              once, then choose it each session. The file stays on your device.
            </p>
            <label>
              Choose Qwen file
              <input
                type="file"
                accept=".gguf"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void loadFile(file);
                }}
              />
            </label>
          </>
        )}
        {status && <small role="status">{status}</small>}
      </section>
      <div className="logFilters">
        <select
          aria-label="Filter by topic"
          value={filters.topic}
          disabled={busy}
          onChange={(e) =>
            load(filter, [], { ...filters, topic: e.target.value })
          }
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Filter by outcome"
          value={filters.outcome}
          disabled={busy}
          onChange={(e) =>
            load(filter, [], { ...filters, outcome: e.target.value })
          }
        >
          <option value="">All outcomes</option>
          {[
            "answered",
            "failed",
            "declined",
            "cancelled",
            "interrupted",
            "pending",
          ].map((t) => (
            <option key={t} value={t}>
              {t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(input.trim());
        }}
      >
        <input
          type="search"
          aria-label="Search questions and answers"
          placeholder="Question, answer or user ID"
          maxLength={150}
          value={input}
          onChange={(e) => edit(e.target.value)}
        />
        <Button aria-label="Search log" disabled={busy}>
          <Search size={18} />
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {busy && !status && <small role="status">Loading…</small>}
      {page && (
        <>
          <div className="between">
            <b>
              {page.total} {page.total === 1 ? "exchange" : "exchanges"}
            </b>
            <button
              className="link"
              disabled={busy || !page.total}
              onClick={download}
            >
              <Download size={15} /> Export CSV
            </button>
          </div>
          {filter && (
            <button
              className="link"
              onClick={() => {
                edit("");
                void load("");
              }}
              disabled={busy}
            >
              Clear filter “{filter}”
            </button>
          )}
          {!page.total && (
            <p>
              {filter
                ? "No matches. Try another search."
                : "New questions and answers will appear here."}
            </p>
          )}
          <small>
            {page.router ? "OpenRouter available · " : "OpenRouter off · "}
            {keys
              .map((k) =>
                local && k === "qwen"
                  ? "Qwen local"
                  : names[k] + (k === "gemini" && page.router && !page.models[k] ? " via OpenRouter" :
                    (page.models[k] ? " configured" : " disconnected")),
              )
              .join(" · ")}
          </small>
          {page.rows.map((row) => (
            <article key={row.id}>
              <small>
                {new Date(row.date).toLocaleString()} · User ID {row.user} ·{" "}
                {row.topic}
              </small>
              <details>
                <summary>{row.question}</summary>
                {row.status !== "answered" ? (
                  <p>
                    {row.status === "pending"
                      ? "Waiting for a reply. Refresh the log shortly."
                      : "No answer was delivered."}
                  </p>
                ) : (
                  <Comparison
                    router={page.router}
                    row={row}
                    local={local}
                    models={
                      local ? { ...page.models, qwen: "local" } : page.models
                    }
                    run={run}
                    busy={busy}
                  />
                )}
              </details>
              {row.review && (
                <div className="scoreStrip">
                  {row.review.scores.original && <span>Delivered {row.review.scores.original.total}</span>}
                  {keys.map((k) => (
                    <span key={k}>
                      {names[k]} {row.review.scores[k]?.total ?? "—"}
                    </span>
                  ))}
                </div>
              )}
              <small>
                {row.model} · {row.status} · {(row.elapsed / 1000).toFixed(1)} s
              </small>
            </article>
          ))}
          <div className="between">
            <button
              disabled={busy || !cursors.length}
              className="link"
              onClick={() => load(filter, cursors.slice(0, -1))}
            >
              Newer
            </button>
            <button
              disabled={busy || !page.next}
              className="link"
              onClick={() => load(filter, [...cursors, page.next])}
            >
              Older
            </button>
          </div>
        </>
      )}
    </section>
  );
}
