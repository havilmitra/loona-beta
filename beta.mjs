import { randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";

const hash = (s) => createHash("sha256").update(s).digest("hex");
const clean = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";
export const inviteError =
  "Check your invited email and code. The invite may have expired or already been used.";
export function betaAccess(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS betaInvites(email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS betaMembers(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, owner INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,joined INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS betaFeedback(id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, message TEXT NOT NULL,created INTEGER NOT NULL);`);
  const member = (id) =>
    db
      .prepare("SELECT owner FROM betaMembers WHERE account=? AND active=1")
      .get(id);
  function issue(email) {
    email = clean(email);
    if (
      email.length > 254 ||
      !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.split("@").length !== 2
    )
      throw Error("Enter a valid email address.");
    if (db.prepare("SELECT 1 FROM accounts WHERE email=?").get(email))
      throw Error("This account already exists.");
    const code = randomBytes(12).toString("hex").toUpperCase();
    const expires = Date.now() + 7 * 86400000;
    db.prepare("INSERT OR REPLACE INTO betaInvites VALUES(?,?,?)").run(
      email,
      hash(code),
      expires,
    );
    return { email, code: code.match(/.{4}/g).join("-"), expires };
  }
  function check(email, code, consume = false) {
    if (typeof code !== "string" || code.length > 64) return false;
    const args = [
      clean(email),
      hash(code.replace(/[\s-]/g, "").toUpperCase()),
      Date.now(),
    ];
    const where = " FROM betaInvites WHERE email=? AND digest=? AND expires>?";
    return consume
      ? db.prepare("DELETE" + where).run(...args).changes === 1
      : !!db.prepare("SELECT 1" + where).get(...args);
  }
  function install(app) {
    app.post(
      "/api/invite-check",
      rateLimit({
        windowMs: 60000,
        limit: 25,
        validate: { xForwardedForHeader: false },
        message: { error: "Try again in a minute." },
      }),
      (req, res) => {
        if (!check(req.body?.email, req.body?.invite))
          return res.status(403).json({ error: inviteError });
        res.json({ ok: true });
      },
    );
    app.post(
      "/api/beta",
      rateLimit({
        windowMs: 60000,
        limit: 40,
        keyGenerator: (r) => r.token,
        message: { error: "Try again in a minute." },
      }),
      (req, res) => {
        const { id, action, email, message } = req.body ?? {};
        if (!req.account || req.account.id !== id)
          return res.status(401).json({ error: "Sign in again." });
        if (action === "feedback") {
          if (
            typeof message !== "string" ||
            !message.trim() ||
            message.length > 1500
          )
            return res
              .status(400)
              .json({ error: "Enter up to 1,500 characters." });
          db.prepare(
            "INSERT INTO betaFeedback(account,message,created) VALUES(?,?,?)",
          ).run(id, message.trim(), Date.now());
          return res.json({ ok: true });
        }
        if (!member(id)?.owner)
          return res
            .status(403)
            .json({ error: "Only the beta owner can manage invites." });
        let invite;
        if (action === "invite") {
          try {
            invite = issue(email);
          } catch (e) {
            return res.status(400).json({ error: e.message });
          }
        } else if (action === "cancel") {
          db.prepare("DELETE FROM betaInvites WHERE email=?").run(clean(email));
        } else if (action === "pause" || action === "restore") {
          const target = db
            .prepare(
              "SELECT id FROM accounts JOIN betaMembers ON account=id WHERE email=? AND owner=0",
            )
            .get(clean(email));
          if (!target)
            return res.status(404).json({ error: "Tester not found." });
          db.prepare("UPDATE betaMembers SET active=? WHERE account=?").run(
            Number(action === "restore"),
            target.id,
          );
          if (action === "pause")
            db.prepare("DELETE FROM sessions WHERE account=?").run(target.id);
        } else if (action !== "list") return res.sendStatus(400);
        res.json({
          invite,
          pending: db
            .prepare(
              "SELECT email,expires FROM betaInvites ORDER BY expires DESC",
            )
            .all(),
          testers: db
            .prepare(
              "SELECT email,active FROM betaMembers JOIN accounts ON id=account WHERE owner=0 ORDER BY joined DESC",
            )
            .all(),
          feedback: db
            .prepare(
              "SELECT email,message,created FROM betaFeedback JOIN accounts ON accounts.id=account ORDER BY created DESC LIMIT 100",
            )
            .all(),
        });
      },
    );
  }
  return { check, member, issue, install };
}
