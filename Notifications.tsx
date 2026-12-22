import React, { useState } from "react";
import { DateTime } from "luxon";
import {
  Bell,
  ChevronLeft,
  Smartphone,
  Sun,
  X,
  LockKeyhole,
  Check,
} from "lucide-react";
import { forecastMessage, eligible, nextAlert } from "./alerts.mjs";
import { Reminders, subscribe } from "./daily";
import { Button } from "./button";
import "./notifications.css";

export function NotificationSettings({ daily, p, close, d }) {
  return (
    <div className="notifications">
      <button className="link" onClick={close}>
        <ChevronLeft size={18} />
        Today
      </button>
      <h1>Notifications</h1>
      {daily.id === "demo" ? (
        <article>
          Sign in to schedule your daily forecast and check-in reminders.
        </article>
      ) : daily.current.failed ? (
        <button className="link" onClick={daily.refresh}>
          Retry loading notifications
        </button>
      ) : !daily.current.publicKey ? (
        <p role="status">Loading settings…</p>
      ) : (
        <>
          <ForecastForm daily={daily} p={p} d={d} />
          <Reminders daily={daily} />
          <small>
            These settings apply to this browser session. Signing out or letting
            the session expire turns both notifications off.
          </small>
        </>
      )}
    </div>
  );
}

