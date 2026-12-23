import {checkRouter, routerState} from "./openrouter.mjs";
import {installMetrics} from "./analytics.mjs";
import { createQaLog } from "./qa-log.mjs";
import { provider, model, sessionFor } from "./provider.mjs";
import { betaAccess, inviteError } from "./beta.mjs";
import { match, outlook } from "./astro.mjs";
import { DateTime, IANAZone } from "luxon";
import { installPremium } from "./premium.mjs";
import { installDaily } from "./daily-server.mjs";
import { enabled, consume, issue, forgetCodes, rejectCode } from "./mail.mjs";
import { installAI } from "./live.mjs";
import express from "express";
import compression from "compression";
import cookies from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomUUID,
  scrypt,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";

process.umask(0o077);
const dir = process.env.LOONA_DATA || "private";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/loona.sqlite");
db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS accounts(
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL,
 profile TEXT, partner TEXT, chat TEXT DEFAULT '[]');
 CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, account TEXT REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER);
`);
if (
  !db
    .prepare("PRAGMA table_info(accounts)")
    .all()
    .some((c) => c.name === "verified")
)
  db.exec(
    "ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0",
  );
if (
  !db
    .prepare("PRAGMA table_info(accounts)")
    .all()
    .some((c) => c.name === "preferences")
)
  db.exec("ALTER TABLE accounts ADD COLUMN preferences TEXT");
const app = express();
const localProxy = process.env.LOONA_LOCAL_PROXY === "1";
if (process.env.RAILWAY_PROJECT_ID) app.set("trust proxy", 1);
else if (localProxy) app.set("trust proxy", "loopback");
const beta = process.env.LOONA_BETA === "0" ? null : betaAccess(db);
app.disable("x-powered-by");
app.use(compression(), cookies());
app.use((req, res, next) => {
  const adminPage = /^\/admin\/?$/.test(req.path);
  if (adminPage) res.set({
    "Cross-Origin-Opener-Policy":"same-origin",
    "Cross-Origin-Embedder-Policy":"require-corp",
  });
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      (adminPage ? "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; " : "") +
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.open-meteo.com https://api.bigdatacloud.net https://places.googleapis.com; object-src 'none'; base-uri 'none'",
  });
  next();
});
const digest = (t) => createHash("sha256").update(t).digest("hex");
const ttl = 14 * 86400000;
const key = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
app.use(
  "/api",
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!req.is("application/json") || req.get("X-Loona") !== "web")
    )
      return res.sendStatus(403);
    req.token = digest(
      String(req.get("X-Loona-Session") || req.cookies.loona || ""),
    );
    req.account = db
      .prepare(
        "SELECT accounts.* FROM accounts JOIN sessions ON accounts.id=sessions.account WHERE token=? AND expires>?",
      )
      .get(req.token, Date.now());
    if (beta && req.account && !beta.member(req.account.id))
      req.account = undefined;
    next();
  },
  express.json({ limit: "2mb" }),
);
const qaLog = beta ? createQaLog(db) : null;
if(qaLog)db.exec("UPDATE qaLog SET status='interrupted' WHERE status='pending'");
if (qaLog) setInterval(qaLog.prune, 3600000).unref();
if(beta){
 const touch=installMetrics(db);
 app.post("/api/activity",(req,res)=>{
   if(!req.account)return res.sendStatus(401);
   touch(req.account.id);res.json({ok:true})
 })
}
beta?.install(app, qaLog);
let liveCheck;
app.get("/api/access", (_req, res) =>
  res.json({ liveCheck, comparisonGateway: routerState, beta: !!beta, email: !!enabled, provider, model, gemini: provider === "gemini" }),
);
function state(a) {
  return a
    ? {
        id: a.id,
        beta: !!beta,
        admin: !!beta?.member(a.id)?.owner,
        profile: JSON.parse(a.profile),
        partner: JSON.parse(a.partner),
        chat: JSON.parse(a.chat),
        preferences: JSON.parse(a.preferences),
      }
    : null;
}
app.get("/api/session", (req, res) => {
  if (!req.account)
    res.cookie("loonaCheck", "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: !["localhost", "127.0.0.1"].includes(req.hostname),
      maxAge: 3600000,
    });
  res.json(state(req.account));
});
app.post(
  ["/api/signup", "/api/login"],
  rateLimit({
    windowMs: 60000,
    limit: 20,
    validate: { xForwardedForHeader: false },
    message: { error: "Too many attempts. Try again in a minute." },
  }),
  async (req, res) => {
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      password = req.body.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 256
    )
      return res
        .status(400)
        .json({ error: "Use a valid email and 8–256 password characters." });
    const signup = req.path === "/api/signup";
    if (signup && beta && !beta.check(email, req.body.invite))
      return res.status(403).json({ error: inviteError });
    const birth = req.body.profile;
    if (
      signup &&
      (!valid(birth) ||
        (!birth.time && birth.timeUnknown !== true) ||
        (birth.time && birth.timeUnknown === true))
    ) {
      return res.status(400).json({
        error:
          "Enter your name, birth date and birthplace. Enter your birth time or select “I don’t know”.",
      });
    }
    const find = db.prepare("SELECT * FROM accounts WHERE email=?");
    let a = find.get(email);
    const salt = a?.salt || randomBytes(16).toString("hex"),
      hash = await key(password, salt);
    if (
      !signup &&
      (!a ||
        !timingSafeEqual(a.hash, hash) ||
        !db
          .prepare("SELECT 1 FROM accounts WHERE id=? AND salt=?")
          .get(a.id, a.salt))
    )
      return res.status(401).json({ error: "Check your email and password." });
    if (!signup && beta && !beta.member(a.id))
      return res
        .status(403)
        .json({
          error: "Beta access is inactive. Contact the person who invited you.",
        });
    if (signup && a)
      return res
        .status(409)
        .json({ error: "That email is already registered." });
    if (enabled && !a?.verified) {
      const purpose = signup ? "signup" : "login";
      if (!req.body.code) {
        try {
          await issue(email, purpose);
        } catch {
          return res.status(503).json({
            error: "Email could not be delivered. Please try again later.",
          });
        }
        return res.json({ challenge: true });
      }
      if (!consume(email, purpose, req.body.code)) return rejectCode(res);
      if (!signup)
        db.prepare("UPDATE accounts SET verified=1 WHERE id=?").run(a.id);
    }
    if (signup) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const grant = beta?.check(email, req.body.invite, true);
        if (beta && !grant) {
          db.exec("ROLLBACK");
          return res.status(403).json({ error: inviteError });
        }
        if (
          !db
            .prepare(
              "INSERT OR IGNORE INTO accounts(id,email,salt,hash,verified,profile) VALUES(?,?,?,?,?,?)",
            )
            .run(
              randomUUID(),
              email,
              salt,
              hash,
              Number(enabled),
              JSON.stringify({
                name: birth.name.trim(),
                date: birth.date,
                time: birth.time,
                city: birth.city.trim(),
                lat: birth.lat,
                lon: birth.lon,
                type: "",
              }),
            ).changes
        ) {
          db.exec("ROLLBACK");
          return res
            .status(409)
            .json({ error: "That email is already registered." });
        }
        a = find.get(email);
        if (beta)
          db.prepare("INSERT INTO betaMembers(account,owner,joined) VALUES(?,?,?)").run(
            a.id,
            Number(grant === "first-admin"),
            Date.now(),
          );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
    const tabOnly =
      req.body.allowTabSession === true && !req.cookies.loonaCheck;
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
      req.token,
      Date.now(),
    );
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      digest(token),
      a.id,
      Date.now() + (tabOnly ? 2 * 3600000 : ttl),
    );
    if (tabOnly) return res.json({ ...state(a), tabSession: token });
    res
      .cookie("loona", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: !["localhost", "127.0.0.1"].includes(req.hostname),
        maxAge: ttl,
      })
      .json(state(a));
  },
);
const accountLimit = rateLimit({
  windowMs: 600000,
  limit: 30,
  validate: { xForwardedForHeader: false },
  message: { error: "Too many attempts. Please wait and try again." },
});
app.post("/api/forgot", accountLimit, (req, res) => {
  if (!enabled)
    return res.status(503).json({
      error: "Email recovery is not configured for this private preview.",
    });
  const email = String(req.body?.email || "")
    .trim()
    .toLowerCase();
  const a = db.prepare("SELECT id FROM accounts WHERE email=?").get(email);
  if (a)
    void issue(email, "reset").catch(() =>
      console.warn("Reset email delivery failed"),
    );
  res.json({ sent: true });
});
app.post("/api/reset", accountLimit, async (req, res) => {
  const { password, code } = req.body || {};
  const email = String(req.body?.email || "")
    .trim()
    .toLowerCase();
  if (
    !enabled ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 256
  )
    return res
      .status(400)
      .json({ error: "Use 8–256 characters for your new password." });
  const a = db.prepare("SELECT id,salt FROM accounts WHERE email=?").get(email);
  const salt = randomBytes(16).toString("hex"),
    hash = await key(password, salt);
  if (!a || !consume(email, "reset", code)) return rejectCode(res);
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      !db
        .prepare(
          "UPDATE accounts SET hash=?,salt=?,verified=1 WHERE id=? AND salt=?",
        )
        .run(hash, salt, a.id, a.salt).changes
    )
      throw Error();
    db.prepare("DELETE FROM sessions WHERE account=?").run(a.id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  forgetCodes(email);
  res.json({ ok: true });
});
app.post("/api/account", accountLimit, async (req, res) => {
  const a = req.account,
    { action, password, nextPassword, id } = req.body || {};
  if (!a || id !== a.id)
    return res.status(401).json({ error: "Please sign in again." });
  if (
    typeof password !== "string" ||
    password.length > 256 ||
    !timingSafeEqual(await key(password, a.salt), a.hash)
  )
    return res.status(403).json({ error: "Check your current password." });
  let salt, hash;
  if (action === "change") {
    if (
      typeof nextPassword !== "string" ||
      nextPassword.length < 8 ||
      nextPassword.length > 256 ||
      nextPassword === password
    )
      return res
        .status(400)
        .json({ error: "Choose a different password with 8–256 characters." });
    salt = randomBytes(16).toString("hex");
    hash = await key(nextPassword, salt);
  } else if (action !== "delete") return res.sendStatus(400);
  if (
    !db
      .prepare(
        "SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?",
      )
      .get(req.token, id, Date.now())
  )
    return res.status(401).json({ error: "Please sign in again." });
  db.exec("BEGIN IMMEDIATE");
  try {
    if (action === "delete")
      db.prepare("DELETE FROM accounts WHERE id=?").run(id);
    else
      db.prepare("UPDATE accounts SET hash=?,salt=? WHERE id=?").run(
        hash,
        salt,
        id,
      );
    db.prepare("DELETE FROM sessions WHERE account=?").run(id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  forgetCodes(a.email);
  res.clearCookie("loona").json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  db.prepare("DELETE FROM sessions WHERE token=?").run(req.token);
  res.clearCookie("loona").json(null);
});
function valid(p) {
  return (
    p &&
    ["name", "city", "date", "time"].every(
      (k) => typeof p[k] === "string" && p[k].length <= 300,
    ) &&
    p.name.trim() &&
    p.city.trim() &&
    /^\d{4}-\d\d-\d\d$/.test(p.date) &&
    p.date >= "1900-01-01" &&
    p.date <= new Date().toISOString().slice(0, 10) &&
    Number.isFinite(Date.parse(p.date)) &&
    new Date(p.date).toISOString().slice(0, 10) === p.date &&
    (!p.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180
  );
}
app.post("/api/save", (req, res) => {
  const { id, field, value } = req.body;
  if (!req.account || req.account.id !== id)
    return res
      .status(401)
      .json({ error: "Session changed. Reload to sign in." });
  if (field === "partner" && !plans.change(id).pro)
    return res.status(403).json({ error: "Go Pro to manage partners." });
  const ok =
    field === "preferences"
      ? value &&
        Object.keys(value).length === 3 &&
        ["Warm", "Direct"].includes(value.tone) &&
        ["Balanced", "Career", "Relationships", "Wellbeing"].includes(
          value.focus,
        ) &&
        typeof value.goal === "string" &&
        value.goal.length <= 140
      : field === "chat"
        ? Array.isArray(value) &&
          value.length <= 40 &&
          value.every(
            (m) =>
              ["assistant", "user"].includes(m.role) &&
              typeof m.content === "string" &&
              m.content.length <= 12000,
          )
        : field === "profile"
          ? valid(value)
          : field === "partner" && (value === null || valid(value));
  if (!ok)
    return res.status(400).json({ error: "Check your details and try again." });
  db.prepare("UPDATE accounts SET " + field + "=? WHERE id=?").run(
    JSON.stringify(value),
    id,
  );
  res.json({ saved: true });
});
installDaily(app, db);
const plans = installPremium(app, db, !!beta);
// Single, account-bound beta balance correction. No client-selected account or amount.
if (beta) {
  const until = Date.now() + 600000;
  app.post("/api/beta-credit-once", (req,res) => {
    const proof = req.body?.proof;
    if (Date.now()>until || typeof proof !== "string" || digest(proof)!=="8f82dc030a924e00b5aeeaeaffe84925729ec8c8877eb1de2fc5f73ef80ad122") return res.sendStatus(403);
    const target = db.prepare("SELECT id,email FROM accounts JOIN betaMembers ON account=id WHERE active=1")
      .all().find(a=>digest(proof+a.email)==="148b5fe25dfad4f5aaf20374fddd7c92e6d49c225da979aef345bce9526183cd");
    if (!target) return res.sendStatus(404);
    db.exec("CREATE TABLE IF NOT EXISTS appliedCredits(ref TEXT PRIMARY KEY)");
    plans.change(target.id);
    db.exec("BEGIN IMMEDIATE");
    try {
      if (db.prepare("INSERT OR IGNORE INTO appliedCredits VALUES(?)").run(digest(proof)).changes) {
        const r=db.prepare("UPDATE balances SET remaining=10-extra WHERE account=? AND test=2 AND extra<=10").run(target.id);
        if(r.changes!==1) throw Error();
      }
      db.exec("COMMIT");
    } catch { db.exec("ROLLBACK"); return res.sendStatus(409); }
    res.json({total:plans.change(target.id).total});
  });
}
installAI(app, plans, qaLog);
app.post(
  "/api/forecast",
  rateLimit({
    windowMs: 60000,
    limit: 40,
    keyGenerator: (r) => r.token,
    message: { error: "Please wait a minute before loading another forecast." },
  }),
  (req, res) => {
    const { id, unit, year, month, zone } = req.body ?? {};
    if (!req.account || req.account.id !== id)
      return res.status(401).json({ error: "Sign in again." });
    if (!plans.change(id).pro)
      return res
        .status(403)
        .json({ error: "Monthly and yearly forecasts require Loona Pro." });
    if (
      !["month", "year"].includes(unit) ||
      !Number.isInteger(year) ||
      year < 1000 ||
      year > 9999 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      typeof zone !== "string" ||
      zone.length > 80 ||
      !IANAZone.isValidZone(zone)
    )
      return res
        .status(400)
        .json({ error: "Check the forecast date and time zone." });
    res.json(
      outlook(
        JSON.parse(req.account.profile),
        new Date(year, month - 1, 1, 12),
        unit === "year",
        zone,
      ),
    );
  },
);
app.post("/api/partner-insights", (req, res) => {
  const { id, zone } = req.body ?? {};
  if (!req.account || req.account.id !== id)
    return res.status(401).json({ error: "Sign in again." });
  if (!plans.change(id).pro)
    return res
      .status(403)
      .json({ error: "Partner insights require Loona Pro." });
  const p = JSON.parse(req.account.profile),
    q = JSON.parse(req.account.partner);
  if (
    !p ||
    !q ||
    typeof zone !== "string" ||
    zone.length > 80 ||
    !IANAZone.isValidZone(zone)
  )
    return res
      .status(400)
      .json({ error: "Check your profiles and time zone." });
  const noon = DateTime.now().setZone(zone).startOf("day").set({ hour: 12 });
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = noon.plus({ days: i });
    return {
      weekday: date.setLocale("en-US").toFormat("cccc"),
      ...match(p, q, date.toJSDate(), true),
    };
  });
  const best = days.reduce((a, b) => (b.vibe > a.vibe ? b : a));
  res.json({ ...days[0], week: best.weekday + " · " + best.summary });
});
app.get("/admin", (_req, res) =>
  res.sendFile("index.html", { root: "web-dist" }),
);
app.use(express.static("web-dist"));
app.use((err, req, res, next) =>
  res
    .status(err.status || 500)
    .json({ error: "Unable to complete this request. Please try again." }),
);
app.listen(Number(process.env.PORT || 3000), localProxy ? "127.0.0.1" : "0.0.0.0", () =>
  console.log("Loona web ready"),
);

if (beta) void checkRouter();

// Verify the first Railway migration with synthetic input only. A successful
// generation in the persistent metrics table prevents further startup calls.
if (beta && provider === "openrouter" && process.env.RAILWAY_PROJECT_ID) {
  if (db.prepare("SELECT 1 FROM aiCalls WHERE model=? AND ok=1 LIMIT 1").get(model)) {
    liveCheck = "verified";
  } else {
    liveCheck = "checking";
    sessionFor("Reply in one short sentence.", []).promptWithMeta(
      "What is the Sun in astrology?",
      {kind:"Deployment check", maxTokens:80, temperature:0, signal:AbortSignal.timeout(30000)}
    ).then(() => { liveCheck = "verified"; }, e => {
      liveCheck = /^OpenRouter HTTP [0-9]{3}$/.test(e.message) ? e.message : "failed";
    });
  }
}
