import { dailyAreas, monthContext, homeReading } from "./astro.mjs";
import { BetaPanel } from "./Beta";
import { expandReading } from "./reading.mjs";
import { chartFocus, scopeNotice } from "./conversation.mjs";
import { usePlan, Plans, Balance, ProBadge, ProAccess } from "./Plans";
import { NotificationSettings, ForecastNotice } from "./Notifications";
import { LunarDisc, WeekStrip, useMobileViewport } from "./Mobile";
import { Reply } from "./Reply";
import { Daily, DailyCard, useDaily } from "./daily";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  Bell,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ArrowUpRight,
  BriefcaseBusiness,
  Orbit,
  Sun,
  Sunrise,
  Sunset,
  CalendarDays,
  Sparkles,
  Heart,
  UserRound,
  Check,
  X,
  Wallet,
  CloudSun,
  ChevronRight,
  ChevronDown,
  Users,
  BrainCircuit,
  MessageCircle,
  Moon,
  ArrowUp,
  ArrowRight,
  ArrowLeft,
  Settings,
  LogOut,
  CloudRain,
  Snowflake,
  Clock,
  RefreshCw,
  Activity,
  Cloud,
} from "lucide-react";
import {
  demo,
  sessionHeaders,
  Person,
  chart,
  dayInfo,
  formatPoint,
  windows,
  outlook,
  relationshipWeek,
  ai,
  match,
  signs,
  symbols,
  elements,
  planets,
  cloud,
  google,
} from "./data";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "./style.css";
import "./mobile.css";
import { Button } from "./button";
const tabs = ["Today", "Forecast", "Ask Loona", "Partners", "Profile"],
  icons = [Sun, CalendarDays, Sparkles, Heart, UserRound];
const areas = ["Money", "Energy", "Love"],
  colors = ["#739c89", "#769bc9", "#dc878f"];
