import { DateTime } from "luxon";
import { dayInfo } from "./astro.mjs";

export function forecastMessage(profile, local, privateMode) {
  if (privateMode) return "Your daily forecast is ready.";
  const info = dayInfo(
    profile,
    local.set({ hour: 12, minute: 0, second: 0, millisecond: 0 }).toJSDate(),
    true,
  );
  return info.tone + " · " + info.quote;
}

// Days use ISO weekday numbers (Monday = 1). On clock changes choose the first occurrence.
export function scheduled(local, time) {
  const [hour, minute] = time.split(":").map(Number);
  return local
    .set({ hour, minute, second: 0, millisecond: 0 })
    .getPossibleOffsets()
    .sort((a, b) => +a - +b)[0];
}
export function eligible(row, now) {
  const local = now.setZone(row.zone);
  const day = local.toISODate();
  if (!row.days.includes(String(local.weekday)) || row.sent === day)
    return false;
  const due = scheduled(local, row.time);
  const elapsed = +local - +due;
  return (
    elapsed >= 0 &&
    (!row.push || (elapsed < 3600000 && row.created <= +due + 59999))
  );
}
export function nextAlert(row, now) {
  const local = now.setZone(row.zone);
  if (eligible(row, now)) return now;
  for (let i = 0; i <= 7; i++) {
    const dt = scheduled(local.plus({ days: i }), row.time);
    if (
      dt > local &&
      row.days.includes(String(dt.weekday)) &&
      row.sent !== dt.toISODate()
    )
      return dt;
  }
  return null;
}
