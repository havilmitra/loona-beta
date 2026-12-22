import React, { useState, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Check,
  Crown,
} from "lucide-react";
import { Button } from "./button";
import "./plans.css";

export const ProAccess = React.createContext(false);
export function ProBadge() {
  const active = React.useContext(ProAccess);
  if (!active) return null;
  return (
    <span className="proBadge">
      <Crown aria-hidden="true" size={12} fill="currentColor" />
      Pro
    </span>
  );
}

export function usePlan(id, request, open) {
  const [value, set] = useState<any>(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const latest = useRef(0);
  const current = value?.id === id ? value : null;
  async function refresh(action = "status", receipt?: string) {
    if (!id || id === "demo") return;
    const seq = ++latest.current;
    fail("");
    wait(true);
    try {
      const data = await request("plan", { id, action, receipt });
      if (seq === latest.current && typeof data.total === "number")
        set({ ...data, id });
      return true;
    } catch (e) {
      if (seq === latest.current) fail(e.message);
      return false;
    } finally {
      if (seq === latest.current) wait(false);
    }
  }
  useEffect(() => {
    refresh();
    const reload = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", reload);
    return () => {
      latest.current++;
      document.removeEventListener("visibilitychange", reload);
    };
  }, [id]);
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(
      () => refresh(),
      Math.max(
        1000,
        Math.min(current.next, current.end ?? Infinity) - Date.now() + 500,
      ),
    );
    return () => clearTimeout(timer);
  }, [current]);
  return id && id !== "demo" ? { current, error, busy, refresh, open } : null;
}
export function Balance({ plan }) {
  const b = plan.current;
  return (
    <button className="balance" onClick={plan.open}>
      <Sparkles size={17} />
      <span aria-live="polite">
        {b
          ? (b.pro ? "Pro" : "Free") +
            " · " +
            b.total +
            " question" +
            (b.total === 1 ? "" : "s") +
            " left"
          : "Questions & plans"}
      </span>
      <ChevronRight size={17} />
    </button>
  );
}
const date = (ms) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function Plans({ plan, close, topup = false }) {
  const { current: b, error, busy, refresh } = plan;
  const [order, choose] = useState<any>(() =>
      topup && b?.pro && b.test
        ? { action: "topup", receipt: crypto.randomUUID() }
        : null,
    ),
    [message, say] = useState("");
  const labels = {
    upgrade: "Upgrade to Pro",
    topup: "Add 10 questions",
    cancel: "Cancel renewal",
    resume: "Resume renewal",
  };
  const start = (action) => {
    say("");
    choose({ action, receipt: crypto.randomUUID() });
  };
  async function confirm() {
    if (await refresh(order.action, order.receipt)) {
      say(
        {
          upgrade: "Pro is active. Your plan balance is now 10.",
          topup: "10 extra questions added.",
          cancel: "Renewal canceled.",
          resume: "Monthly renewal resumed.",
        }[order.action],
      );
      choose(null);
      window.scrollTo(0, 0);
    }
  }
  return (
    <div className="plans">
      <button className="link" onClick={close} disabled={busy && !!order}>
        <ChevronLeft size={18} /> Back
      </button>
      <h1>Questions & plans</h1>
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="link" onClick={() => refresh()}>
            Refresh
          </button>
        </p>
      )}
      {!b && !error && <p>Checking balance…</p>}
      {message && (
        <p role="status">
          <Check size={18} />
          {message}
        </p>
      )}
      {b && (
        <>
          <article className="planHero">
            <div className="between">
              <strong>Loona {b.pro ? <ProBadge /> : "Free"}</strong>
              <Sparkles size={22} />
            </div>
            <h2>
              {b.total} question{b.total === 1 ? "" : "s"} left
            </h2>
            <p>
              {b.remaining} {b.pro ? "plan" : "weekly"} · {b.extra} top-up
            </p>
            <small>
              {b.canceled && b.end <= b.next
                ? "Free starts " + date(b.end)
                : b.pro
                  ? "10 more on " + date(b.next)
                  : "Resets to 5 on " + date(b.next)}
            </small>
          </article>
          {b.beta ? (
            <article>
              <h2>Pro is included</h2>
              <p>
                You get 10 questions every Monday at 00:00 UTC. Unused questions
                roll over while the beta is active.
              </p>
              <p>
                Explore Partners, monthly and yearly forecasts, and expanded
                readings at no charge. No payment details or automatic renewal.
              </p>
            </article>
          ) : order ? (
            <article>
              <h2>{labels[order.action]}?</h2>
              <p>
                {
                  {
                    upgrade:
                      "Reset your plan balance to 10 now, then 10 each week. Pro renews monthly at $1 until canceled.",
                    topup:
                      "Add 10 questions for a one-time $1 payment. They stay available until used.",
                    cancel:
                      "Pro ends " +
                      date(b.end) +
                      ". Your plan balance will reset to 5. You’ll keep any unused top-ups.",
                    resume:
                      "Continue Pro for $1 per month starting " +
                      date(b.end) +
                      ".",
                  }[order.action]
                }
              </p>
              <small>Test mode · No money will be charged.</small>
              <Button disabled={busy} onClick={confirm}>
                Confirm test{" "}
                {order.action === "topup"
                  ? "top-up"
                  : order.action === "cancel"
                    ? "cancellation"
                    : order.action === "resume"
                      ? "renewal"
                      : "upgrade"}
              </Button>
              <button
                className="link mt-4"
                disabled={busy}
                onClick={() => (topup ? close() : choose(null))}
              >
                Go back
              </button>
            </article>
          ) : (
            <>
              <small>
                {b.test
                  ? "Test mode · No real charges."
                  : "Purchases are currently unavailable."}{" "}
                All prices in USD.
              </small>
              <article>
                <div className="between">
                  <h2>Loona Pro</h2>
                  <strong>$1 / month</strong>
                </div>
                <p>
                  10 questions every week. Unused questions roll over without a
                  cap while Pro is active. Includes monthly and yearly
                  forecasts, partner compatibility, daily vibe checks and weekly
                  insights.
                </p>
                {b.pro ? (
                  <small>
                    {b.canceled ? "Ends " : "Renews "}
                    {date(b.end)}
                  </small>
                ) : (
                  <small>
                    Free includes 5 per week. Upgrading resets your plan balance
                    to 10 immediately.
                  </small>
                )}
                {b.test && (
                  <Button
                    disabled={busy}
                    variant={b.pro ? "outline" : "default"}
                    onClick={() =>
                      start(
                        !b.pro ? "upgrade" : b.canceled ? "resume" : "cancel",
                      )
                    }
                  >
                    {!b.pro
                      ? "Upgrade to Pro"
                      : b.canceled
                        ? "Resume renewal"
                        : "Cancel renewal"}
                  </Button>
                )}
              </article>
              <article>
                <div className="between">
                  <h2>
                    10 extra questions <ProBadge />
                  </h2>
                  <strong>$1</strong>
                </div>
                <p>
                  Pro members can buy a top-up anytime. These questions never
                  expire and are used last.
                </p>
                {b.test && b.pro && (
                  <Button disabled={busy} onClick={() => start("topup")}>
                    Add 10 questions
                  </Button>
                )}
              </article>
              <small>
                Only completed Ask Loona replies count. Daily readings are free.
                Pro partner insights don’t use questions. Weeks start Monday at
                00:00 UTC. Dates above use your local time.
              </small>
            </>
          )}
        </>
      )}
    </div>
  );
}