const local = localStorage;
const pretty = (
  d: Date,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
  },
) => d.toLocaleDateString("en-US", options);
function Logo() {
  return (
    <div className="logo">
      <svg width="34" height="36" viewBox="0 0 36 36">
        <path fill="#9983c4" d="M21 2A16 16 0 1 0 34 22A15 15 0 0 1 21 2" />
        <path
          fill="#9983c4"
          d="M26 1Q26 10 34 10Q26 10 26 19Q26 10 18 10Q26 10 26 1"
        />
        <circle cx="16" cy="17" r="1.6" fill="#e9b070" />
      </svg>
      Loona
      <ProBadge />
    </div>
  );
}
function Pills({ list, i, set, locked = false, forecast = false }: any) {
  return (
    <div className="pills">
      {list.map((v, j) => (
        <button key={v} aria-pressed={i === j} onClick={() => set(j)}>
          {locked && j > 0 && (
            <LockKeyhole aria-hidden="true" size={13} className="inline mr-1" />
          )}
          <span>{v}</span>
          {forecast && j > 0 && <ProBadge />}
        </button>
      ))}
    </div>
  );
}
function Rows({ items }: any) {
  return (
    <article>
      {items.map(([a, b]) => (
        <div className="row" key={a}>
          <small>{a}</small>
          {b}
        </div>
      ))}
    </article>
  );
}
function Weather() {
  const [w, set] = useState<any>(JSON.parse(local.weather || "null")),
    [message, msg] = useState("");
  async function fetchWeather(lat, lon, city = "") {
    try {
      const u =
        "https://api.open-meteo.com/v1/forecast?latitude=" +
        lat +
        "&longitude=" +
        lon +
        "&current=temperature_2m,weather_code&daily=sunrise,sunset&temperature_unit=fahrenheit&timezone=auto&forecast_days=1";
      const { current, daily } = await (await fetch(u)).json();
      const value = {
        lat,
        lon,
        city: city || "Current location",
        temp: Math.round(current.temperature_2m),
        code: current.weather_code,
        rise: daily.sunrise[0],
        set: daily.sunset[0],
        time: Date.now(),
      };
      set(value);
      msg("");
      local.weather = JSON.stringify(value);
      if (!city) {
        const r = await (
          await fetch(
            "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" +
              lat +
              "&longitude=" +
              lon +
              "&localityLanguage=en",
          )
        ).json();
        value.city =
          [r.city || r.locality, r.principalSubdivision]
            .filter(Boolean)
            .join(", ") || value.city;
        set({ ...value });
        local.weather = JSON.stringify(value);
      }
    } catch {
      msg("Weather unavailable · Retry");
    }
  }
  useEffect(() => {
    if (w && Date.now() - w.time > 1800000) fetchWeather(w.lat, w.lon, w.city);
  }, []);
  const Icon =
    !w || w.code < 2
      ? Sun
      : w.code < 4
        ? CloudSun
        : w.code < 50
          ? Cloud
          : w.code >= 71 && w.code <= 77
            ? Snowflake
            : CloudRain;
  return (
    <button
      className="weather"
      onClick={() => {
        msg("Locating…");
        if (!navigator.geolocation) return msg("Location unavailable");
        navigator.geolocation.getCurrentPosition(
          ({ coords: c }) => fetchWeather(c.latitude, c.longitude),
          () => msg("Allow location to retry"),
          { timeout: 10000 },
        );
      }}
    >
      <Icon />
      {message ||
        (!w ? (
          "Use my location for local weather"
        ) : (
          <>
            <span>
              {w.city}
              <br />
              {w.temp}°F
            </span>
            <Sunrise />
            {w.rise.slice(-5)}
            <Sunset />
            {w.set.slice(-5)}
          </>
        ))}
      <ChevronRight />
    </button>
  );
}
function Today({
  insights,
  daily,
  openDaily,
  openNotifications,
  p,
  q,
  d,
  go,
  guest = false,
  personalize,
}: any) {
  const c = chart(p),
    info = dayInfo(p, d),
    { scores, yes, no, tone } = info,
    breakdown = dailyAreas(info),
    [selected, selectArea] = useState(0),
    activeArea = breakdown[selected],
    [best, slow] = windows(p, d),
    [choice, choose] = useState(-1),
    [thought, set] = useState("");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const key = [
    zone,
    c.sun,
    c.moon,
    c.rising,
    info.lead,
    d.toDateString(),
    p?.date,
    p?.time,
    p?.city,
  ].join("-");
  const month = React.useMemo(() => monthContext(p, d, zone), [key,p]);
  const reading = homeReading(thought,month,info);
  useEffect(() => {
    const cancel = new AbortController();
    let active = true;
    set("");
    if (!guest)
      ai("daily", p, web ? "celestial-v2" : tone, undefined, cancel.signal)
        .then((v) => {
          if (active && v) set(v);
        })
        .catch(() => {});
    return () => {
      cancel.abort();
      active = false;
    };
  }, [key, guest]);
  const m = web ? insights : q && match(p, q, d);
  return (
    <>
      <div className="top">
        <Logo />
        <span>
          {openNotifications ? (
            <>
              {pretty(d, { weekday: "short", month: "short", day: "numeric" })}
              <button
                className={
                  "alertBell" +
                  (daily?.current.alert || daily?.reminder ? " enabled" : "")
                }
                aria-label="Daily notifications"
                onClick={openNotifications}
              >
                <Bell size={21} />
              </button>
            </>
          ) : (
            <>
              <CalendarDays size={15} />
              {pretty(d)}
            </>
          )}
        </span>
      </div>
      <h1>
        Good{" "}
        {d.getHours() < 12
          ? "morning"
          : d.getHours() < 18
            ? "afternoon"
            : "evening"}
        {p ? ", " + p.name.split(" ")[0] : ""}
      </h1>
      <div className="tags">
        {p ? (
          <button onClick={() => go(4)}>
            <b>{symbols[c.s]}︎</b>
            {c.sun}
          </button>
        ) : (
          <button onClick={personalize}>
            <Sparkles size={15} />
            Personalize Today
          </button>
        )}
        <i />
        <span>
          <LunarDisc date={new Date(new Date(d).setHours(12, 0, 0, 0))} size={17} />
          Moon in {info.moon}
        </span>
      </div>
      <section className="todayReading">
      <header
        className={
          "insight skyHero" +
          (d.getHours() >= 18 || d.getHours() < 5 ? " twilight" : "")
        }
      >
        <strong>
          <Sparkles size={17} />
          Celestial insight
        </strong>
        <div>{tone}</div>
      </header>
      <div className="todayBody">
        {month.past && <><strong>{month.pastLabel}</strong><p>{reading.past}</p></>}
        <strong className="todayLabel"><Sparkles size={15}/>Today</strong>
        <p>{reading.today}</p>
        <strong>{month.nextLabel}</strong>
        <p>{reading.ahead}</p>
        <SkyNote p={p} info={info} d={d} ai={reading.ai} month={month} />
      </div>
      </section>
      {daily && <DailyCard daily={daily} open={openDaily} />}
      <div className="pair">
        {[yes, no].map((list, i) => {
          const Icon = i ? X : Check;
          return (
            <article key={i} className={i ? "dont" : "do"}>
              <h3>
                <span>
                  <Icon size={17} strokeWidth={2.5} />
                </span>
                {i ? "Watch for" : "Try today"}
              </h3>
              {list.map((v) => (
                <div className="item" key={v}>
                  <Icon size={15} />
                  {v}
                </div>
              ))}
            </article>
          );
        })}
      </div>
      <div className="between">
        <h2>Daily forecast</h2>
        <button className="link" onClick={() => go(1)}>
          View week <ChevronRight size={15} />
        </button>
      </div>
      <article className="dailyResults">
      <div className="rings" role="group" aria-label="Explore your daily scores">
        {scores.map((v, i) => {
          const Icon = [Wallet, Activity, Heart][i];
          return (
            <button key={i} aria-pressed={selected === i} onClick={() => selectArea(i)}>
              <div className="circle">
                <svg viewBox="0 0 90 90">
                  <circle
                    cx="45"
                    cy="45"
                    r="39"
                    fill="none"
                    stroke={colors[i] + "33"}
                    strokeWidth="7"
                  />
                  <motion.circle
                    cx="45"
                    cy="45"
                    r="39"
                    pathLength="100"
                    strokeLinecap="round"
                    fill="none"
                    stroke={colors[i]}
                    strokeWidth="7"
                    initial={{ strokeDasharray: "0 100" }}
                    animate={{ strokeDasharray: v + " 100" }}
                    transition={{ duration: 0.7 }}
                  />
                </svg>
                <Icon size={17} color={colors[i]} />
                {v}
              </div>
              <b>{areas[i]}</b>
            </button>
          );
        })}
      </div>
      <div className="areaDetail" aria-live="polite">
        <h3>{activeArea.label}</h3>
        <p>{activeArea.context} {activeArea.example}</p>
        <small>{activeArea.contact || "No close contacts today"}</small>
        <details>
          <summary>How this score works</summary>
          <p>68 is the starting point. Up to five of the closest relevant angles shift it up or down. Today’s {areas[selected].toLowerCase()} score uses {activeArea.count} {activeArea.count === 1 ? "angle" : "angles"}. It’s a reflection prompt, not a probability.</p>
        </details>
      </div>
      </article>
      <Weather />
      <div className="pair">
        <article>
          <strong>
            <Sun size={16} />
            Focus window
          </strong>
          <h3>{best}</h3>
          Try a task that needs your full attention.
        </article>
        <article>
          <strong>
            <Clock size={16} />
            Slow down
          </strong>
          <h3>{slow}</h3>
          Leave a gap between plans.
        </article>
      </div>
      <section className="banner">
        <strong>Daily affirmation</strong>
        <h3>{info.affirmation}</h3>
      </section>
      <h2>Daily outlook</h2>
      <div className="pair">
        {[
          "Texting vibe",
          "Dating vibe",
          "Spending vibe",
          "Social battery",
          "Work focus",
          "Sleep / recovery",
        ].map((t, i) => {
          const Icon = [
            MessageCircle,
            Heart,
            Wallet,
            Users,
            BrainCircuit,
            Moon,
          ][i];
          return (
            <article key={t}>
              <strong>
                <Icon size={17} />
                {t}
              </strong>
              {
                ([
                  info.retro,
                  scores[2] < 70,
                  scores[0] < 70,
                  scores[2] < 65,
                  info.retro || scores[0] < 60,
                  scores[1] < 70,
                ][i]
                  ? [
                      "Double-check the details.",
                      "Ask where things stand.",
                      "Leave it in the cart.",
                      "Keep plans short.",
                      "One tab at a time.",
                      "Leave time to unwind.",
                    ]
                  : [
                      "Send the meme.",
                      "Coffee, no pressure.",
                      "Check your fun budget.",
                      "Room for one more.",
                      "Headphones on.",
                      "Mute late alerts.",
                    ])[i]
              }
            </article>
          );
        })}
      </div>
      {q && m && (
        <button className="banner" onClick={() => go(3)}>
          <strong>
            <span>{q.name} · Vibe check</span> <ProBadge />
          </strong>
          <h3>{m.vibe}% together</h3>
          {m.summary} {m.strong}
        </button>
      )}
      {p && (
        <>
          <h2>Cosmic match</h2>
          <article>
            <p>Choose a sign to see today’s chemistry.</p>
            <div className="grid grid-cols-4 gap-2">
              {signs.map((s, i) => (
                <button
                  className="z"
                  key={s}
                  aria-pressed={choice === i}
                  onClick={() => choose(i)}
                >
                  <b>{symbols[i]}︎</b>
                  {s}
                </button>
              ))}
            </div>
            {choice >= 0 && (
              <h3>
                {c.sun} + {signs[choice]}
                <br />
                {info.chemistry(choice)}
              </h3>
            )}
          </article>
        </>
      )}
    </>
  );
}
function SkyNote({ p, info, d, ai, month }) {
  return (
    <details className="skyNote">
      <summary>
        <LunarDisc
          date={new Date(new Date(d).setHours(12, 0, 0, 0))}
          size={22}
        />
        <span>
          Why this reading?
        </span>
        <ChevronDown size={15} />
      </summary>
      {month.past && <p>{month.pastLabel} · {month.past.contact}</p>}
      <p>Today · {info.lead}</p>
      {month.ahead && <p>{month.nextLabel} · {month.ahead.contact}</p>}
      {info.leadCue && <p>The focus today is {info.focus}. {info.leadTarget} adds a question about {info.leadCue}.</p>}
      <small>{ai ? "AI reading" : "Chart reading"} · {info.phase}</small>
      <small>
        Moon in {info.moon} · Mercury {info.retro ? "retrograde" : "direct"} at
        local noon.
      </small>
      <small>
        {p
          ? "Based on the angles between the sky and your birth chart."
          : "General reading based on angles between planets today. Add birth details in Profile to personalize it."}{" "}
        Monthly themes use recurring angles sampled at local noon. The degree value shows how close the angle is to exact. Time windows
        compare the Moon’s angles every two hours from 9 am to 7 pm. Scores and
        time windows are prompts for reflection, not health or financial
        predictions.
      </small>
    </details>
  );
}
function LongForecast({ id, unit, anchor }) {
  const [period, load] = useState<any>(null),
    [error, fail] = useState(""),
    [retry, again] = useState(0);
  const year = anchor.getFullYear(),
    month = anchor.getMonth() + 1;
  useEffect(() => {
    let active = true;
    request("forecast", {
      id,
      unit,
      year,
      month,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
      .then((data) => {
        if (active) load(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, unit, year, month, retry]);
  if (error)
    return (
      <article role="alert">
        {error}{" "}
        <button
          className="link"
          onClick={() => {
            fail("");
            again((n) => n + 1);
          }}
        >
          Retry
        </button>
      </article>
    );
  if (!period) return <p role="status">Reading your {unit}…</p>;
  return (
    <ForecastReport
      period={period}
      anchor={anchor}
      i={unit === "month" ? 1 : 2}
    />
  );
}
function Forecast({
  p,
  d,
  plan = undefined,
  pro = false,
  initial = 0,
  select = undefined,
}) {
  const [i, set] = useState(initial),
    [open, toggle] = useState(-1),
    [offset, move] = useState(0);
  const cards = useRef<HTMLButtonElement[]>([]);
  const anchor = new Date(
    d.getFullYear() + (i === 2 ? offset : 0),
    d.getMonth() + (i === 1 ? offset : 0),
    1,
    12,
  );
  const unit = ["week", "month", "year"][i];
  const period = React.useMemo(
    () => (!web && i ? outlook(p, anchor, i === 2) : null),
    [i, p, d.getFullYear(), d.getMonth(), offset],
  );
  return (
    <>
      <h1>Forecast</h1>
      <Pills
        list={["Week", "Month", "Year"]}
        forecast
        locked={web && !pro}
        i={i}
        set={(j) => {
          set(j);
          select?.(j);
          move(0);
          toggle(-1);
        }}
      />
      {web && !pro && i > 0 ? (
        <article className="partnerLock">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#654781]">
            <LockKeyhole size={16} /> Loona Pro
          </div>
          <h2>Unlock your {i === 1 ? "monthly" : "yearly"} forecast</h2>
          <p>
            {i === 1
              ? "See your strongest week and three-day windows for money, wellness and romance."
              : "Compare all 12 months to see when to focus on career, relationships and rest."}
          </p>
          <p className="py-4">
            Pro includes both forecasts, Partner Insights and 10 weekly
            questions with rollover.
          </p>
          {!plan ? (
            <small>Sign in and go Pro to unlock both forecasts.</small>
          ) : plan.error ? (
            <Button onClick={() => plan.refresh()}>Retry plan check</Button>
          ) : plan.current ? (
            <Button className="w-full" onClick={plan.open}>
              Go Pro · $1/month
            </Button>
          ) : (
            <small>Checking your plan…</small>
          )}
        </article>
      ) : (
        <>
          <small>
            {p
              ? "For " + p.name.split(" ")[0] + " · " + chart(p).sun + " Sun"
              : "General forecast · Add your birth details in Profile"}
          </small>
          <div className="between period">
            <button
              aria-label={"Previous " + unit}
              onClick={() => {
                move(offset - 1);
                toggle(-1);
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <button
              onClick={() => {
                move(0);
                toggle(-1);
              }}
            >
              {offset
                ? "Back to this " + unit
                : i === 0
                  ? "Next 7 days"
                  : "This " + unit}
            </button>
            <button
              aria-label={"Next " + unit}
              onClick={() => {
                move(offset + 1);
                toggle(-1);
              }}
            >
              <ArrowRight size={18} />
            </button>
          </div>
          {!i && (
            <WeekStrip
              d={d}
              offset={offset}
              open={open}
              select={(j) => {
                toggle(j);
                requestAnimationFrame(() => {
                  const card = cards.current[j];
                  if (card) {
                    card.focus({ preventScroll: true });
                    card.scrollIntoView({
                      block: "start",
                      behavior: matchMedia("(prefers-reduced-motion: reduce)")
                        .matches
                        ? "instant"
                        : "smooth",
                    });
                  }
                });
              }}
            />
          )}
          {!i ? (
            Array.from({ length: 7 }, (_, j) => {
              const date = new Date(
                d.getFullYear(),
                d.getMonth(),
                d.getDate() + j + 7 * offset,
                12,
              );
              const info = dayInfo(p, date);
              return (
                <motion.button
                  layout
                  key={date.toDateString()}
                  ref={(el) => {
                    cards.current[j] = el;
                  }}
                  className="week forecastCard"
                  aria-expanded={open === j}
                  onClick={() => toggle(open === j ? -1 : j)}
                >
                  <strong>
                    {j || offset ? pretty(date) : "Today"}
                    <ChevronDown
                      className={open === j ? "rotate-180" : ""}
                      size={16}
                    />
                  </strong>
                  <h3>{info.tone}</h3>Focus on {info.focus} · Watch for{" "}
                  {info.warning}
                  <div className="scoreStrip">
                    {areas.map((a, k) => (
                      <b key={a} style={{ color: colors[k] }}>
                        {a} {info.scores[k]}
                      </b>
                    ))}
                  </div>
                  {open === j && (
                    <>
                      <p className="mt-4">{info.brief}</p>
                      <small className="mt-3">{info.lead}</small>
                      <small>
                        {info.phase} · Moon in {info.moon}
                      </small>
                    </>
                  )}
                </motion.button>
              );
            })
          ) : web ? (
            <LongForecast
              key={[
                plan.current.id,
                unit,
                anchor.getFullYear(),
                anchor.getMonth(),
              ].join("-")}
              id={plan.current.id}
              unit={unit}
              anchor={anchor}
            />
          ) : (
            <ForecastReport {...{ period, anchor, i }} />
          )}
          <details className="skyNote">
            <summary>
              How this forecast works
              <ChevronDown size={16} />
            </summary>
            <p>
              Loona samples each day at noon in your device’s time zone.{" "}
              {p
                ? "It compares the Sun, Moon and five planets with your birth chart."
                : "It compares the Sun, Moon and five planets with one another."}
            </p>
            <p>
              Within 6° of an exact angle, trines, sextiles and conjunctions
              raise the score. Squares and oppositions lower it. Closer angles
              count more. These are symbolic ratings for reflection.
            </p>
            <p>
              Month compares every seven-day stretch and highlights three-day
              windows by topic. Year compares the average scores of all twelve
              months. The headline comes from the most persistent close angle.
            </p>
          </details>
        </>
      )}
    </>
  );
}
function ForecastReport({ period, anchor, i }) {
  return (
    <>
      <section className="banner">
        <strong>
          {i === 1
            ? pretty(anchor, { month: "long", year: "numeric" })
            : anchor.getFullYear()}
        </strong>
        <h2>{period.title}</h2>
        <p className="mt-2">{period.detail}</p>
      </section>
      <Rows items={period.rows} />
    </>
  );
}
const cosmicMessages = [
  "Reaching for the stars",
  "Asking the planets",
  "Aligning the universe",
  "Checking the Moon’s calendar",
  "Getting a second opinion from Venus",
  "Reading the cosmic group chat",
  "Waiting for Mercury to unmute",
  "Connecting the constellations",
  "Giving Saturn a ring",
  "Translating from stardust",
];

function CosmicStatus() {
  const [index, setIndex] = useState(() =>
    Math.floor(Math.random() * cosmicMessages.length),
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % cosmicMessages.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div role="status">
      <div className="thinking" aria-hidden="true">
        <small>{cosmicMessages[index]}</small>
        {[0, 1, 2].map((k) => (
          <motion.b
            key={k}
            animate={{ y: [0, -6, 0] }}
            transition={{ delay: k * 0.1, repeat: Infinity, duration: 0.6 }}
          >
            •
          </motion.b>
        ))}
      </div>
      <span className="sr-only">Loona is thinking.</span>
    </div>
  );
}

function ChatAnswer({ person, messages, index, remote }) {
  const [detail, setDetail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, toggle] = useState(false);
  const id = React.useId();
  const answer = messages[index].content;
  const expandable = answer.trim().split(/\s+/).length <= 100 ||
    /\b(?:next year|this year|rest of the year|20\d\d)\b/i.test(messages[index - 1]?.content ?? "");
  const reading = React.useMemo(
    () =>
      expanded && !loading ? detail || expandReading(person, messages.slice(0, index), answer) : null,
    [expanded, person, messages, index, answer, detail, loading],
  );
  return (
    <>
      <Reply text={answer} />
      {expandable && (
        <button
          className="moreReading"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={(e) => {
            const button = e.currentTarget;
            if (!expanded)
              requestAnimationFrame(() =>
                button.scrollIntoView({ block: "start", behavior: "instant" }),
              );
            if (!expanded && remote && !loading && !detail) {
              setLoading(true);
              request("detail", { question: messages[index - 1]?.content, answer })
                .then(data => setDetail(data.detail || ""))
                .catch(() => setDetail(""))
                .finally(() => setLoading(false));
            }
            toggle(!expanded);
          }}
        >
          <Sparkles size={15} aria-hidden="true" />
          {expanded ? "Less" : "More"}
          <ChevronDown
            aria-hidden="true"
            size={16}
            className={expanded ? "rotate-180" : ""}
          />
        </button>
      )}
      {expandable && (
        <div id={id} hidden={!expanded} className="expandedReading">
          {loading && <p role="status">Taking a closer look at your chart…</p>}
          {reading && detail === "" && <small>Chart notes · Full AI analysis unavailable</small>}
          {reading && <Reply text={reading} />}
        </div>
      )}
    </>
  );
}
function Chat({
  beta = false,
  plan = undefined,
  p,
  active = true,
  onBusy = undefined,
  initial = undefined,
  persist = undefined,
  guest = false,
}) {
  const [messages, update] = useState<any[]>(
      () => initial ?? JSON.parse(sessionStorage.chat || "[]"),
    ),
    [input, type] = useState(""),
    [busy, wait] = useState(false);
  const [draft, stream] = useState(""),
    [available, status] = useState<boolean | null>(null);
  const [issue, report] = useState("");
  const composer = useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const el = composer.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }, [input, active]);
  useEffect(() => {
    onBusy?.(busy);
  }, [busy]);
  const controller = useRef<AbortController>();
  useEffect(() => {
    if (web && !guest)
      request("ai/status")
        .then((r) => status(r.available))
        .catch(() => status(false));
    return () => controller.current?.abort();
  }, []);
  const lastQuestion = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!web) sessionStorage.chat = JSON.stringify(messages);
  }, [messages]);
  useEffect(() => {
    // Scroll once for each new question, so longer responses stay readable while streaming.
    if (!active) return;
    const frame = requestAnimationFrame(() => {
      lastQuestion.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    messages.at(-1)?.role === "user" ? messages.at(-1) : messages.at(-2),
  ]);
  async function send(t: string) {
    if (!t.trim() || busy) return;
    if (plan?.current?.total === 0) {
      type(t);
      plan.open();
      return;
    }
    report("");
    const history = [...messages, { role: "user", content: t.trim(), askedOn: new Date().toDateString() }];
    update(history);
    type("");
    wait(true);
    let answer = "";
    try {
      if (!guest) {
        controller.current = new AbortController();
        answer = await ai(
          "chat",
          p,
          history.slice(web ? -11 : -5),
          stream,
          controller.current.signal,
        );
        if (web) {
          status(true);
          plan?.refresh();
        }
      }
    } catch (e) {
      plan?.refresh();
      if (controller.current?.signal.aborted) {
        update(messages);
        type(t);
        stream("");
        wait(false);
        return;
      }
      if (web) {
        if (e.message === "astrology_only") report(scopeNotice);
        else if (e.message === "quota") plan?.open();
        else if (e.message === "busy")
          report("Another answer is in progress. Try again when it finishes.");
        else status(false);
        update(messages);
        type(t);
        stream("");
        wait(false);
        return;
      }
    }
    stream("");
    const focus = chartFocus(
      chart(p)?.targets ?? {},
      t,
      messages.at(-2)?.content,
    );
    if (!answer)
      answer =
        (cloud || (web && !guest)
          ? "AI unavailable. Local reflection · "
          : "") +
        (focus ? "Your " + focus.sign + " " + focus.body + " · " : "") +
        (/career|job|work/i.test(t)
          ? "try a small career experiment. Ask a colleague whose work interests you to walk you through a typical day."
          : /love|date|partner/i.test(t)
            ? "ask for one specific thing you’d enjoy doing together this week. A clear invitation makes answering easier."
            : /retrograde/i.test(t)
              ? "give yourself an extra moment to confirm plans. A calendar check can take the pressure off."
              : dayInfo(p, new Date()).quote +
                " What’s one thing you can do about it in ten minutes?");
    const result = [...history, { role: "assistant", content: answer }].slice(
      -40,
    );
    update(result);
    if (persist) await persist(result);
    wait(false);
  }
  if (!active) return null;
  return (
    <div className="chat">
      <div className="chatThread">
      <h1>
        Ask Loona <ProBadge />{" "}
        <small>
          {web
            ? guest
              ? "DEMO"
              : available === null
                ? "✦"
                : available
                  ? "✦ LIVE AI"
                  : "OFFLINE"
            : "✦ PRO"}
        </small>
      </h1>
      {guest ? (
        <small>Sample replies · Sign in for live AI.</small>
      ) : web ? (
        <small>
          {available === false
            ? "Live reply unavailable. Your question is ready to retry."
            : p
              ? "Loona uses your chart and relevant chat history. AI can make mistakes."
              : "General guidance · Add your birth details in Profile for personalized answers."}
        </small>
      ) : (
        !cloud && <small>Guided replies · Local mode</small>
      )}

      {web && !guest && beta && (
        <small className="block mt-2">More expands a saved answer with the same AI and uses no extra question. Beta admins can review and export questions and answers for 90 days. For comparison, Anthropic, Google, OpenAI, OpenRouter and a local Qwen model may process questions, chart context and recent chat. Clear chat to remove saved log entries. Avoid sensitive details.</small>
      )}
      {web && !guest && messages.length > 0 && (
        <button
          className="link mt-3"
          disabled={busy}
          onClick={async () => {
            if (
              confirm("Delete your chat history and its saved Q&A log entries?") &&
              (await persist([]))
            )
              update([]);
          }}
        >
          Clear chat history
        </button>
      )}
      {!messages.length && (
        <div className="welcome chatStart">
          <span className="chatStars">
            <Sparkles size={32} />
          </span>
          <h2>What’s on your mind?</h2>
          {[
            p
              ? "What does my birth chart say about my career?"
              : "What do today’s transits suggest for my focus?",
            "What does today’s main transit mean for me?",
            "What does Venus suggest for my love life?",
          ].map((t, j) => (
            <button className="week" key={t} onClick={() => send(t)}>
              {React.createElement([BriefcaseBusiness, Orbit, Heart][j], {
                size: 19,
              })}
              <span>{t}</span>
              <ArrowUpRight size={17} />
            </button>
          ))}
        </div>
      )}
      {messages.map((m, i) => (
        <article
          className={m.role}
          key={i}
          ref={
            m.role === "user" && i >= messages.length - 2 ? lastQuestion : null
          }
        >
          {m.role === "assistant" ? (
            <ChatAnswer
              key={JSON.stringify([messages[i - 1]?.content,m.content])}
              remote={web && beta && !guest}
              person={p}
              messages={messages}
              index={i}
            />
          ) : (
            m.content
          )}
        </article>
      ))}
      {busy && draft && (
        <article className="streaming">
          <Reply text={draft} />
        </article>
      )}
      {busy && !draft && <CosmicStatus />}
      </div>
      <div className="composer">
        {issue && (
          <small role="alert" className="undoNotice">
            {issue}
          </small>
        )}
        <textarea
          ref={composer}
          aria-label="Ask Loona anything"
          enterKeyHint="send"
          maxLength={1000}
          rows={1}
          placeholder="Ask about love, work, or your chart…"
          value={input}
          onChange={(e) => {
            report("");
            type(e.target.value);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send(input);
            }
          }}
        />
        {busy && web && !guest ? (
          <Button
            aria-label="Stop generating"
            title="Stop generating"
            onClick={() => controller.current?.abort()}
          >
            <X size={22} />
          </Button>
        ) : (
          <Button
            aria-label="Send"
            disabled={busy || !input.trim() || plan?.current?.total === 0}
            onClick={() => send(input)}
          >
            <ArrowUp />
          </Button>
        )}
        {plan && (
          <div className="questionBar">
            <Balance plan={plan} />
            {plan.current?.pro && plan.current.test && (
              <button className="topUp" onClick={() => plan.open("topup")}>
                + Top up
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
const styles = [
  [
    "Money",
    "You spend on experiences.",
    "You like a savings cushion.",
    "You compare every option.",
    "You spend on comfort.",
  ],
  [
    "Social life",
    "You start the party.",
    "You choose familiar faces.",
    "You mingle easily.",
    "You prefer deep conversations.",
  ],
  [
    "Travel",
    "You chase adventure.",
    "You prioritize comfort.",
    "You explore new cultures.",
    "You revisit favorite places.",
  ],
  [
    "Planning",
    "You improvise.",
    "You plan ahead.",
    "You keep options open.",
    "You go by feel.",
  ],
  [
    "Conflict",
    "You address it directly.",
    "You take time to cool down.",
    "You talk it through.",
    "You seek reassurance.",
  ],
];
function PartnerLock({ plan, guest }) {
  return (
    <>
      <h1>Partners</h1>
      <article className="partnerLock">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#654781]">
          <LockKeyhole size={16} /> Loona Pro
        </div>
        <h2>Unlock Partners</h2>
        <p>Add a partner and see how your birth charts fit together.</p>
        <ul>
          {[
            [
              Heart,
              "Compatibility",
              "Compare love, communication and emotional harmony.",
            ],
            [
              CalendarDays,
              "Daily vibe & weekly outlook",
              "Find a good day to connect and get a personalized suggestion from Loona.",
            ],
            [
              Sparkles,
              "10 questions every week",
              "Unused questions roll over while you’re Pro. Partner insights don’t use your questions.",
            ],
          ].map(([Icon, title, copy]: any) => (
            <li key={title}>
              <Icon size={19} />
              <div>
                <strong>{title}</strong>
                <p>{copy}</p>
              </div>
            </li>
          ))}
        </ul>
        {guest ? (
          <small>Sign in and go Pro to add a partner.</small>
        ) : plan?.error ? (
          <Button onClick={() => plan.refresh()}>Retry plan check</Button>
        ) : plan?.current ? (
          <Button className="w-full" onClick={plan.open}>
            Go Pro · $1/month
          </Button>
        ) : (
          <small>Checking your plan…</small>
        )}
      </article>
    </>
  );
}
function Partners({
  p,
  q,
  save,
  d,
  guest = false,
  insights = undefined,
  retry = undefined,
}) {
  if (web && q && !insights?.ratings)
    return (
      <>
        <h1>
          Partners <ProBadge />
        </h1>
        {insights?.failed ? (
          <Button onClick={retry}>Retry partner insights</Button>
        ) : (
          <p role="status">Checking your charts…</p>
        )}
      </>
    );
  return <PartnerReading {...{ p, q, save, d, guest, insights }} />;
}
function PartnerReading({ p, q, save, d, guest, insights }) {
  const [i, set] = useState(0),
    [reading, write] = useState("");
  useEffect(() => {
    const cancel = new AbortController();
    let active = true;
    write("");
    if (q && !guest)
      ai(
        "partner",
        p,
        { chart: chart(q), type: q.type },
        undefined,
        cancel.signal,
      )
        .then((t) => {
          if (active) write(t || "");
        })
        .catch(() => {});
    return () => {
      cancel.abort();
      active = false;
    };
  }, [p, q, guest, d.toDateString()]);
  if (!q)
    return (
      <>
        <h1>
          Partners <ProBadge />
        </h1>
        <div className="partnerIntro">
          <Heart size={22} />
          <span>
            Compare your charts to explore how you communicate and connect.
          </span>
        </div>
        <Details partner done={save} />
      </>
    );
  const a = chart(p),
    b = chart(q),
    m = web ? insights : match(p, q, d);
  return (
    <>
      <h1>
        {p.name} & {q.name} <ProBadge />
      </h1>
      <p>
        {a.sun} + {b.sun} · {q.type || "Connection"}
      </p>
      <Pills list={["Compatibility", "Styles", "Vibe check"]} i={i} set={set} />
      {i === 1 ? (
        <Rows
          items={styles.map(([t, ...v]) => [
            t,
            <div>
              {p.name} · {v[a.s % 4]}
              <br />
              {q.name} · {v[b.s % 4]}
            </div>,
          ])}
        />
      ) : (
        <>
          <section className="banner">
            <Heart className="mx-auto" />
            <h1>{i ? m.vibe : m.score}%</h1>
            {i ? m.summary : "Overall compatibility"}
            <small className="mt-2">
              Based on planetary angles.
              {!p.time || !q.time
                ? " Unknown times exclude precise Moon comparisons."
                : ""}
            </small>
          </section>
          {i ? (
            <article>
              {reading || m.strong + " " + m.summary.split(". ")[1]}
            </article>
          ) : (
            <Rows
              items={[
                ...["Love", "Communication", "Emotional harmony"].map(
                  (v, j) => [v, m.ratings[j] + "%"],
                ),
                ["Biggest strength", m.strong],
                ["Red flag", m.risk],
                [
                  reading ? "Best way to connect · AI" : "Best way to connect",
                  reading || "Take a walk and trade highlights from your day.",
                ],
                ["Today’s vibe", m.summary],
                ["This week", web ? m.week : relationshipWeek(p, q, d)],
              ]}
            />
          )}
        </>
      )}
      <Button
        variant="outline"
        className="mt-5"
        onClick={() => {
          set(0);
          write("");
          save(null);
        }}
      >
        <RefreshCw size={16} />
        Reset & try someone else
      </Button>
    </>
  );
}
function Trio({ p }) {
  const c = chart(p);
  return (
    <>
      <article className="rings birthTrio">
        {[c.sun, c.moon, c.rising].map((v, i) => (
          <div key={i}>
            <b className="glyph">{symbols[signs.indexOf(v)] || "—"}︎</b>
            <small>{["Sun", "Moon", "Rising"][i]}</small>
            {v}
            {c.targets[["Sun", "Moon", "Rising"][i]] == null && v !== "Unknown"
              ? "*"
              : ""}
          </div>
        ))}
      </article>
      {c.notes.length > 0 && (
        <small className="mt-3">{c.notes.join(" ")}</small>
      )}
      <details className="skyNote">
        <summary>
          <Sparkles size={16} />
          Birth chart positions
          <ChevronDown size={15} />
        </summary>
        {Object.entries(c.points).map(([name, x]) => (
          <div key={name} className="between py-1">
            <span>{name}</span>
            <b>
              {formatPoint(x)}
              {!p.time || c.notes.length ? " ≈" : ""}
            </b>
          </div>
        ))}
        <small>
          Tropical zodiac · {c.zone}.{" "}
          {c.notes.length
            ? "≈ Estimated positions. A star marks a sign or position excluded from precise comparisons."
            : ""}{" "}
          The dominant element counts all included placements, with Sun, Moon
          and Rising weighted twice.
        </small>
      </details>
    </>
  );
}
function Profile({
  betaPanel = undefined,
  plan = undefined,
  p,
  save,
  logout,
  guest = false,
  settings = undefined,
}) {
  const [i, set] = useState(0),
    [edit, toggle] = useState(false),
    c = chart(p),
    s = c.s,
    k = s % 4;
  if (edit)
    return (
      <>
        <h1>Edit profile</h1>
        <Details
          initial={p}
          done={async (v) => {
            if ((await save(v)) !== false) toggle(false);
          }}
        />
        <button onClick={() => toggle(false)}>Cancel</button>
      </>
    );
  return (
    <>
      <div className="between">
        <h1>
          {p.name} <ProBadge />
        </h1>
        <button aria-label="Edit profile" onClick={() => toggle(true)}>
          <Settings />
        </button>
      </div>
      <Trio p={p} />
      {plan && <Balance plan={plan} />}
      {betaPanel}
      <Pills
        list={["Profile", "Personality", "Luck & matches"]}
        i={i}
        set={set}
      />
      <Rows
        items={
          !i
            ? [
                ["Dominant element", c.element],
                ["Sun sign ruler", c.planet],
                ["Birth time zone", c.zone],
                [
                  "Birthday",
                  pretty(new Date(p.date + "T12:00"), {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  }),
                ],
                ["Birth time", p.time || "Unknown · Moon estimated at noon"],
                ["Birthplace", p.city],
              ]
            : i === 1
              ? [
                  [
                    "Core personality",
                    [
                      "Bold and independent",
                      "Reliable and patient",
                      "Curious and sociable",
                      "Intuitive and caring",
                    ][k],
                  ],
                  [
                    "Emotional style",
                    styles[4][(signs.indexOf(c.moon) % 4) + 1],
                  ],
                  [
                    "Communication",
                    styles[1][(Math.floor(c.points.Mercury / 30) % 4) + 1],
                  ],
                  [
                    "Love style",
                    [
                      "Spontaneous gestures",
                      "Practical support",
                      "Playful conversation",
                      "Emotional closeness",
                    ][Math.floor(c.points.Venus / 30) % 4],
                  ],
                  ["Decision making", styles[3][k + 1]],
                ]
              : [
                  [
                    "Lucky colors",
                    [
                      "Coral and gold",
                      "Sage and cream",
                      "Blue and lilac",
                      "Silver and teal",
                    ][k],
                  ],
                  ["Lucky numbers", [s + 1, s + 9, s + 17].join(", ")],
                  ["Gemstone", ["Ruby", "Emerald", "Opal", "Pearl"][k]],
                  ["Metal", ["Gold", "Copper", "Silver", "Platinum"][k]],
                  ["Day", ["Sunday", "Friday", "Wednesday", "Monday"][k]],
                  ["Direction", ["South", "North", "East", "West"][k]],
                  ["Element", elements[k]],
                  ["Planet", planets[s]],
                  [
                    "Best matches",
                    signs[(s + 4) % 12] + " and " + signs[(s + 8) % 12],
                  ],
                ]
        }
      />
      <small className="mt-5">
        Readings and scores are for reflection and entertainment.{" "}
        {cloud
          ? ""
          : web && !guest
            ? "Your profile, partner details, check-ins and last 40 chat messages are saved to your account."
            : "Demo mode uses local readings. Sign out to create a profile."}
      </small>
      {settings && !guest && (
        <button className="link mt-5" onClick={settings}>
          Account settings
        </button>
      )}
      <button className="flex gap-2 items-center my-6" onClick={logout}>
        <LogOut size={18} />
        Sign out
      </button>
    </>
  );
}
let db;
function Place({ v, set }) {
  const [list, show] = useState<any[]>([]),
    [error, msg] = useState("");
  useEffect(() => {
    if (v.lat != null || v.city.length < 2) return;
    const ctl = new AbortController();
    const id = setTimeout(async () => {
      try {
        if (google) {
          const r = await fetch(
            "https://places.googleapis.com/v1/places:autocomplete",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Goog-Api-Key": google,
              },
              body: JSON.stringify({
                input: v.city,
                includedPrimaryTypes: ["(cities)"],
              }),
              signal: ctl.signal,
            },
          );
          if (r.ok) {
            show(
              ((await r.json()).suggestions || []).map((x) => [
                x.placePrediction.text.text,
                null,
                null,
                x.placePrediction.placeId,
              ]),
            );
            return;
          }
        }
        db ??=
          (window as any).loonaCities?.() ??
          (await (await fetch("/cities.json")).json());
        const clean = (t) =>
          t
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
        const q = clean(v.city.trim());
        const hits = db
          .filter(([t]) => clean(t).startsWith(q))
          .sort((a, b) => a[0].indexOf(",") - b[0].indexOf(","));
        if (!ctl.signal.aborted) {
          show(hits.slice(0, 12));
          if (!hits.length) msg("Try a nearby city.");
        }
      } catch {
        if (!ctl.signal.aborted) msg("Unable to load cities. Try again.");
      }
    }, 250);
    return () => {
      ctl.abort();
      clearTimeout(id);
    };
  }, [v.city, v.lat]);
  async function select([city, lat, lon, id]) {
    if (id)
      try {
        const r = await (
          await fetch("https://places.googleapis.com/v1/places/" + id, {
            headers: {
              "X-Goog-Api-Key": google,
              "X-Goog-FieldMask": "location",
            },
          })
        ).json();
        lat = r.location.latitude;
        lon = r.location.longitude;
      } catch {
        msg("Could not find coordinates. Try again.");
        return;
      }
    set({ ...v, city, lat, lon });
    show([]);
  }
  return (
    <div>
      <input
        aria-label="Birthplace"
        placeholder="Search city of birth"
        value={v.city}
        onChange={(e) => {
          set({ ...v, city: e.target.value, lat: null, lon: null });
          show([]);
          msg("");
        }}
      />
      {list.map((x, i) => (
        <button
          type="button"
          className="block p-2 text-left"
          key={i}
          onClick={() => select(x)}
        >
          {x[0]}
        </button>
      ))}
      <small>
        {error ||
          (!google ? "Cities from GeoNames · CC BY 4.0" : "Powered by Google")}
      </small>
    </div>
  );
}
const blank = {
  ...demo,
  name: "",
  city: "",
  lat: null,
  lon: null,
  date: "",
  time: "",
};
const iso = () => new Date().toLocaleDateString("sv-SE");
const signupBlank = { ...blank, timeUnknown: false };
function complete(v: typeof signupBlank) {
  return !!(
    v.name.trim() &&
    v.date &&
    v.date >= "1900-01-01" &&
    v.date <= iso() &&
    v.city.trim() &&
    Number.isFinite(v.lat) &&
    Number.isFinite(v.lon) &&
    (v.time || v.timeUnknown)
  );
}
function BirthFields({ v, set }) {
  return (
    <div className="birthFields">
      <label>
        First name
        <input
          name="firstName"
          autoComplete="given-name"
          required
          maxLength={100}
          value={v.name}
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      </label>
      <label>
        Birth date
        <input
          name="birthDate"
          type="date"
          autoComplete="bday"
          min="1900-01-01"
          max={iso()}
          required
          value={v.date}
          onChange={(e) => set({ ...v, date: e.target.value })}
        />
      </label>
      <label>
        Birth time
        <input
          name="birthTime"
          type="time"
          disabled={v.timeUnknown}
          required={!v.timeUnknown}
          value={v.time}
          onChange={(e) => set({ ...v, time: e.target.value })}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          name="unknownTime"
          type="checkbox"
          checked={v.timeUnknown}
          onChange={(e) =>
            set({ ...v, timeUnknown: e.target.checked, time: "" })
          }
        />
        I don’t know my exact birth time
      </label>
      {v.timeUnknown && (
        <small>
          We’ll estimate positions at noon and leave out your Rising sign.
        </small>
      )}
      <div>
        <label>Birthplace</label>
        <Place v={v} set={set} />
        {v.lat == null && <small>Select a city from the suggestions.</small>}
      </div>
    </div>
  );
}
function Details({ initial = blank, partner = false, done }) {
  const [v, set] = useState(initial);
  function field(label, key, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          max={type === "date" ? iso() : undefined}
          min={type === "date" ? "1900-01-01" : undefined}
          required={key === "name" || key === "date"}
          value={v[key]}
          onChange={(e) => set({ ...v, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        done({ ...v, name: v.name.trim() });
      }}
    >
      {field(partner ? "Partner’s full name" : "Name", "name")}
      {field("Birth date", "date", "date")}
      {field("Birth time (optional)", "time", "time")}
      <div>
        <label>Birthplace</label>
        <Place v={v} set={set} />
      </div>
      {partner && field("Relationship type (optional)", "type")}
      <Button disabled={!v.name.trim() || v.lat == null}>
        {partner ? "Check compatibility" : "Save changes"}
      </Button>
    </form>
  );
}
const range = (n, start = 0) => Array.from({ length: n }, (_, i) => start + i),
  pad = (n) => String(n).padStart(2, "0");
function Wheel({ values, value, change, label }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const top = values.indexOf(value) * 44;
    if (Math.abs(ref.current.scrollTop - top) > 23) ref.current.scrollTop = top;
  }, [value, values.length]);
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      className="wheel"
      onScroll={(e) => {
        const x = values[Math.round(e.currentTarget.scrollTop / 44)];
        if (x != null && x !== value) change(x);
      }}
    >
      {values.map((x) => (
        <button
          key={x}
          role="option"
          aria-selected={x === value}
          onClick={() => {
            ref.current.scrollTop = values.indexOf(x) * 44;
            change(x);
          }}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
function Onboarding({ done }) {
  const [i, next] = useState(0),
    [v, set] = useState({ ...blank, date: "2000-01-01" }),
    [time, update] = useState(["12", "00", "PM"]),
    [skip, toggle] = useState(false);
  const [year, month, day] = v.date.split("-").map(Number),
    months = range(12).map((j) => pretty(new Date(2000, j), { month: "long" }));
  function date(y, m, d) {
    set({
      ...v,
      date: [y, pad(m), pad(Math.min(d, new Date(y, m, 0).getDate()))].join(
        "-",
      ),
    });
  }
  const p = {
    ...v,
    time: skip
      ? ""
      : pad((+time[0] % 12) + (time[2] === "PM" ? 12 : 0)) + ":" + time[1],
  };
  return (
    <motion.div
      key={i}
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      className="welcome"
    >
      <Logo />
      {i > 0 && (
        <button className="absolute left-5 top-6" onClick={() => next(i - 1)}>
          <ArrowLeft />
        </button>
      )}
      <h1>
        {
          [
            "Your daily cosmic guide",
            "What’s your name?",
            "When were you born?",
            "What time were you born?",
            "Where were you born?",
            i === 5 ? "You’re a " + chart(p).sun : "",
            "Your daily guidance",
            "Look ahead",
            "Follow your energy",
          ][i]
        }
      </h1>
      {i === 1 && (
        <input
          autoFocus
          placeholder="First name"
          value={v.name}
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      )}
      {i === 2 && (
        <div className="wheels">
          <Wheel
            label="Month"
            values={months}
            value={months[month - 1]}
            change={(x) => date(year, months.indexOf(x) + 1, day)}
          />
          <Wheel
            label="Day"
            values={range(new Date(year, month, 0).getDate(), 1)}
            value={day}
            change={(x) => date(year, month, x)}
          />
          <Wheel
            label="Year"
            values={range(new Date().getFullYear() - 1899, 1900).reverse()}
            value={year}
            change={(x) => date(x, month, day)}
          />
        </div>
      )}
      {i === 3 && (
        <>
          {!skip && (
            <div className="wheels">
              {[range(12, 1).map(pad), range(60).map(pad), ["AM", "PM"]].map(
                (a, j) => (
                  <Wheel
                    key={j}
                    values={a}
                    label={["Hour", "Minute", "Period"][j]}
                    value={time[j]}
                    change={(x) =>
                      update(time.map((t, k) => (k === j ? x : t)))
                    }
                  />
                ),
              )}
            </div>
          )}
          <label>
            <input
              type="checkbox"
              checked={skip}
              onChange={() => toggle(!skip)}
            />{" "}
            I don’t know my exact time
          </label>
        </>
      )}
      {i === 4 && <Place v={v} set={set} />}
      {i === 5 && (
        <>
          <Trio p={p} />
          <p>
            {chart(p).element} · {chart(p).planet} {"♂♀☿☾☉☿♀♇♃♄♅♆"[chart(p).s]}
          </p>
          {v.date} · {p.time || "Unknown time"} · {v.city}
        </>
      )}
      {i >= 6 && (
        <div className="insight">
          <div>
            {
              [
                "Start with a thought and a few small things to try.",
                "Explore your week, month and year in Forecast.",
                "Check your daily scores for wealth, health and love.",
              ][i - 6]
            }
          </div>
        </div>
      )}
      <Button
        aria-label="Continue"
        disabled={
          (i === 1 && !v.name.trim()) ||
          (i === 2 && v.date > iso()) ||
          (i === 4 && v.lat == null)
        }
        onClick={() =>
          i === 8 ? done({ ...p, name: p.name.trim() }) : next(i + 1)
        }
      >
        {!i ? "Get Started" : i === 8 ? "Meet Loona" : <ArrowRight />}
      </Button>
    </motion.div>
  );
}
async function verify(email: string, pass: string, signup: boolean) {
  const id = "account:" + email,
    existing = JSON.parse(local[id] || "null");
  if (signup && existing) throw Error("That email is already registered.");
  const salt =
    existing?.salt || Array.from(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const hash = String(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: new Uint8Array(salt),
          iterations: 600000,
          hash: "SHA-256",
        },
        key,
        256,
      ),
    ),
  );
  if (signup) local[id] = JSON.stringify({ salt, hash });
  else if (existing?.hash !== hash)
    throw Error("Check your email and password.");
}
function Auth({ login }) {
  const [birth, setBirth] = useState(signupBlank);
  const [signup, change] = useState(web),
    [error, msg] = useState(""),
    [busy, wait] = useState(false);
  return (
    <div className={web ? "entry" : "welcome"}>
      <Logo />
      {web ? (
        <section className="insight">
          <strong>
            <Sparkles size={16} />
            Daily astrology
          </strong>
          <div>
            Your daily
            <br />
            cosmic guide
          </div>
        </section>
      ) : (
        "Your daily cosmic guide"
      )}
      <h1>{signup ? "Create account" : "Welcome back"}</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          const f = new FormData(e.currentTarget),
            email = String(f.get("email")).toLowerCase().trim(),
            password = String(f.get("password"));
          try {
            if (signup && !complete(birth))
              throw Error("Complete your birth details first.");
            if (cloud) {
              const { data, error } = signup
                ? await cloud.auth.signUp({
                    email,
                    password,
                    options: { data: { birth } },
                  })
                : await cloud.auth.signInWithPassword({ email, password });
              if (error) throw error;
              if (!data.session)
                msg("Check your email to confirm your account.");
            } else {
              await verify(email, password, signup);
              if (signup) local["profile:" + email] = JSON.stringify(birth);
              login(email);
            }
          } catch (e) {
            msg(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <input
          type="email"
          name="email"
          aria-label="Email"
          autoComplete="email"
          placeholder="Email"
          required
        />
        <input
          name="password"
          aria-label="Password"
          autoComplete={signup ? "new-password" : "current-password"}
          type="password"
          placeholder="Password · 8+ characters"
          minLength={8}
          required
        />
        {signup && <BirthFields v={birth} set={setBirth} />}
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy || (signup && !complete(birth))}>
          {signup ? "Sign up" : "Sign in"}
        </Button>
      </form>
      <button
        className="link"
        onClick={() => {
          change(!signup);
          msg("");
        }}
      >
        {signup ? "Already registered? Sign in" : "New here? Sign up"}
      </button>
      {!cloud && (
        <>
          {web ? (
            <small>
              Private preview · Use a test email and a unique password.
              Profiles, partner details and recent chats are saved on this
              server.
            </small>
          ) : (
            <small>Demo accounts are saved on this device only.</small>
          )}
          <button
            className={web ? "demoBtn" : ""}
            onClick={() => login("demo")}
          >
            Explore demo
          </button>
        </>
      )}
    </div>
  );
}
function App() {
  const [id, user] = useState(cloud ? "" : (local.session ?? "demo")),
    [p, profile] = useState<Person>(),
    [q, partner] = useState<Person>(),
    [tab, go] = useState(0),
    [d, now] = useState(new Date()),
    [loading, load] = useState(true),
    [error, msg] = useState("");
  useEffect(() => {
    const t = setInterval(() => now(new Date()), 30000);
    const sub = cloud?.auth.onAuthStateChange((_, s) => {
      user(s?.user.id || "");
      if (!s) load(false);
    });
    return () => {
      clearInterval(t);
      sub?.data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    let active = true;
    async function init() {
      if (!id) {
        if (!cloud) load(false);
        return;
      }
      load(true);
      let v;
      if (cloud) {
        const { data, error } = await cloud
          .from("profiles")
          .select("details")
          .eq("id", id)
          .maybeSingle();
        if (error) {
          msg(error.message);
          return;
        }
        v = data?.details;
      } else
        v =
          JSON.parse(local["profile:" + id] || "null") ||
          (id === "demo" ? demo : null);
      if (active) {
        profile(v);
        partner(JSON.parse(local["partner:" + id] || "null"));
        load(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, id, p, q]);
  async function save(v) {
    if (cloud) {
      const { error } = await cloud.from("profiles").upsert({ id, details: v });
      if (error) {
        msg(error.message);
        return;
      }
    } else local["profile:" + id] = JSON.stringify(v);
    profile(v);
  }
  const logout = async () => {
    if (cloud) await cloud.auth.signOut();
    sessionStorage.removeItem("chat");
    local.removeItem("weather");
    local.session = "";
    user("");
    profile(null);
    partner(null);
    go(0);
  };
  const screen = loading ? (
    <p>Loading Loona…</p>
  ) : !id ? (
    <Auth
      login={(v) => {
        local.session = v;
        user(v);
      }}
    />
  ) : !p ? (
    <Onboarding done={save} />
  ) : (
    [
      <Today {...{ p, q, d, go }} />,
      <Forecast {...{ p, d }} />,
      <Chat p={p} />,
      <Partners
        {...{ p, q, d }}
        save={(v) => {
          local["partner:" + id] = JSON.stringify(v);
          partner(v);
        }}
      />,
      <Profile {...{ p, save, logout }} />,
    ][tab]
  );
  return (
    <main>
      {error && (
        <p role="alert">
          {error} <button onClick={() => location.reload()}>Retry</button>
        </p>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab + "-" + !!p + "-" + id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {screen}
        </motion.div>
      </AnimatePresence>
      {id && p && (
        <nav>
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return (
              <button
                key={t}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <span>
                  <Icon size={i === 2 ? 26 : 23} />
                </span>
                {t}
              </button>
            );
          })}
        </nav>
      )}
    </main>
  );
}
const web = (import.meta as any).env.VITE_WEB === "1";
async function request(path: string, body?: any) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Loona": "web",
            ...sessionHeaders(),
          },
          body: JSON.stringify(body),
        }
      : { headers: sessionHeaders() },
  );
  const payload = await res.json();
  if (!res.ok) throw Error(payload.error || "Please try again.");
  if (
    path === "signup" ||
    path === "login" ||
    path === "logout" ||
    (path === "session" && !payload)
  ) {
    sessionStorage.removeItem("loonaTab");
    if (payload?.tabSession) {
      sessionStorage.setItem("loonaTab", payload.tabSession);
      delete payload.tabSession;
    }
  }
  return payload;
}
function aiName(provider: string) {
  return provider === "openrouter" ? "Qwen3-235B via OpenRouter and its inference providers" :
    provider === "claude" ? "Anthropic (Claude Sonnet)" :
    provider === "gemini" ? "Google Gemini" :
    provider === "local" ? "Loona’s local model" : "The configured AI provider";
}
function PreviewInfo({ provider }) {
  return (
    <details className="previewInfo">
      <summary>Privacy &amp; terms</summary>
      <h3>Using the private beta</h3>
      <p>
        Loona provides astrology readings for entertainment and reflection. AI
        replies can be inaccurate. Use your own judgment and seek qualified help
        for health, financial or legal decisions.
      </p>
      <p>
        Use fictional details for testing. Only enter someone else’s details
        with permission. Keep your password private and use this preview without
        disrupting other users.
      </p>
      <h3>What Loona saves</h3>
      <p>
        This server stores your email, a salted password hash, verification
        status, session records, any birth details you add, your most recent
        partner, daily focus, any earlier AI preferences, up to 40 chat
        messages, moods, journal entries, ritual completions and reminder
        settings. Forecast and check-in notifications are optional. Browser push
        uses your browser’s push service. A forecast can appear on your lock
        screen if you enable previews. Loona stores the subscription for this
        session. Profile and message text is readable in the database. The
        server operator can access it.
      </p>
      <p>
        Loona calculates charts on the server. {aiName(provider)} receives calculated placements, sky context and, for chat, your
        question, recent exchanges and relevant older messages. Partner readings
        include the other person’s signs and relationship type. Loona excludes
        account emails, raw birth details and journal entries from AI requests
        unless you include them in chat. Some readings are cached in memory. If you submit feedback the beta admin can see your message and
        email.
      </p>
      <h3>Beta question review</h3>
      <p>Beta admins can search and export submitted Ask Loona questions (including failed and declined messages) and answers for quality analysis. For quality comparisons, the admin may send a question, the original chart prompt and relevant history to Google Gemini, Anthropic and Qwen running in the admin browser or on Loona’s Qwen server. Claude may score the answers. Admins can also send the same context through OpenRouter to Google for a Gemini reply and to OpenAI with the answers for scoring. Loona also counts app interactions in five-minute intervals and records AI request totals, token usage and failures for 90 days. The log includes this context, comparisons, a user code, time, AI model and response time. Text can identify you. Entries expire after 90 days. Clearing chat or deleting your account removes the live log entries. Exports and backups may retain copies.</p>
      <h3>Other services</h3>
      <p>
        When email delivery is enabled, Resend processes your email address and
        verification or recovery message. Codes expire after 10 minutes. The
        city directory is bundled with Loona. If Google Places is enabled,
        Google receives birthplace searches.
      </p>
      <p>
        If you allow weather access, your browser sends coordinates to
        Open-Meteo and BigDataCloud. It caches the result and coordinates
        locally until you sign out. Clear site data and revoke location
        permission to remove access.
      </p>
      <h3>Your choices</h3>
      <p>
        Use Profile to edit your details and Partners to reset your partner.
        Profile → Account settings lets you change your password or delete your
        account. Deletion removes active account records and sessions. Separate
        backups may retain older copies. Sign-in uses a cookie for up to 14 days
        or a two-hour tab session if cookies are blocked.
      </p>
    </details>
  );
}

const adminRoute = location.pathname.replace(/\/$/, "") === "/admin";
function WebAuth({ login }) {
  const [access, configure] = useState({ beta: true, email: false, provider: "" });
  const [invite, setInvite] = useState("");
  useEffect(() => {
    request("access")
      .then((v) => {
        if (typeof v.beta === "boolean") configure(v);
      })
      .catch(() => {});
  }, []);
  const [revealed, reveal] = useState(false);
  const [birth, setBirth] = useState(signupBlank),
    [details, showDetails] = useState(false);
  const [mode, setMode] = useState(adminRoute ? "login" : "signup"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [challenge, challengeSent] = useState(false),
    [message, notify] = useState(""),
    [busy, wait] = useState(false),
    [cooldown, tick] = useState(0);
  const signup = mode === "signup",
    forgot = mode === "forgot",
    reset = mode === "reset";
  useEffect(() => {
    if (cooldown) {
      const id = setTimeout(() => tick(cooldown - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [cooldown]);
  function switchMode(next, notice = "") {
    setMode(next);
    reveal(false);
    window.scrollTo(0, 0);
    showDetails(false);
    setBirth(signupBlank);
    setPassword("");
    setCode("");
    challengeSent(false);
    notify(notice);
    tick(0);
  }
  async function send(resend = false) {
    if (busy) return;
    if (signup && !details) {
      if (access.beta) {
        wait(true);
        try {
          await request("invite-check", { email, invite });
        } catch (e) {
          notify(e.message);
          return;
        } finally {
          wait(false);
        }
      }
      showDetails(true);
      notify("");
      window.scrollTo(0, 0);
      return;
    }
    if (signup && !complete(birth)) {
      notify("Complete your birth details first.");
      return;
    }
    wait(true);
    notify("");
    try {
      const mail = email.trim().toLowerCase();
      if (forgot || (resend && reset)) {
        await request("forgot", { email: mail });
        switchMode("reset");
        tick(60);
      } else if (reset) {
        await request("reset", { email: mail, password, code });
        switchMode(
          "login",
          "Password updated. Sign in with your new password.",
        );
      } else {
        const result = await request(mode, {
          email: mail,
          password,
          allowTabSession: true,
          profile: signup ? birth : undefined,
          invite: signup ? invite : undefined,
          code: resend ? "" : code,
        });
        if (result.challenge) {
          challengeSent(true);
          setCode("");
          tick(60);
        } else login(result);
      }
    } catch (e) {
      notify(e.message);
    } finally {
      wait(false);
    }
  }
  const checking = challenge || reset;
  if (details && !checking)
    return (
      <div className="entry birthEntry">
        <Logo />
        <div className="stepLine">
          <span /> Step 2 of 2 <span />
        </div>
        <h1>Your birth details</h1>
        <p>
          Loona uses these details to calculate your chart and personalize your
          daily forecast.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <BirthFields v={birth} set={setBirth} />
          {message && <p role="alert">{message}</p>}
          <Button disabled={busy || !complete(birth)}>
            {busy ? "Please wait…" : "Sign up"}
          </Button>
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              showDetails(false);
              notify("");
            }}
          >
            Back to email
          </button>
        </form>
      </div>
    );
  return (
    <div className="entry access">
      <Logo />
      <section className="insight">
        <strong>
          <Sparkles size={16} />
          Daily astrology
        </strong>
        <div>
          Your daily
          <br />
          cosmic guide
        </div>
      </section>
      <h1>
        {challenge
          ? "Verify your email"
          : reset
            ? "Set a new password"
            : forgot
              ? "Forgot password?"
              : signup
                ? "Create account"
                : "Welcome back"}
      </h1>
      {signup && !checking && (
        <small className="stepCopy">
          {access.beta
            ? "Invite-only beta · Pro included at no charge"
            : "Step 1 of 2 · Birth details come next"}
        </small>
      )}
      {checking && (
        <p>
          {reset
            ? "If an account exists, we sent a code to"
            : "Enter the code sent to"}{" "}
          <b>{email}</b>. It expires in 10 minutes.
        </p>
      )}
      {forgot && <p>Enter your account email to request a reset code.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {signup && !checking && access.beta && (
          <div className="authField">
            <LockKeyhole size={19} />
            <input
              aria-label="Invite code"
              name="invite"
              type="text"
              placeholder="Invite code"
              autoComplete="off"
              spellCheck={false}
              required
              maxLength={64}
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
            />
          </div>
        )}
        {!checking && (
          <div className="authField">
            <Mail size={19} />
            <input
              type="email"
              name="email"
              autoComplete="email"
              aria-label="Email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        )}
        {checking && (
          <input
            key="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Email code"
            placeholder="8-digit email code"
            pattern="[0-9]{8}"
            maxLength={8}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}
        {!challenge && !forgot && (
          <div className="authField">
            <LockKeyhole size={19} />
            <input
              type={revealed ? "text" : "password"}
              name="password"
              aria-label="Password"
              placeholder={
                reset
                  ? "New password · 8+ characters"
                  : "Password · 8+ characters"
              }
              autoComplete={
                signup || reset ? "new-password" : "current-password"
              }
              minLength={8}
              maxLength={256}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={revealed ? "Hide password" : "Show password"}
              onClick={() => reveal(!revealed)}
            >
              {revealed ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        )}
        {message && <p role="alert">{message}</p>}
        <Button disabled={busy}>
          {busy
            ? "Please wait…"
            : challenge
              ? "Verify email"
              : reset
                ? "Reset password"
                : forgot
                  ? "Send reset code"
                  : signup
                    ? "Continue"
                    : "Sign in"}
          {!busy && <ArrowRight size={18} />}
        </Button>
      </form>
      {checking && (
        <button
          className="link mb-3"
          disabled={busy || cooldown > 0}
          onClick={() => send(true)}
        >
          {cooldown ? "Resend in " + cooldown + "s" : "Resend code"}
        </button>
      )}
      {mode === "login" && !challenge && access.email && (
        <button
          disabled={busy}
          className="link"
          onClick={() => switchMode("forgot")}
        >
          Forgot password?
        </button>
      )}
      <button
        className="link"
        disabled={busy}
        onClick={() =>
          switchMode(checking || forgot ? "login" : signup ? "login" : "signup")
        }
      >
        {checking || forgot
          ? "Back to sign in"
          : signup
            ? "Already registered? Sign in"
            : "New here? Sign up"}
      </button>
      {!checking && !forgot && (
        <>
          {!access.beta && (
            <button
              disabled={busy}
              className="demoBtn"
              onClick={() => login("demo")}
            >
              Explore demo <ArrowUpRight size={16} />
            </button>
          )}
          <small>
            Private beta · Use a unique password. Your profile, partner details
            and chats are saved on this server.
            {" "}{aiName(access.provider)} processes chart placements, partner signs and relevant chat messages for readings. Avoid sensitive details.
          </small>
          <PreviewInfo provider={access.provider} />
        </>
      )}
    </div>
  );
}
function AccountSettings({ account, close, finish }) {
  const [provider, setProvider] = useState("");
  useEffect(() => {
    request("access").then(v => setProvider(v.provider)).catch(() => {});
  }, []);
  const [action, choose] = useState(""),
    [error, msg] = useState(""),
    [busy, wait] = useState(false);
  const deleting = action === "delete";
  return (
    <>
      <button className="link" onClick={close} disabled={busy}>
        <ArrowLeft size={16} />
        Back to Profile
      </button>
      <h1>
        {deleting
          ? "Delete account?"
          : action
            ? "Change password"
            : "Account settings"}
      </h1>
      {!action ? (
        <div className="flex flex-col gap-4">
          <Button variant="outline" onClick={() => choose("change")}>
            Change password
          </Button>
          <button className="text-red-800" onClick={() => choose("delete")}>
            Delete account
          </button>
          <PreviewInfo provider={provider} />
        </div>
      ) : (
        <>
          <p>
            {deleting
              ? "This permanently deletes your account, birth profile, saved partner, chat history and daily entries from the active database. You will be signed out everywhere."
              : "Changing your password signs you out on all devices."}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              wait(true);
              try {
                await request("account", {
                  action,
                  id: account.id,
                  password: f.get("current"),
                  nextPassword: f.get("new"),
                });
                finish(
                  deleting
                    ? "Account deleted."
                    : "Password changed. Please sign in again.",
                );
              } catch (e) {
                msg(e.message);
                wait(false);
              }
            }}
          >
            <input
              name="current"
              placeholder="Current password"
              aria-label="Current password"
              type="password"
              autoComplete="current-password"
              required
            />
            {deleting ? (
              <label>
                <input required type="checkbox" /> I understand this cannot be
                undone.
              </label>
            ) : (
              <input
                type="password"
                name="new"
                minLength={8}
                maxLength={256}
                placeholder="New password · 8+ characters"
                autoComplete="new-password"
                required
              />
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy} className={deleting ? "bg-red-800" : ""}>
              {deleting ? "Permanently delete account" : "Save new password"}
            </Button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                choose("");
                msg("");
              }}
            >
              Cancel
            </button>
          </form>
        </>
      )}
    </>
  );
}
function WebApp() {
  useMobileViewport();
  const [answering, setAnswering] = useState(false);
  const [setup, showSetup] = useState(""),
    [account, set] = useState<any>(),
    [tab, go] = useState(0),
    [d, now] = useState(new Date()),
    [error, msg] = useState("");
  const [unread, markUnread] = useState(false);
  const [forecastTab, selectForecast] = useState(0);
  const plan = usePlan(account?.id, request, (action) =>
    showSetup(action === "topup" ? "topup" : "plans"),
  );
  useEffect(() => {
    if (tab !== 1) selectForecast(0);
    if (tab >= 1) plan?.refresh();
  }, [tab]);
  const previousChat = useRef<{ id: string; chat: any[] }>();
  useEffect(() => {
    const old = previousChat.current;
    if (tab === 2 || !account || old?.id !== account.id) markUnread(false);
    else if (
      old.chat !== account.chat &&
      account.chat?.at(-1)?.role === "assistant"
    )
      markUnread(true);
    previousChat.current = account
      ? { id: account.id, chat: account.chat }
      : undefined;
  }, [tab, account?.id, account?.chat]);
  useEffect(()=>{
    if(!account?.beta || setup==="beta" || (adminRoute && account.admin))return;
    let last=0;
    function touch(){
      if(document.hidden||Date.now()-last<60000)return;
      last=Date.now();
      request("activity",{}).catch(()=>{});
    }
    const events=["pointerdown","keydown","visibilitychange","scroll"];
    touch();
    events.forEach(e=>document.addEventListener(e,touch,{passive:true}));
    return ()=>events.forEach(e=>document.removeEventListener(e,touch));
  },[account?.id,setup==="beta"]);
  const daily = useDaily(account, d, request);
  useEffect(() => {
    if (account?.admin && adminRoute) showSetup("beta");
    else if (account && location.hash === "#check-in") {
      showSetup("daily");
      history.replaceState(null, "", location.pathname);
    }
  }, [account?.id]);
  useEffect(() => {
    request("session")
      .then(set)
      .catch(() => msg("Unable to reach Loona."));
    const timer = setInterval(() => now(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [setup, tab, account?.id, account?.profile, account?.partner]);
  const [notice, announce] = useState("");
  function clearAccount(text) {
    sessionStorage.removeItem("loonaTab");
    local.removeItem("weather");
    msg("");
    showSetup("");
    setAnswering(false);
    set(null);
    go(0);
    announce(text);
  }
  async function logout() {
    try {
      if (account.id !== "demo") await request("logout", {});
      clearAccount("");
    } catch {
      msg("Sign out failed. Check your connection.");
    }
  }
  async function save(field, value) {
    try {
      if (account.id !== "demo")
        await request("save", { id: account.id, field, value });
      set((a) => (a?.id === account.id ? { ...a, [field]: value } : a));
      if (field === "profile") {
        showSetup("");
        go(0);
      }
      msg("");
      return true;
    } catch (e) {
      msg(e.message);
      return false;
    }
  }
  const p = account?.profile,
    q = account?.partner;
  const [report, setReport] = useState<any>(),
    [attempt, retry] = useState(0);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
    day = d.toDateString();
  const pro =
    plan?.current?.pro &&
    (!plan.current.canceled || plan.current.end > Date.now());
  const canRead = !!(p && q && pro);
  const insights =
    canRead &&
    report?.q === q &&
    report.p === p &&
    report.day === day &&
    report.zone === zone
      ? report.data
      : null;
  useEffect(() => {
    let active = true;
    setReport(null);
    if (canRead)
      request("partner-insights", { id: account.id, zone })
        .then((data) => {
          if (active) setReport({ p, q, zone, day, data });
        })
        .catch(() => {
          if (active) setReport({ p, q, zone, day, data: { failed: true } });
        });
    return () => {
      active = false;
    };
  }, [account?.id, canRead, p, q, day, zone, attempt]);
  return (
    <ProAccess.Provider value={!!pro}>
      <main>
        {notice && !account && <p role="status">{notice}</p>}
        {error && (
          <div role="alert" className="webError">
            {error} <button onClick={() => location.reload()}>Reload</button>
          </div>
        )}
        {account && !setup && (
          <ForecastNotice
            daily={daily}
            d={d}
            p={p}
            open={() => {
              go(0);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {account && !setup && daily.due && (
          <div className="due">
            <button onClick={() => showSetup("daily")}>
              {p?.name?.split(" ")[0]}, take a moment for your daily check-in →
            </button>
            <button aria-label="Dismiss reminder" onClick={daily.dismiss}>
              <X size={17} />
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={(account?.id || "start") + tab + !!p + setup}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            {account === undefined ? (
              <Logo />
            ) : !account ? (
              <WebAuth
                login={(v) =>
                  set(
                    v === "demo" ? { id: "demo", profile: demo, chat: [] } : v,
                  )
                }
              />
            ) : setup === "beta" && account.beta ? (
              <BetaPanel
                account={account}
                request={request}
                close={() => {
                  if (adminRoute) history.replaceState(null, "", "/");
                  showSetup("");
                  go(4);
                }}
              />
            ) : (setup === "plans" || setup === "topup") && plan ? (
              <Plans
                plan={plan}
                topup={setup === "topup"}
                close={() => showSetup("")}
              />
            ) : setup === "notifications" ? (
              <NotificationSettings
                daily={daily}
                p={p}
                d={d}
                close={() => showSetup("")}
              />
            ) : setup === "daily" ? (
              <Daily
                changeFocus={(focus) =>
                  save("preferences", {
                    tone: account.preferences?.tone || "Warm",
                    goal: account.preferences?.goal || "",
                    focus,
                  })
                }
                forget={() =>
                  save("preferences", {
                    tone: "Warm",
                    goal: "",
                    focus: account.preferences?.focus || "Balanced",
                  })
                }
                daily={daily}
                account={account}
                close={() => showSetup("")}
              />
            ) : setup === "settings" ? (
              <AccountSettings
                account={account}
                close={() => showSetup("")}
                finish={clearAccount}
              />
            ) : setup ? (
              <>
                <button
                  className="link ml-auto"
                  onClick={() => {
                    showSetup("");
                    go(0);
                  }}
                >
                  Back to Today
                </button>
                {setup === "guided" ? (
                  <Onboarding done={(v) => save("profile", v)} />
                ) : (
                  <>
                    <h1>Your birth details</h1>
                    <Details done={(v) => save("profile", v)} />
                  </>
                )}
              </>
            ) : tab === 3 && !pro ? (
              <PartnerLock guest={account.id === "demo"} plan={plan} />
            ) : !p && (tab === 3 || tab === 4) ? (
              <>
                <Logo />
                <h1>{tab === 3 ? "Partners" : "Your profile"}</h1>
                <p>
                  {tab === 3
                    ? "Set up your chart to compare it with a partner’s."
                    : "Add your birth details to personalize Today, your forecasts and Ask Loona."}
                </p>
                <div className="flex flex-col gap-3 my-6">
                  <Button onClick={() => showSetup("quick")}>
                    Set up my chart
                  </Button>
                  <Button variant="outline" onClick={() => showSetup("guided")}>
                    Guided setup
                  </Button>
                  <button onClick={() => go(0)}>Back to Today</button>
                </div>
                <button
                  className="link mb-4"
                  onClick={() => showSetup("settings")}
                >
                  Account settings
                </button>
                <button className="link" onClick={logout}>
                  <LogOut size={16} />
                  Sign out
                </button>
              </>
            ) : (
              [
                <Today
                  insights={insights?.ratings ? insights : null}
                  daily={daily}
                  openDaily={() => showSetup("daily")}
                  openNotifications={() => showSetup("notifications")}
                  {...{ p, q, d, go }}
                  personalize={() => showSetup("quick")}
                  guest={account.id === "demo"}
                />,
                <Forecast
                  {...{ p, d, plan, pro }}
                  initial={forecastTab}
                  select={selectForecast}
                />,
                null,
                <Partners
                  insights={insights}
                  retry={() => retry((n) => n + 1)}
                  guest={account.id === "demo"}
                  {...{ p, q, d }}
                  save={(v) => save("partner", v)}
                />,
                <Profile
                  betaPanel={
                    account.beta && (
                      <Button
                        variant="outline"
                        className="w-full mb-3"
                        onClick={() => showSetup("beta")}
                      >
                        {account.admin ? "Beta admin" : "Beta feedback"}
                      </Button>
                    )
                  }
                  plan={plan}
                  settings={() => showSetup("settings")}
                  p={p}
                  save={(v) => save("profile", v)}
                  logout={logout}
                  guest={account.id === "demo"}
                />,
              ][tab]
            )}
          </motion.div>
        </AnimatePresence>
        {account && (
          <Chat
            beta={account.beta}
            plan={plan}
            key={account.id}
            active={!setup && tab === 2}
            onBusy={setAnswering}
            p={p}
            initial={account.chat}
            guest={account.id === "demo"}
            persist={(v) => save("chat", v)}
          />
        )}
        {account && !setup && (
          <>
            <div className="sr-only" role="status">
              {unread
                ? "Your Loona reply is ready."
                : answering && tab !== 2
                  ? "Loona is writing a reply."
                  : ""}
            </div>
            <nav aria-label="Main navigation">
              {tabs.map((t, i) => {
                const Icon = i === 3 && !pro ? LockKeyhole : icons[i];
                return (
                  <button
                    key={t}
                    aria-current={tab === i ? "page" : undefined}
                    onClick={() =>
                      i === tab
                        ? (document.querySelector(".chatThread") || window).scrollTo({
                            top: 0,
                            behavior: matchMedia(
                              "(prefers-reduced-motion: reduce)",
                            ).matches
                              ? "instant"
                              : "smooth",
                          })
                        : go(i)
                    }
                  >
                    <span
                      className={
                        i !== 2
                          ? ""
                          : unread
                            ? "newReply"
                            : answering
                              ? "answering"
                              : ""
                      }
                    >
                      <Icon size={i === 2 ? 26 : 23} />
                    </span>
                    {t}
                  </button>
                );
              })}
            </nav>
          </>
        )}
      </main>
    </ProAccess.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user">
    {web ? <WebApp /> : <App />}
  </MotionConfig>,
);
