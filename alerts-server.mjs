import { DateTime, IANAZone } from "luxon";
import { rateLimit } from "express-rate-limit";
import { eligible, forecastMessage } from "./alerts.mjs";

export function installAlerts(app, db, { validSub, deliver, vapidDetails }) {
  db.exec(`CREATE TABLE IF NOT EXISTS forecastAlerts(
 token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,
 time TEXT NOT NULL, zone TEXT NOT NULL, days TEXT NOT NULL, private INTEGER NOT NULL,
 endpoint TEXT UNIQUE, subscription TEXT, created INTEGER NOT NULL, sent TEXT, retry INTEGER DEFAULT 0, status TEXT);`);
  const get = (token) =>
    db
      .prepare(
        "SELECT time,zone,days,private,created,sent,endpoint IS NOT NULL AS push,status FROM forecastAlerts WHERE token=?",
      )
      .get(token);
  const send = (sub, body, test = false) =>
    deliver(JSON.parse(sub), JSON.stringify({ kind: "forecast", body, test }), {
      TTL: test ? 60 : 1800,
      timeout: 10000,
      vapidDetails,
    });
  const sent = db.prepare(
    "UPDATE forecastAlerts SET sent=?,status='sent',retry=0 WHERE token=? AND created=?",
  );
  const failure = (row, e, now) => {
    const gone = e.statusCode === 410 || e.statusCode === 404;
    if (gone)
      db.prepare(
        "UPDATE forecastAlerts SET status='expired',subscription=NULL,endpoint=NULL WHERE token=? AND created=?",
      ).run(row.token, row.created);
    else
      db.prepare(
        "UPDATE forecastAlerts SET status='failed',retry=? WHERE token=? AND created=?",
      ).run(+now + 300000, row.token, row.created);
  };
  app.post(
    "/api/alerts",
    rateLimit({ windowMs: 60000, limit: 12, keyGenerator: (req) => req.token }),
    async (req, res) => {
      const { id, action, time, zone, days, privateMode, subscription } =
        req.body || {};
      const fail = (error, status = 400) => res.status(status).json({ error });
      if (!req.account || req.account.id !== id)
        return fail("Sign in again.", 401);
      const token = req.token;
      const now = DateTime.utc();
      if (action === "off")
        db.prepare("DELETE FROM forecastAlerts WHERE token=?").run(token);
      else if (action === "dismiss") {
        const row = get(token);
        if (!row || row.push || !eligible(row, now))
          return fail("This forecast is no longer due.");
        sent.run(now.setZone(row.zone).toISODate(), token, row.created);
      } else if (action === "test") {
        const row = db
          .prepare(
            "SELECT token,created,subscription FROM forecastAlerts WHERE token=?",
          )
          .get(token);
        if (!row?.subscription) return fail("Save browser push first.");
        try {
          await send(row.subscription, "Test notification from Loona.", true);
          db.prepare(
            "UPDATE forecastAlerts SET status=NULL,retry=0 WHERE token=? AND created=? AND status='failed'",
          ).run(token, row.created);
        } catch (e) {
          failure(row, e, now);
          return fail("Push failed. Check permission and save again.", 502);
        }
      } else if (action === "save") {
        if (
          typeof time !== "string" ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
          typeof zone !== "string" ||
          !IANAZone.isValidZone(zone) ||
          typeof days !== "string" ||
          !/^([1-7]){1,7}$/.test(days) ||
          new Set(days).size !== days.length ||
          typeof privateMode !== "boolean"
        )
          return fail("Choose a time and at least one day.");
        if (subscription != null && !validSub(subscription))
          return fail("This push service is unsupported. Choose In app.");
        const sub = subscription
          ? {
              endpoint: subscription.endpoint,
              keys: {
                auth: subscription.keys.auth,
                p256dh: subscription.keys.p256dh,
              },
            }
          : null;
        // One subscription can be used for both kinds of alert in this session.
        if (sub)
          db.prepare("DELETE FROM reminders WHERE endpoint=? AND token<>?").run(
            sub.endpoint,
            token,
          );
        const previous = get(token);
        db.prepare(
          "INSERT OR REPLACE INTO forecastAlerts(token,time,zone,days,private,endpoint,subscription,created,sent) VALUES(?,?,?,?,?,?,?,?,?)",
        ).run(
          token,
          time,
          zone,
          days,
          Number(privateMode),
          sub?.endpoint ?? null,
          sub ? JSON.stringify(sub) : null,
          +now,
          previous?.sent ?? null,
        );
      } else return fail("Unknown action.");
      return res.json({ alert: get(token) || null });
    },
  );
  const pending = new Set();
  async function tick(now = DateTime.utc()) {
    const rows = db
      .prepare(
        "SELECT f.*,s.account,1 AS push FROM forecastAlerts f JOIN sessions s USING(token) WHERE s.expires>? AND f.endpoint IS NOT NULL AND f.retry<=?",
      )
      .all(+now, +now);
    for (const row of rows) {
      if (pending.has(row.token) || !eligible(row, now)) continue;
      const account = db
        .prepare(
          "SELECT a.profile FROM accounts a JOIN sessions s ON a.id=s.account JOIN forecastAlerts f ON f.token=s.token WHERE f.token=? AND f.created=? AND s.expires>? AND f.sent IS ?",
        )
        .get(row.token, row.created, +now, row.sent);
      if (!account) continue;
      const local = now.setZone(row.zone);
      pending.add(row.token);
      try {
        await send(
          row.subscription,
          forecastMessage(JSON.parse(account.profile), local, row.private),
        );
        sent.run(local.toISODate(), row.token, row.created);
      } catch (e) {
        failure(row, e, now);
      } finally {
        pending.delete(row.token);
      }
    }
  }
  return { get, tick };
}
