import {
  randomInt,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { writeFileSync } from "node:fs";
const { RESEND_API_KEY, LOONA_FROM, NODE_ENV, LOONA_TEST_OUTBOX } = process.env;
const test = NODE_ENV === "test" && !!LOONA_TEST_OUTBOX;
export const enabled = !!(test || (RESEND_API_KEY && LOONA_FROM));
const manualBeta = process.env.LOONA_BETA === "1" && process.env.LOONA_BETA_MANUAL_MAIL === "1";
if (!enabled && ((NODE_ENV === "production" && !manualBeta) || RESEND_API_KEY || LOONA_FROM))
  throw Error(
    "Set RESEND_API_KEY and LOONA_FROM before starting with email enabled.",
  );
const secret = randomBytes(32);
const codes = new Map();
const hash = (id, code) =>
  createHmac("sha256", secret)
    .update(JSON.stringify([id, code]))
    .digest();
const invalid = "Invalid or expired code. Request another code if needed.";
export function consume(email, purpose, code) {
  const id = purpose + ":" + email,
    row = codes.get(id);
  if (!row || row.expires <= Date.now() || row.left <= 0) return false;
  row.left--;
  if (typeof code !== "string" || !timingSafeEqual(row.hash, hash(id, code)))
    return false;
  codes.delete(id);
  return true;
}
export function forgetCodes(email) {
  for (const purpose of ["signup", "login", "reset"])
    codes.delete(purpose + ":" + email);
}
export function rejectCode(res) {
  return res.status(400).json({ error: invalid });
}
export async function issue(email, purpose) {
  const now = Date.now(),
    id = purpose + ":" + email;
  for (const [k, v] of codes) if (v.expires <= now) codes.delete(k);
  if (codes.get(id)?.sent > now - 60000) return;
  const code = String(randomInt(100000000)).padStart(8, "0");
  const row = {
    hash: hash(id, code),
    expires: now + 600000,
    sent: now,
    left: 5,
  };
  codes.set(id, row);
  const reset = purpose === "reset";
  const message = {
    from: LOONA_FROM,
    to: [email],
    subject: reset ? "Reset your Loona password" : "Verify your Loona email",
    text:
      "Your code to " +
      (reset ? "reset your Loona password" : "verify your Loona email") +
      " is " +
      code +
      ".\n\nIt expires in 10 minutes. Never share this code. If you did not request it, you can ignore this email.",
  };
  try {
    if (test) {
      if (!email.endsWith("@example.org")) throw Error();
      writeFileSync(LOONA_TEST_OUTBOX, JSON.stringify(message), {
        mode: 0o600,
      });
      return;
    }
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) throw Error();
  } catch {
    if (codes.get(id) === row) codes.delete(id);
    throw Error("Delivery failed");
  }
}