function ForecastForm({ daily, p, d }) {
  const { current, id, request } = daily;
  const saved = current.alert;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [time, setTime] = useState(saved?.time || "08:00"),
    [days, setDays] = useState(saved?.days || "1234567"),
    [push, setPush] = useState(Boolean(saved?.push)),
    [hidden, hide] = useState(saved ? Boolean(saved.private) : true);
  const [busy, lock] = useState(false),
    [msg, say] = useState(""),
    [error, fail] = useState("");
  const now = DateTime.fromJSDate(d),
    local = now.setZone(zone);
  const next =
    saved && saved.status !== "expired" ? nextAlert(saved, now) : null;
  const changed =
    !saved ||
    time !== saved.time ||
    days !== saved.days ||
    Number(push) !== saved.push ||
    Number(hidden) !== saved.private ||
    zone !== saved.zone;
  const unsupported =
    !window.isSecureContext ||
    !("Notification" in window) ||
    !("PushManager" in window) ||
    !("serviceWorker" in navigator);
  const blocked =
    typeof Notification !== "undefined" && Notification.permission === "denied";
  async function submit(action) {
    lock(true);
    say("");
    fail("");
    try {
      const subscription =
        action === "save" && push ? await subscribe(current.publicKey) : null;
      await request("alerts", {
        id,
        action,
        days,
        time,
        zone,
        privateMode: hidden,
        subscription,
      });
      if (action === "off") {
        setPush(false);
        hide(true);
      }
      say(
        action === "save"
          ? "Forecast saved."
          : action === "off"
            ? "Forecast off."
            : "Test accepted by your push service. Check this device.",
      );
      daily.refresh();
    } catch (e) {
      fail(
        e.name === "Error"
          ? e.message
          : "Push unavailable. Choose In app or check browser permissions.",
      );
      daily.refresh();
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <div className="between">
        <h2>Daily forecast</h2>
        <span className="alertState" aria-live="polite">
          {!saved
            ? "Off"
            : saved.status === "expired"
              ? "Reconnect"
              : saved.push
                ? "Browser push"
                : "In app"}
        </span>
      </div>
      <div className="alertPreview">
        <strong>
          <Sun size={17} />
          Today’s preview
        </strong>
        <p>{forecastMessage(p, local, push && hidden)}</p>
      </div>
      <fieldset
        disabled={busy}
        onChange={() => {
          say("");
          fail("");
        }}
      >
        <legend>Delivery</legend>
        <div className="pills">
          {["In app", "Browser push"].map((name, i) => (
            <button
              key={name}
              aria-pressed={push === !!i}
              onClick={() => {
                setPush(!!i);
                say("");
                fail("");
              }}
            >
              {i ? <Bell size={16} /> : <Smartphone size={16} />}
              {name}
            </button>
          ))}
        </div>
        {push ? (
          <>
            <small>
              {unsupported
                ? "Push is unavailable here. Choose In app or open Loona in a supported browser. On iPhone, open it from the Home Screen."
                : blocked
                  ? "Notifications are blocked. Allow them in browser settings or choose In app."
                  : "Push requires permission and a running server. On iPhone, add Loona to your Home Screen and open it there."}
            </small>
            <label className="privacyToggle">
              <LockKeyhole size={16} />
              Hide forecast text on lock screen
              <input
                type="checkbox"
                checked={hidden}
                onChange={(e) => hide(e.target.checked)}
              />
            </label>
          </>
        ) : (
          <small>
            See a banner in Loona after the scheduled time. No device permission
            needed.
          </small>
        )}
        <label className="between sendTime">
          <span>
            Delivery time<small>{zone.replaceAll("_", " ")}</small>
          </span>
          <input
            aria-label="Forecast delivery time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
        <div className="between">
          <b>Repeat</b>
          <button
            className="link"
            onClick={() => {
              setDays(days === "1234567" ? "12345" : "1234567");
              say("");
            }}
          >
            {days === "1234567" ? "Weekdays only" : "Every day"}
          </button>
        </div>
        <div className="alertDays">
          {[
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
          ].map((name, i) => {
            const n = String(i + 1);
            return (
              <button
                key={n}
                aria-label={name}
                aria-pressed={days.includes(n)}
                onClick={() => {
                  setDays(
                    days.includes(n)
                      ? days.replace(n, "")
                      : [...days, n].sort().join(""),
                  );
                  say("");
                }}
              >
                {name.slice(0, 2)}
              </button>
            );
          })}
        </div>
        {!days && <small>Select at least one day.</small>}
        {saved && saved.zone !== zone && (
          <small>
            Currently scheduled in {saved.zone}. Save to use this device’s time
            zone.
          </small>
        )}
        {saved?.status === "expired" && (
          <p role="alert">
            The push subscription expired. Choose browser push and save again to
            reconnect.
          </p>
        )}
        {saved?.status === "failed" && (
          <p role="alert">
            The last push attempt failed. Check your notification settings.
          </p>
        )}
        <Button
          className="w-full"
          disabled={!days || !time || ((blocked || unsupported) && push)}
          onClick={() => submit("save")}
        >
          Save forecast
        </Button>
        {next && (
          <small className="schedule">
            {next <= now
              ? saved.push
                ? "Due now"
                : "Available now"
              : "Next · " +
                next.setZone(saved.zone).toFormat("ccc, LLL d · h:mm a")}{" "}
            · {saved.zone.replaceAll("_", " ")}
          </small>
        )}
        {saved && (
          <div className="between">
            {saved.push && !changed && (
              <button className="link" onClick={() => submit("test")}>
                Send test push
              </button>
            )}
            <button className="link" onClick={() => submit("off")}>
              Turn off forecast
            </button>
          </div>
        )}
        {msg && (
          <p role="status">
            <Check size={15} />
            {msg}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </>
  );
}
export function ForecastNotice({ daily, d, p, open }) {
  const row = daily.current.alert;
  const [dismissed, setDismissed] = useState("");
  const [error, fail] = useState(false);
  const now = DateTime.fromJSDate(d);
  if (!row || row.push || row.status === "expired" || !eligible(row, now))
    return null;
  const local = now.setZone(row.zone),
    key = daily.id + row.created + local.toISODate();
  if (dismissed === key) return null;
  async function dismiss() {
    setDismissed(key);
    try {
      await daily.request("alerts", { action: "dismiss", id: daily.id });
      daily.refresh();
    } catch {
      setDismissed("");
      fail(true);
    }
  }
  return (
    <div className="forecastNotice">
      <button
        onClick={() => {
          dismiss();
          open();
        }}
      >
        <strong>
          <Sun size={16} />
          Daily forecast
        </strong>
        {forecastMessage(p, local, false)}
      </button>
      <button aria-label="Dismiss forecast" onClick={dismiss}>
        <X size={18} />
      </button>
      {error && <small>Couldn’t dismiss. Try again.</small>}
    </div>
  );
}
