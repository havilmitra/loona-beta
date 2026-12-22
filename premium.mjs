import { DateTime } from "luxon";
import { rateLimit } from "express-rate-limit";
const WEEK = 7 * 86400000;
const monday = (ms) =>
  DateTime.fromMillis(ms, { zone: "utc" }).startOf("week").toMillis();

export function createPlans(db, test, clock = Date.now, beta = false) {
  db.exec(`CREATE TABLE IF NOT EXISTS balances(
 account TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 test INTEGER,week INTEGER,remaining INTEGER CHECK(remaining>=0),
 extra INTEGER CHECK(extra>=0),started INTEGER,cancelAt INTEGER,
 PRIMARY KEY(account,test));
 CREATE TABLE IF NOT EXISTS testOrders(
 account TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 receipt TEXT,action TEXT,created INTEGER,PRIMARY KEY(account,receipt))`);
  const mode = beta ? 2 : Number(test);
  const read = db.prepare("SELECT * FROM balances WHERE account=? AND test=?");
  const save = db.prepare(
    "INSERT OR REPLACE INTO balances VALUES(?,?,?,?,?,?,?)",
  );
  // One synchronous SQLite transaction per update. No transaction spans model inference.
  function change(id, action = "status", receipt = null) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const now = clock(),
        week = monday(now);
      let {
        remaining,
        extra,
        started,
        cancelAt,
        week: previous,
      } = read.get(id, mode) ?? {
        week,
        remaining: beta ? 10 : 5,
        extra: 0,
        started: beta ? now : null,
        cancelAt: null,
      };
      if (cancelAt !== null && cancelAt <= now) {
        started = cancelAt = null;
        remaining = 5;
      } else if (week > previous)
        remaining =
          started === null ? 5 : remaining + 10 * ((week - previous) / WEEK);
      let end = null;
      if (started !== null && !beta) {
        const start = DateTime.fromMillis(started, { zone: "utc" }),
          today = DateTime.fromMillis(now, { zone: "utc" });
        const months =
          (today.year - start.year) * 12 + today.month - start.month;
        end = start.plus({ months }).toMillis();
        if (end <= now) end = start.plus({ months: months + 1 }).toMillis();
      }
      if (action === "spend") {
        if (remaining > 0) remaining--;
        else if (extra > 0) extra--;
        else throw Error("No questions left");
      } else if (action !== "status") {
        if (
          beta ||
          !test ||
          typeof receipt !== "string" ||
          !/^[-a-f0-9]{36}$/i.test(receipt)
        )
          throw Error("Invalid test order");
        const prior = db
          .prepare(
            "SELECT action FROM testOrders WHERE account=? AND receipt=?",
          )
          .get(id, receipt);
        if (prior && prior.action !== action) throw Error("Order mismatch");
        if (!prior) {
          if (action === "upgrade" && started === null) {
            started = now;
            end = DateTime.fromMillis(now, { zone: "utc" })
              .plus({ months: 1 })
              .toMillis();
            remaining = 10;
          } else if (action === "topup" && started !== null) extra += 10;
          else if (action === "cancel" && started !== null) cancelAt = end;
          else if (action === "resume" && started !== null) cancelAt = null;
          else throw Error("Plan changed");
          db.prepare("INSERT INTO testOrders VALUES(?,?,?,?)").run(
            id,
            receipt,
            action,
            now,
          );
        }
      }
      save.run(id, mode, week, remaining, extra, started, cancelAt);
      db.exec("COMMIT");
      return {
        test,
        beta,
        pro: started !== null,
        remaining,
        extra,
        total: remaining + extra,
        next: week + WEEK,
        end,
        canceled: cancelAt !== null,
      };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  // This app runs one model queue in one Node process. Block overlapping
  // questions per account, including requests from another browser.
  const active = new Set();
  function reserve(id) {
    if (active.has(id)) return { status: 409 };
    if (!change(id).total) return { status: 402 };
    active.add(id);
    return {
      finish(success) {
        if (active.delete(id) && success) change(id, "spend");
      },
    };
  }
  return { change, reserve };
}

export function installPremium(app, db, beta = false) {
  const test =
    process.env.LOONA_PREMIUM_TEST === "1" ||
    (process.env.LOONA_PREMIUM_TEST == null &&
      process.env.NODE_ENV !== "production");
  const plans = createPlans(db, beta ? false : test, Date.now, beta);
  app.post(
    "/api/plan",
    rateLimit({
      windowMs: 60000,
      limit: 60,
      keyGenerator: (r) => r.token,
      message: { error: "Please wait a minute and try again." },
    }),
    (req, res) => {
      const { id, action, receipt } = req.body ?? {};
      if (!req.account || req.account.id !== id)
        return res
          .status(401)
          .json({ error: "Reload Loona to sign in again." });
      if (beta && action !== "status")
        return res
          .status(403)
          .json({
            error: "Pro is included during beta. Purchases are disabled.",
          });
      if (!["status", "upgrade", "cancel", "resume", "topup"].includes(action))
        return res.sendStatus(400);
      try {
        res.json(plans.change(id, action, receipt));
      } catch {
        res.status(409).json({
          error: "Couldn’t update your plan. Refresh to check your balance.",
        });
      }
    },
  );
  return plans;
}
