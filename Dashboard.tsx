import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  LayoutDashboard,
  Users,
  MessagesSquare,
  Activity,
  Timer,
  RefreshCw,
  MailPlus,
  CalendarDays,
  ChevronRight,
  Orbit,
} from "lucide-react";
import { QaReview } from "./QaReview";
import "./dashboard.css";

const pages = [
  "Overview",
  "User activity",
  "AI usage",
  "Question log",
  "Beta access",
];
const icons = [LayoutDashboard, Users, Orbit, MessagesSquare, MailPlus];
const colors = [
  "#7558b8",
  "#d98673",
  "#58a79e",
  "#dda24e",
  "#8295cf",
  "#a56c9d",
  "#8fbb68",
  "#bab5c8",
];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fmt = (n: number) => n.toLocaleString("en-US");
const date = (t: number, time = false) =>
  new Date(t).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(time ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  });
const sec = (n) => (n == null ? "—" : (n / 1000).toFixed(1) + "s");
function Trend({ series }) {
  const [metric, select] = useState("users"),
    [at, hover] = useState<number | null>(null);
  const max = Math.ceil(Math.max(1, ...series.map((s) => s[metric])) / 4) * 4;
  const x = (i) => 12 + (i * 576) / (series.length - 1),
    y = (s) => 160 - (150 * s[metric]) / max;
  const path = series
    .map((s, i) => (i ? "L" : "M") + x(i) + " " + y(s))
    .join(" ");
  const item = series[at ?? series.length - 1] ?? series.at(-1);
  return (
    <section className="panel">
      <div className="rowD">
        <h2>Activity over time</h2>
        <div className="switchD">
          {["users", "questions"].map((m) => (
            <button
              key={m}
              aria-pressed={m === metric}
              onClick={() => select(m)}
            >
              {m === "users" ? "Users" : "Questions"}
            </button>
          ))}
        </div>
      </div>
      <div className="legendD">
        <i />
        {date(item.ts)} · {item[metric]}{" "}
        {metric === "users" ? "active users" : "questions"}
      </div>
      <div className="trendD">
        <div>
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i}>{fmt((i * max) / 4)}</span>
          ))}
        </div>
        <svg
          role="img"
          aria-label={"Daily " + metric + " trend in UTC"}
          viewBox="0 0 600 170"
          preserveAspectRatio="none"
          onMouseLeave={() => hover(null)}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            hover(
              Math.max(
                0,
                Math.min(
                  series.length - 1,
                  Math.round(
                    ((((e.clientX - r.left) / r.width) * 600 - 12) / 576) *
                      (series.length - 1),
                  ),
                ),
              ),
            );
          }}
        >
          <defs>
            <linearGradient id="lav" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#8c65df" stopOpacity=".29" />
              <stop offset="1" stopColor="#8c65df" stopOpacity=".03" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={"M0 " + (10 + 37.5 * i) + "H600"}
              stroke="#e9e6f1"
              strokeDasharray="4 4"
            />
          ))}
          <path d={path + "L588 160H12Z"} fill="url(#lav)" />
          <path
            d={path}
            fill="none"
            stroke="#7855bb"
            style={{ strokeWidth: 2.6 }}
            strokeLinejoin="round"
          />
          <circle
            cx={x(series.indexOf(item))}
            cy={y(item)}
            r={5}
            fill="#7754bb"
            stroke="white"
          />
        </svg>
      </div>
      <div className="rowD datesD">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i}>
            {date(series[Math.round(((series.length - 1) * i) / 5)].ts)}
          </span>
        ))}
      </div>
    </section>
  );
}
function Heat({ grid }) {
  const [pick, set] = useState(null);
  const max = Math.max(...grid.flat()),
    pos = grid.flat().indexOf(max);
  const index = pick ?? pos;
  const title = (i) =>
    weekdays[Math.floor(i / 24)] +
    " " +
    String(i % 24).padStart(2, "0") +
    ":00 UTC · " +
    grid.flat()[i] +
    " unique users";
  return (
    <section className="panel">
      <div className="rowD">
        <h2>Activity by hour</h2>
        <small>
          {max
            ? (pick == null ? "Peak · " : "") + title(index)
            : "No activity yet"}
        </small>
      </div>
      <div className="heatD" onMouseLeave={() => set(null)}>
        <span />
        {grid[0].map((_, i) => (
          <span key={i}>{i % 3 === 0 ? String(i).padStart(2, "0") : ""}</span>
        ))}
        {grid.map((r, j) => (
          <React.Fragment key={j}>
            <span>{weekdays[j]}</span>
            {r.map((n, i) => (
              <div
                key={i}
                title={title(j * 24 + i)}
                onMouseEnter={() => set(j * 24 + i)}
                style={{
                  background: n
                    ? "rgba(107,73,180," + (0.17 + (0.83 * n) / max) + ")"
                    : "#f1eff6",
                }}
              />
            ))}
          </React.Fragment>
        ))}
      </div>
      <div className="rowD">
        <small>Distinct accounts per weekday and hour</small>
        <small>
          Low{" "}
          {["#f1eff6", "#d8cbee", "#b49fdf", "#977bcf", "#6b49b4"].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}{" "}
          High
        </small>
      </div>
    </section>
  );
}
function Topics({ data }) {
  const items = Object.entries<number>(data.topics).sort((a, b) => b[1] - a[1]);
  let sum = 0;
  const stops = items.map(
    ([, v], i) =>
      colors[i] + " " + sum + "% " + (sum += (100 * v) / data.total) + "%",
  );
  return (
    <section className="panel">
      <h2>Top topics</h2>
      <div className="topicsD">
        <div
          className="ringD"
          style={{
            background: stops.length
              ? "conic-gradient(" + stops.join(",") + ")"
              : "#eeeaf6",
          }}
        >
          <div>
            <b>{fmt(data.total)}</b>
            <small>Questions</small>
          </div>
        </div>
        <div>
          {items.map(([k, v], i) => (
            <div className="rowD" key={k} title={v + " questions"}>
              <span>
                <i style={{ background: colors[i] }} />
                {k}
              </span>
              <b>{Math.round((v / data.total) * 100)}%</b>
            </div>
          ))}
          {!items.length && "No questions in this period"}
        </div>
      </div>
      <small>One topic per question, estimated from keywords.</small>
    </section>
  );
}
function Usage({ data, full = false }) {
  const sum = (key) => data.calls.reduce((n, r) => n + (r[key] || 0), 0);
  return (
    <section className="panel">
      <h2>AI requests</h2>
      <div className="usageD">
        {[
          ["Requests", fmt(sum("n"))],
          ["Failures", fmt(sum("failed"))],
          ["Input tokens", sum("metered") ? fmt(sum("input")) : "—"],
          ["Output tokens", sum("metered") ? fmt(sum("output")) : "—"],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {full && (
        <table>
          <thead>
            <tr>
              {[
                "Model",
                "Purpose",
                "Requests",
                "Failed",
                "Input",
                "Output",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.calls.map((r) => (
              <tr key={r.model + r.kind}>
                <td>{r.model}</td>
                <td>{r.kind}</td>
                <td>{r.n}</td>
                <td>{r.failed}</td>
                <td>{r.input ?? "—"}</td>
                <td>{r.output ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <small>
        Token counts available for {sum("metered")} of {sum("n")} requests.
        Includes admin comparisons. Cached reads are excluded.
      </small>
    </section>
  );
}
export function Dashboard({ account, request, close, children }) {
  const [page, open] = useState(0),
    [days, range] = useState(30),
    [refresh, update] = useState(0),
    [data, set] = useState<any>(),
    [error, fail] = useState(""),
    [query, search] = useState(""),
    [loading, wait] = useState(false);
  useEffect(() => {
    let live = true;
    wait(true);
    fail("");
    request("beta", { id: account.id, action: "dashboard", days })
      .then((v) => {
        if (live) set(v);
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [days, refresh, account.id]);
  function go(n, q = "") {
    search(q);
    open(n);
    window.scrollTo(0, 0);
  }
  const users = data?.users || [],
    asking = users.filter((u) => u.count).length;
  const stats: [typeof Users, string, string, string][] = data && [
    [
      Users,
      "Active users",
      fmt(users.length),
      users.filter((u) => u.days > 1).length + " active on multiple days",
    ],
    [
      MessagesSquare,
      "Questions asked",
      fmt(data.total),
      asking + " askers · " + (data.outcomes.answered || 0) + " answered",
    ],
    [
      Activity,
      "Questions per asker",
      asking ? (data.total / asking).toFixed(1) : "—",
      data.members.joined + " accounts joined",
    ],
    [
      Timer,
      "Median reply time",
      sec(data.median),
      "95th percentile · " + sec(data.p95),
    ],
  ];
  return (
    <div className="dash">
      <aside>
        <div className="dLogo">
          <img src="/loona.svg" width="38" />
          Loona
        </div>
        <small>ADMIN CONSOLE</small>
        {pages.map((n, i) => {
          const Icon = icons[i];
          return (
            <button
              key={n}
              onClick={() => go(i)}
              aria-current={page === i ? "page" : undefined}
            >
              <Icon size={18} />
              {n}
            </button>
          );
        })}
        <div className="dSky">
          <span>✦</span>✧
        </div>
        <button onClick={close}>
          <ArrowLeft size={17} />
          Back to Loona
        </button>
      </aside>
      <div className="desk">
        <header className="rowD">
          <div>
            <h1>{pages[page]}</h1>
            <small>
              {page < 3 && data
                ? date(data.start) +
                  " – " +
                  date(data.now) +
                  " · UTC · Updated " +
                  new Date(data.now).toISOString().slice(11, 16)
                : page === 3
                  ? "All retained conversations · 90 days"
                  : "Invitations, members and feedback"}
            </small>
          </div>
          {page < 3 && (
            <div className="controlsD">
              <CalendarDays size={17} />
              {[7, 30, 90].map((n) => (
                <button
                  key={n}
                  aria-pressed={days === n}
                  onClick={() => range(n)}
                >
                  {n} days
                </button>
              ))}
              <button
                title="Refresh statistics"
                aria-label="Refresh statistics"
                disabled={loading}
                onClick={() => update((v) => v + 1)}
              >
                <RefreshCw size={16} />
              </button>
            </div>
          )}
        </header>
        {page === 3 ? (
          <div className="betaPanel">
            <QaReview
              key={query}
              initial={query}
              id={account.id}
              request={request}
            />
          </div>
        ) : page === 4 ? (
          children
        ) : (
          <>
            {error && <p role="alert">{error}</p>}
            {loading && <div role="status">Updating…</div>}
            {data && data.days === days && (
              <>
                <div className="dStats">
                  {stats.map(([Icon, label, value, description]) => (
                    <section key={label} className="panel">
                      <div className="rowD">
                        {label}
                        <Icon size={19} />
                      </div>
                      <b>{value}</b>
                      <small>{description}</small>
                    </section>
                  ))}
                </div>
                {page === 0 && (
                  <div className="dGrid">
                    <Trend series={data.series} />
                    <Topics data={data} />
                  </div>
                )}
                {page === 0 && (
                  <div className="dGrid">
                    <Heat grid={data.grid} />
                    <Usage data={data} />
                  </div>
                )}
                {page === 1 && (
                  <>
                    <section className="panel">
                      <h2>Active users · Rolling windows</h2>
                      <div className="usageD windowsD">
                        {[
                          ["Last 5 minutes", "recent"],
                          ["Last 24 hours", "today"],
                          ["Last 7 days", "week"],
                          ["Last 30 days", "month"],
                        ].map(([label, key]) => (
                          <div key={key}>
                            <small>{label}</small>
                            <b>{fmt(data.active[key])}</b>
                          </div>
                        ))}
                      </div>
                      <small>
                        Distinct users counted back from the latest refresh,
                        independent of the date filter.
                      </small>
                    </section>
                    <Heat grid={data.grid} />
                    <section className="panel">
                      <h2>Active accounts</h2>
                      <table>
                        <thead>
                          <tr>
                            {[
                              "User ID",
                              "Last activity · UTC",
                              "Active days",
                              "Questions",
                              "",
                            ].map((x) => (
                              <th key={x}>{x}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {users.map((u) => (
                            <tr key={u.key}>
                              <td>{u.key}</td>
                              <td>{date(u.last, true)}</td>
                              <td>{u.days}</td>
                              <td>{u.count}</td>
                              <td>
                                <button onClick={() => go(3, u.key)}>
                                  View log <ChevronRight size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </section>
                  </>
                )}
                {page === 2 && (
                  <>
                    <Usage data={data} full />
                    <section className="panel">
                      <h2>Question outcomes</h2>
                      {Object.entries<number>(data.outcomes).map(
                        ([name, n]) => (
                          <div className="modelD" key={name}>
                            {name}
                            <meter value={n} max={data.total} />
                            {n}
                          </div>
                        ),
                      )}
                    </section>
                    <section className="panel">
                      <h2>Delivered answers by model</h2>
                      {Object.entries<number>(data.models).map(([name, n]) => (
                        <div className="modelD" key={name}>
                          {name}
                          <meter value={n} max={data.outcomes.answered} />
                          {n}
                        </div>
                      ))}
                      {!data.outcomes.answered && "No completed answers"}
                    </section>
                  </>
                )}
                {page === 0 && (
                  <section className="panel">
                    <div className="rowD">
                      <h2>Latest questions</h2>
                      <button onClick={() => go(3)}>
                        View all <ArrowUpRight size={15} />
                      </button>
                    </div>
                    {data.recent.map((r, i) => (
                      <button
                        className="recentD"
                        key={i}
                        onClick={() => go(3, r.question.slice(0, 145))}
                      >
                        <small>{date(r.created, true)}</small>
                        <span>{r.question}</span>
                        <small>{r.topic}</small>
                        <small>
                          {r.status === "answered" ? sec(r.elapsed) : r.status}
                        </small>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                    {!data.total && <p>No questions yet.</p>}
                  </section>
                )}
                <div className="rowD">
                  <small>
                    {data.members.total} members · {data.members.enabled || 0}{" "}
                    enabled · {data.invites} open invitations · {data.feedback}{" "}
                    feedback entries this period
                  </small>
                  <button onClick={() => go(4)}>
                    Manage beta <ArrowUpRight size={15} />
                  </button>
                </div>
                <small>
                  Active users opened or interacted with the signed-in app or
                  submitted a question. Activity and AI request tracking began{" "}
                  {new Date(data.since).toISOString().slice(0, 10)}. Earlier
                  activity reflects retained answers only. All dates use UTC.
                </small>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
