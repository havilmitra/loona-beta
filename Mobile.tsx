import React, { useEffect } from "react";
import { MoonPhase } from "astronomy-engine";

// A symbolic phase disc, with the waxing half on the right.
export function LunarDisc({ date, size = 24 }) {
  const degrees = MoonPhase(date);
  const x = Math.cos((degrees * Math.PI) / 180);
  const edge = Math.max(0.001, 10 * Math.abs(x));
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#645184" />
      <path
        transform={degrees > 180 ? "translate(24 0) scale(-1 1)" : undefined}
        d={`M12 2 A10 10 0 0 1 12 22 A${edge} 10 0 0 ${x > 0 ? 0 : 1} 12 2`}
        fill="#ffe5bb"
      />
    </svg>
  );
}

export function WeekStrip({ d, offset, open, select }) {
  const days = Array.from(
    { length: 7 },
    (_, j) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * offset + j, 12),
  );
  return (
    <div className="weekStrip" role="group" aria-label="Jump to day">
      {days.map((dt, j) => (
        <button
          key={dt.toDateString()}
          aria-pressed={j === open}
          aria-current={offset === 0 && j === 0 ? "date" : undefined}
          aria-label={
            "Show " +
            dt.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })
          }
          onClick={() => select(j)}
        >
          <small>{dt.toLocaleDateString("en-US", { weekday: "short" })}</small>
          <b>{dt.getDate()}</b>
          <LunarDisc date={dt} size={19} />
        </button>
      ))}
    </div>
  );
}
export function useMobileViewport() {
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const root = document.documentElement;
    let frame = 0;
    function adjust() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const focused = document.activeElement;
        const typing = focused?.matches("input,textarea");
        const gap =
          typing && v.scale === 1
            ? Math.max(0, window.innerHeight - v.height - v.offsetTop)
            : 0;
        root.style.setProperty("--keyboard", gap + "px");
        root.classList.toggle(
          "keyboardUp",
          Boolean(
            typing &&
            (gap > 90 || v.height < window.screen.height * 0.68) &&
            v.scale === 1,
          ),
        );
        if (typing && gap > 90 && !focused.closest(".composer")) {
          const box = focused.getBoundingClientRect();
          if (box.bottom > v.height + v.offsetTop - 12 || box.top < v.offsetTop)
            focused.scrollIntoView({ block: "center" });
        }
      });
    }
    v.addEventListener("resize", adjust);
    v.addEventListener("scroll", adjust);
    document.addEventListener("focusin", adjust);
    document.addEventListener("focusout", adjust);
    return () => {
      cancelAnimationFrame(frame);
      v.removeEventListener("resize", adjust);
      v.removeEventListener("scroll", adjust);
      document.removeEventListener("focusin", adjust);
      document.removeEventListener("focusout", adjust);
    };
  }, []);
}
