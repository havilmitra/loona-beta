import { installAlerts } from "./alerts-server.mjs";
import { DateTime, IANAZone } from "luxon";
import * as push from "web-push";
import { rateLimit } from "express-rate-limit";

const validDate = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  DateTime.fromISO(d, { zone: "utc" }).isValid;
function validSub(s) {
  try {
    const u = new URL(s.endpoint);
    return (
      typeof s.endpoint === "string" &&
      s.endpoint.length < 2048 &&
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^\/[A-Za-z0-9_:/.-]+$/.test(u.pathname) &&
      !u.search &&
      !u.hash &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname) &&
      /^[\w-]{87}$/.test(s.keys.p256dh) &&
      /^[\w-]{22}$/.test(s.keys.auth)
    );
  } catch {
    return false;
  }
}
export function installDaily(
  app,
  db,
  deliver = push.sendNotification.bind(push),
) {
  db.exec(`
CREATE TABLE IF NOT EXISTS entries (
 account TEXT REFERENCES accounts(id) ON DELETE CASCADE, day TEXT, mood INTEGER, note TEXT, ritual TEXT, revision INTEGER, PRIMARY KEY(account,day));
CREATE TABLE IF NOT EXISTS reminders (
 token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE, time TEXT, zone TEXT, endpoint TEXT UNIQUE, subscription TEXT, sent TEXT);
CREATE TABLE IF NOT EXISTS pushkeys (id INTEGER PRIMARY KEY, keys TEXT);`);
  let keys = db.prepare("SELECT keys FROM pushkeys WHERE id=1").get();
  if (!keys)
    db.prepare("INSERT INTO pushkeys VALUES(1,?)").run(
      JSON.stringify(push.generateVAPIDKeys()),
    );
  const vapidDetails = {
    ...JSON.parse(
      db.prepare("SELECT keys FROM pushkeys WHERE id=1").get().keys,
    ),
    subject:
      process.env.LOONA_PUSH_SUBJECT ||
      (process.env.RAILWAY_PUBLIC_DOMAIN && "https://" + process.env.RAILWAY_PUBLIC_DOMAIN + "/") ||
      "https://localhost/",
  };
  const alerts = installAlerts(app, db, { validSub, deliver, vapidDetails });
  app.post(
    "/api/daily",
    rateLimit({
      windowMs: 60000,
      limit: 100,
      keyGenerator: (req) => req.token,
    }),
    (req, res) => {
      const {
        id,
        action,
        day,
        mood,
        note,
        ritual,
        revision,
        time,
        zone,
        subscription,
      } = req.body || {};
      const fail = (error = "Check your entry.", code = 400) =>
        res.status(code).json({ error });
      if (!req.account || req.account.id !== id)
        return fail("Sign in again.", 401);
      const token = req.token;
      if (action === "remind") {
        if (time === null)
          db.prepare("DELETE FROM reminders WHERE token=?").run(token);
        else {
          if (
            typeof time !== "string" ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
            typeof zone !== "string" ||
            !IANAZone.isValidZone(zone) ||
            (subscription != null && !validSub(subscription))
          )
            return fail("Try in-app reminders on this browser.");
          const sub = subscription
            ? {
                endpoint: subscription.endpoint,
                keys: {
                  p256dh: subscription.keys.p256dh,
                  auth: subscription.keys.auth,
                },
              }
            : null;
          if (sub)
            db.prepare(
              "DELETE FROM forecastAlerts WHERE endpoint=? AND token<>?",
            ).run(sub.endpoint, token);
          db.prepare(
            "INSERT OR REPLACE INTO reminders VALUES(?,?,?,?,?,(SELECT sent FROM reminders WHERE token=?))",
          ).run(
            token,
            time,
            zone,
            sub?.endpoint ?? null,
            sub ? JSON.stringify(sub) : null,
            token,
          );
        }
        return res.json({ saved: true });
      }
      if (!validDate(day) || day > DateTime.utc().plus({ days: 1 }).toISODate())
        return fail();
      if (action === "save") {
        if (
          !Number.isSafeInteger(revision) ||
          revision < 0 ||
          !Number.isInteger(mood) ||
          mood < 0 ||
          mood > 5 ||
          typeof note !== "string" ||
          note.length > 3000 ||
          typeof ritual !== "string" ||
          ritual.length > 220
        )
          return fail();
        const prev = db
          .prepare("SELECT revision FROM entries WHERE account=? AND day=?")
          .get(id, day);
        if ((prev?.revision || 0) !== revision)
          return fail(
            "This day changed elsewhere. Copy your draft and refresh.",
            409,
          );
        if (!note && !ritual && !mood)
          db.prepare("DELETE FROM entries WHERE account=? AND day=?").run(
            id,
            day,
          );
        else
          db.prepare("INSERT OR REPLACE INTO entries VALUES(?,?,?,?,?,?)").run(
            id,
            day,
            mood,
            note,
            ritual,
            revision + 1,
          );
      } else if (action !== "read") return fail();
      const entries = db
        .prepare(
          "SELECT day,mood,note,ritual,revision FROM entries WHERE account=? AND day BETWEEN date(?,'-6 days') AND ?",
        )
        .all(id, day, day);
      const reminder = db
        .prepare(
          "SELECT time,zone,endpoint IS NOT NULL AS push FROM reminders WHERE token=?",
        )
        .get(token);
      res.json({
        entries,
        reminder,
        alert: alerts.get(token) || null,
        publicKey: vapidDetails.publicKey,
      });
    },
  );
  const running = new Set();
  async function tick(now = DateTime.utc()) {
    const rows = db
      .prepare(
        "SELECT r.*,s.account,a.preferences FROM reminders r JOIN sessions s USING(token) JOIN accounts a ON a.id=s.account WHERE endpoint IS NOT NULL AND expires>?",
      )
      .all(+now);
    for (const row of rows) {
      const local = now.setZone(row.zone),
        day = local.toISODate(),
        clock = local.toFormat("HH:mm");
      if (
        running.has(row.token) ||
        row.sent === day ||
        clock < row.time ||
        local.diff(
          DateTime.fromISO(day + "T" + row.time, { zone: row.zone }),
          "minutes",
        ).minutes >= 60
      )
        continue;
      if (
        db
          .prepare("SELECT 1 FROM entries WHERE account=? AND day=?")
          .get(row.account, day)
      )
        continue;
      const focus = JSON.parse(row.preferences)?.focus;
      const body =
        {
          Career: "Choose one small win for your day.",
          Relationships: "Make a little space for connection.",
          Wellbeing: "Take a quiet minute to reset.",
        }[focus] || "Your daily ritual is ready. How are you feeling?";
      running.add(row.token);
      try {
        await deliver(JSON.parse(row.subscription), JSON.stringify({ body }), {
          TTL: 1800,
          timeout: 10000,
          vapidDetails,
        });
        db.prepare(
          "UPDATE reminders SET sent=? WHERE token=? AND endpoint=?",
        ).run(day, row.token, row.endpoint);
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          db.prepare("DELETE FROM reminders WHERE token=? AND endpoint=?").run(
            row.token,
            row.endpoint,
          );
        else
          console.warn("Reminder delivery failed", e.statusCode || "offline");
      } finally {
        running.delete(row.token);
      }
    }
  }
  const dispatch = async (now = DateTime.utc()) => {
    await Promise.all([tick(now), alerts.tick(now)]);
  };
  setInterval(
    () =>
      void dispatch().catch(() =>
        console.warn("Notification scheduler failed"),
      ),
    60000,
  ).unref();
  return dispatch;
}
