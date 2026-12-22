import React, { useEffect, useState } from "react";
import { Button } from "./button";
import { Download, Search } from "lucide-react";

function csvField(value) {
  let text = String(value);
  if (/^\s*[=+@-]|^[\r\n\t]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function QaReview({ id, request }) {
  const [input, edit] = useState(""),
    [filter, setFilter] = useState("");
  const [page, setPage] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [cursors, setCursors] = useState<number[]>([]);
  const get = (search, before, bulk = false) =>
    request("beta", { id, action: "qa", search, before, bulk });
  async function load(search, history: number[] = []) {
    setBusy(true);
    setError("");
    try {
      const result = await get(search, history.at(-1));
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
    void load("");
  }, [id]);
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
      ];
      const lines = [
        "\uFEFFID,Answered (UTC),User code,Question,Answer,Model,Response time (ms)\r\n",
      ];
      let cursor = null;
      do {
        const result = await get(filter, cursor, true);
        for (const row of result.rows)
          lines.push(fields.map((f) => csvField(row[f])).join(",") + "\r\n");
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
        Completed Ask Loona conversations from the last 90 days. Messages may
        contain personal details. Keep exports private and delete them after
        review.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(input.trim());
        }}
      >
        <input
          type="search"
          aria-label="Search questions and answers"
          placeholder="Search questions and answers"
          maxLength={150}
          value={input}
          onChange={(e) => edit(e.target.value)}
        />
        <Button aria-label="Search log" disabled={busy}>
          <Search size={18} />
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {busy && <small role="status">Loading…</small>}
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
          {page.rows.map((row) => (
            <article key={row.id}>
              <small>
                {new Date(row.date).toLocaleString()} · {row.user}
              </small>
              <details>
                <summary>{row.question}</summary>
                <p className="whitespace-pre-wrap">{row.answer}</p>
              </details>
              <small>
                {row.model} · {(row.elapsed / 1000).toFixed(1)} s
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
