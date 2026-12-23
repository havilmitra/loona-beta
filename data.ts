import { notices } from "./safeguards.mjs";
import { chart } from "./astro.mjs";
export {
  chart,
  dayInfo,
  match,
  signs,
  planets,
  elements,
  formatPoint,
  windows,
  outlook,
  relationshipWeek,
} from "./astro.mjs";
import { createClient } from "@supabase/supabase-js";
const env = (import.meta as any).env;
export const cloud =
  env.VITE_WEB !== "1" &&
  env.VITE_SUPABASE_URL &&
  env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
    : null;
export const google = env.VITE_GOOGLE_PLACES_KEY;
export const demo = {
  name: "Maya",
  date: "1998-10-05",
  time: "09:30",
  city: "San Francisco, California, United States",
  lat: 37.77,
  lon: -122.42,
  type: "",
};
export type Person = typeof demo;
export const symbols = Array.from("♈♉♊♋♌♍♎♏♐♑♒♓");
export function sessionHeaders(): Record<string, string> {
  const token = sessionStorage.getItem("loonaTab");
  return token ? { "X-Loona-Session": token } : {};
}
export async function ai(
  kind: string,
  p: Person,
  extra: any,
  onText?: (text: string) => void,
  signal?: AbortSignal,
) {
  if (env.VITE_WEB === "1") {
    const r = await fetch("/api/ai", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-Loona": "web",
        ...sessionHeaders(),
      },
      body: JSON.stringify({
        kind,
        chart: p ? chart(p) : null,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        noon: new Date().setHours(12, 0, 0, 0),
        date: new Date().toDateString(),
        extra,
      }),
    });
    if (r.status === 422) {
      const {error} = await r.json();
      throw Error(Object.hasOwn(notices,error) ? error : "astrology_only");
    }
    if (r.status === 402 || r.status === 409)
      throw Error(r.status === 402 ? "quota" : "busy");
    if (!r.ok || !r.body) throw Error("Unavailable");
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      text = "",
      result = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const parts = buffer.split("\n");
      buffer = parts.pop()!;
      for (const part of parts) {
        const event = JSON.parse(part);
        if (Object.hasOwn(notices,event.error)) throw Error(event.error);
        if (event.delta) {
          text += event.delta;
          onText?.(text);
        }
        if (event.answer) result = event.answer;
      }
    }
    if (!result) throw Error("No answer");
    return result;
  }

  if (!cloud) return;
  const { data, error } = await cloud.functions.invoke("loona", {
    body: {
      kind,
      chart: chart(p),
      lat: p.lat,
      lon: p.lon,
      date: new Date().toDateString(),
      extra,
    },
  });
  if (error || !data?.answer) throw Error();
  return data.answer as string;
}
