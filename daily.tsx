import React, { useState, useEffect } from "react";
import { DateTime } from "luxon";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Check,
  Flower2,
  CloudRain,
  Cloud,
  CloudSun,
  Sun,
  Sunrise,
  Trash2,
} from "lucide-react";
import { Button } from "./button";
import { dayInfo } from "./astro.mjs";
const moods = ["", "Low", "Heavy", "Okay", "Good", "Great"];
const icons = [CloudRain, Cloud, CloudSun, Sunrise, Sun];
const rituals = {
  Career: [
    "Set a two-minute timer. Start the task you keep moving to tomorrow.",
    "Write the first line of a project you want to begin.",
    "Close one distracting tab and choose your next small milestone.",
  ],
  Relationships: [
    "Send someone a specific thank-you for a small kindness.",
    "Ask a friend what made them smile this week.",
    "Write one honest sentence you want to say to someone.",
  ],
  Wellbeing: [
    "Relax your shoulders and notice three sounds around you.",
    "Step away from the screen and stretch for one minute.",
    "Take five slow sips of water and pause between each one.",
  ],
  Balanced: [
    "Look outside for a minute and notice three colors.",
    "Put one thing back in its place and take a slow breath.",
    "Write down one thing you can leave for tomorrow.",
    "Send a short note to someone you appreciate.",
  ],
};
const blank = { mood: 0, note: "", ritual: "", revision: 0 };
export function useDaily(account, d, request) {
  const day = DateTime.fromJSDate(d).toISODate(),
    id = account?.id;
  const [data, set] = useState<any>({}),
    [hidden, hide] = useState("");
  const [demo, setDemo] = useState<any>({});
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (!id) {
      set({});
      setDemo({});
      hide("");
      return;
    }
    let active = true;
    const load = () => {
      if (id === "demo") return;
      request("daily", { id, day, action: "read" })
        .then((result) => {
          if (active) set({ ...result, id, day });
        })
        .catch(() => {
          if (active) set({ failed: true, id, day });
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [id, day, refresh]);
  const current =
    id === "demo"
      ? { entries: Object.values(demo) }
      : data.id === id && data.day === day
        ? data
        : {};
  const entry = current.entries?.find((e) => e.day === day);
  const reminder = current.reminder;
  const due =
    reminder &&
    !reminder.push &&
    !entry &&
    hidden !== day &&
    DateTime.fromJSDate(d).setZone(reminder.zone).toFormat("HH:mm") >=
      reminder.time;
  return {
    id,
    day,
    current,
    entry,
    reminder,
    due,
    dismiss: () => hide(day),
    demo,
    setDemo,
    request,
    refresh: () => reload((n) => n + 1),
  };
}
export function DailyCard({ daily, open }) {
  const e = daily.entry;
  return (
    <button className="dayCard" onClick={open}>
      <span>
        <BookOpen size={21} />
      </span>
      <div>
        <b>Daily check-in</b>
        <small>
          {e
            ? [
                e.mood ? moods[e.mood] : null,
                e.note ? "Journal saved" : null,
                e.ritual ? "Ritual done" : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "Mood · Journal · Today’s ritual"}
        </small>
      </div>
      <ChevronRight size={18} />
    </button>
  );
}
export function Reminders({ daily }) {
  const { reminder, id, request, current } = daily;
  const [time, pick] = useState(reminder?.time || "09:00"),
    [push, choose] = useState(!!reminder?.push),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  async function save(off = false) {
    lock(true);
    say("");
    try {
      let subscription = null;
      if (!off && push) {
        subscription = await subscribe(current.publicKey);
      }
      await request("daily", {
        id,
        action: "remind",
        time: off ? null : time,
        zone,
        subscription,
      });
      if (off) choose(false);
      daily.refresh();
      say(off ? "Reminder off." : "Reminder saved.");
    } catch (e) {
      say(
        e.name === "Error" ? e.message : "Push unavailable here. Try In app.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details className="remind">
      <summary>
        <Bell size={17} />
        Check-in reminder <span>{reminder ? reminder.time : "Off"}</span>
      </summary>
      {id === "demo" ? (
        <p>Sign in to set a reminder.</p>
      ) : (
        <>
          <label>
            Time · {zone}
            <input
              type="time"
              value={time}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <div className="modes">
            {["In app", "Browser push"].map((s, i) => (
              <button
                key={s}
                aria-pressed={push === !!i}
                onClick={() => choose(!!i)}
              >
                {s}
              </button>
            ))}
          </div>
          <small>
            {push
              ? "Requires browser permission and an awake server. Your focus may shape lock-screen text. On iPhone, add Loona to your Home Screen first."
              : "A banner appears in Loona after your chosen time."}{" "}
            Skips days you’ve checked in. Ends when this session expires or you
            sign out.
            {reminder && " Current schedule uses " + reminder.zone + "."}
          </small>
          <div className="flex gap-3 mt-3">
            <Button disabled={busy || !time} onClick={() => save()}>
              Save reminder
            </Button>
            {reminder && (
              <button disabled={busy} onClick={() => save(true)}>
                Turn off
              </button>
            )}
          </div>
          <small role="status">{message}</small>
        </>
      )}
    </details>
  );
}
export function Daily({ daily, account, close, changeFocus, forget }) {
  const { day: today, id, current, request } = daily;
  const [end, week] = useState(today),
    [day, select] = useState(today),
    [rows, load] = useState<any[]>(null),
    [draft, edit] = useState(blank),
    [busy, lock] = useState(false),
    [notice, say] = useState(""),
    [attempt, retry] = useState(0);
  const dates = Array.from({ length: 7 }, (_, i) =>
    DateTime.fromISO(end).minus({ days: 6 - i }),
  );
  const date = DateTime.fromISO(day),
    info = dayInfo(account.profile, date.toJSDate());
  const saved = rows?.find((r) => r.day === day) || blank;
  const dirty = ["mood", "note", "ritual"].some((k) => draft[k] !== saved[k]);
  const pool =
    rituals[
      draft.mood && draft.mood <= 2
        ? "Wellbeing"
        : account.preferences?.focus || "Balanced"
    ];
  const ritual =
    draft.ritual || pool[(date.ordinal + info.moon.length) % pool.length];
  const prompt =
    draft.mood && draft.mood <= 2
      ? "What could make the next hour a little easier?"
      : draft.mood >= 4
        ? "Which moment would you like to remember?"
        : "Where did " +
          info.focus +
          " show up " +
          (day === today ? "today?" : "that day?");
  useEffect(() => {
    let active = true;
    const init = (entries) => {
      if (active) {
        load(entries);
        edit(entries.find((e) => e.day === day) || blank);
      }
    };
    if (id === "demo") init(Object.values(daily.demo));
    else
      request("daily", { id, day: end, action: "read" })
        .then((r) => init(r.entries))
        .catch(() => {
          if (active) say("Couldn’t load this week.");
        });
    return () => {
      active = false;
    };
  }, [end, attempt]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function leave() {
    return !busy && (!dirty || confirm("Discard unsaved changes?"));
  }
  function move(next, newEnd = end) {
    if (!leave()) return;
    say("");
    select(next);
    if (newEnd !== end) {
      week(newEnd);
      load(null);
    } else edit(rows.find((r) => r.day === next) || blank);
  }
  async function save(remove = false) {
    if (remove && !confirm("Delete this day’s mood, journal and ritual?"))
      return;
    lock(true);
    say("");
    const value = remove ? blank : { ...draft, note: draft.note.trim() };
    try {
      let entries;
      if (id === "demo") {
        const all = { ...daily.demo };
        if (remove || !(value.mood || value.note || value.ritual))
          delete all[day];
        else all[day] = { ...value, day, revision: 1 };
        daily.setDemo(all);
        entries = Object.values(all);
      } else {
        const result = await request("daily", {
          ...value,
          id,
          day,
          action: "save",
          revision: saved.revision,
        });
        const updated = result.entries.find((e) => e.day === day);
        entries = rows.filter((r) => r.day !== day);
        if (updated) entries.push(updated);
        daily.refresh();
      }
      load(entries);
      edit(entries.find((e) => e.day === day) || blank);
      say(remove ? "Entry deleted." : "Check-in saved.");
    } catch (e) {
      say(e.message || "Couldn’t save. Try again.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="diary">
      <button className="link" onClick={() => leave() && close()}>
        <ChevronLeft size={17} />
        Today
      </button>
      <h1>Daily check-in</h1>
      {id === "demo" && <small>Demo · Entries disappear on refresh.</small>}
      {current.entries && <Reminders daily={daily} />}
      <details className="remind">
        <summary>
          <Flower2 size={17} />
          Daily focus <span>{account.preferences?.focus || "Balanced"}</span>
        </summary>
        <small className="mt-2">
          Choose a theme for rituals and reminders.
        </small>
        <div className="modes flex-wrap">
          {["Balanced", "Career", "Relationships", "Wellbeing"].map((f) => (
            <button
              key={f}
              aria-pressed={(account.preferences?.focus || "Balanced") === f}
              onClick={() => changeFocus(f)}
            >
              {f}
            </button>
          ))}
        </div>
        {account.preferences?.goal && (
          <>
            <small>
              Your earlier AI note is saved but no longer used by Loona.
            </small>
            <button
              className="link"
              onClick={() => {
                if (confirm("Delete your earlier AI note?")) forget();
              }}
            >
              Delete old note
            </button>
          </>
        )}
      </details>
      {current.failed && (
        <button className="link" onClick={daily.refresh}>
          Retry loading reminders
        </button>
      )}
      {!rows ? (
        <p>
          {notice || "Loading…"}
          {notice && (
            <button
              onClick={() => {
                say("");
                retry(attempt + 1);
              }}
            >
              {" "}
              Retry
            </button>
          )}
        </p>
      ) : (
        <>
          <div className="between period">
            <button
              aria-label="Previous seven days"
              onClick={() => {
                const e = DateTime.fromISO(end).minus({ days: 7 }).toISODate();
                move(e, e);
              }}
            >
              <ChevronLeft size={18} />
            </button>
            <b>
              {dates[0].toFormat("MMM d")} – {dates[6].toFormat("MMM d, yyyy")}
            </b>
            <button
              aria-label="Next seven days"
              disabled={end >= today}
              onClick={() => {
                const e = DateTime.min(
                  DateTime.fromISO(today),
                  DateTime.fromISO(end).plus({ days: 7 }),
                ).toISODate();
                move(e, e);
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="days">
            {dates.map((dt) => {
              const key = dt.toISODate(),
                e = rows.find((r) => r.day === key),
                Icon = icons[e?.mood - 1];
              return (
                <button
                  key={key}
                  aria-label={key + " " + (moods[e?.mood] || "")}
                  aria-pressed={day === key}
                  onClick={() => move(key)}
                >
                  <small>{dt.toFormat("ccc")}</small>
                  {dt.day}
                  {Icon ? <Icon size={16} /> : <span>{e ? "✦" : "·"}</span>}
                </button>
              );
            })}
          </div>
          <div className="between mt-2">
            <small>
              {
                dates.filter((dt) => rows.some((r) => r.day === dt.toISODate()))
                  .length
              }{" "}
              of 7 days logged
            </small>
            {day !== today && (
              <button className="link" onClick={() => move(today, today)}>
                Jump to today
              </button>
            )}
          </div>
          <fieldset disabled={busy} onChange={() => say("")}>
            <h2>
              {day === today
                ? "How are you feeling?"
                : "How was " + date.toFormat("MMM d") + "?"}
            </h2>
            <div className="feelings">
              {icons.map((Icon, i) => (
                <button
                  key={i}
                  aria-pressed={draft.mood === i + 1}
                  onClick={() => {
                    say("");
                    edit({ ...draft, mood: draft.mood === i + 1 ? 0 : i + 1 });
                  }}
                >
                  <Icon size={23} />
                  {moods[i + 1]}
                </button>
              ))}
            </div>
            <article className="ritual">
              <strong>
                <Flower2 size={18} />
                {day === today ? "Today’s ritual" : "Daily ritual"} ·{" "}
                {info.moon} Moon
              </strong>
              <p>{ritual}</p>
              <button
                aria-pressed={!!draft.ritual}
                onClick={() => {
                  say("");
                  edit({ ...draft, ritual: draft.ritual ? "" : ritual });
                }}
              >
                <Check size={16} />
                {draft.ritual ? "Completed · Undo" : "Mark complete"}
              </button>
            </article>
            <label>
              <strong>
                <BookOpen size={17} />
                Journal
              </strong>
              <h3>{prompt}</h3>
              <textarea
                aria-label="Journal entry"
                rows={5}
                maxLength={3000}
                placeholder="One sentence is enough…"
                value={draft.note}
                onChange={(e) => edit({ ...draft, note: e.target.value })}
              />
            </label>
            <small>
              {draft.note.length}/3000 · Excluded from AI chat. Server operators
              can read saved entries.
            </small>
          </fieldset>
          <div className="saveDay">
            <div className="flex gap-4 items-center">
              <Button
                disabled={busy || !dirty}
                className="flex-1"
                onClick={() => save()}
              >
                {busy ? "Saving…" : "Save check-in"}
              </Button>
              {saved.revision > 0 && (
                <button
                  aria-label="Delete entry"
                  disabled={busy}
                  onClick={() => save(true)}
                >
                  <Trash2 size={20} />
                </button>
              )}
            </div>
            <small role="status">
              {notice ||
                (dirty ? "Unsaved changes" : saved.revision ? "Saved" : "")}
            </small>
          </div>
        </>
      )}
    </div>
  );
}

export async function subscribe(publicKey: string) {
  if (
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    (await Notification.requestPermission()) !== "granted"
  )
    throw Error(
      "Notifications are blocked or unsupported. Choose In app, or allow notifications in browser settings.",
    );
  const reg = await navigator.serviceWorker.register("/loona-sw.js");
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(Error("Browser setup timed out. Try In app.")),
        10000,
      ),
    ),
  ]);
  return await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
}
