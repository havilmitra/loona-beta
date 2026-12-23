import {router} from "./openrouter.mjs";
import {dashboard,usage} from "./analytics.mjs";
import {compare,models,localQwen} from "./comparison.mjs";
import { randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";

const hash = (s) => createHash("sha256").update(s).digest("hex");
const clean = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";
export const inviteError =
  "Check your invited email and code. The invite may have expired or already been used.";
export function betaAccess(db, setup = process.env.LOONA_FIRST_ADMIN) {
  db.exec(`CREATE TABLE IF NOT EXISTS betaInvites(email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS betaMembers(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, owner INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,joined INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS betaFeedback(id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, message TEXT NOT NULL,created INTEGER NOT NULL);`);
  // This secret can authorize one new signup on a fresh database only.
  db.exec("CREATE TABLE IF NOT EXISTS firstAdminSetup(id INTEGER PRIMARY KEY CHECK(id=1), digest TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)");
  const parsed = /^([^\s@:]+@[^\s@:]+\.[^\s@:]+):([A-Za-z0-9]{24,64})$/.exec(setup?.trim() || "");
  const fingerprint = (mail, code) => hash(JSON.stringify([clean(mail), code]));
  const setupDigest = parsed && fingerprint(parsed[1], parsed[2]);
  if (setup && !parsed) console.warn("Invalid LOONA_FIRST_ADMIN format. Expected email:randomCode (24–64 letters or digits).");
  if (setupDigest) {
    db.prepare(`INSERT INTO firstAdminSetup(id,digest,expires)
      SELECT 1,?,? WHERE NOT EXISTS(SELECT 1 FROM accounts)
      ON CONFLICT(id) DO UPDATE SET digest=excluded.digest,expires=excluded.expires
      WHERE used=0 AND digest<>excluded.digest`).run(setupDigest,Date.now()+86400000);
  }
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
    if (setupDigest && fingerprint(email,code.trim()) === setupDigest) {
      const where = " WHERE id=1 AND used=0 AND digest=? AND expires>? AND NOT EXISTS(SELECT 1 FROM accounts)";
      const valid = consume
        ? db.prepare("UPDATE firstAdminSetup SET used=1" + where).run(setupDigest, Date.now()).changes === 1
        : !!db.prepare("SELECT 1 FROM firstAdminSetup" + where).get(setupDigest, Date.now());
      return valid && "first-admin";
    }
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
  const comparing=new Set();
  function install(app, qaLog) {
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
      async (req, res) => {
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
            .json({ error: "Only the beta owner can access this feature." });
        if(action==="dashboard"){
          if(![7,30,90].includes(req.body.days))return res.status(400).json({error:"Invalid dashboard period."});
          return res.json(dashboard(db,req.body.days))
        }
        if(["compare","qwenInput","qwenSave"].includes(action)){
          const {entry,confirmed}=req.body;
          if(!Number.isSafeInteger(entry)||confirmed!==true)return res.status(400).json({error:"Confirm the comparison first."});
          const row=qaLog.entry(entry);
          if(!row)return res.status(404).json({error:"This exchange is no longer available."});
          if(comparing.has(entry)||comparing.size>=2)return res.status(409).json({error:"Comparison in progress. Try again shortly."});
          if(action!=="compare"){
            const result=localQwen(row,action==="qwenInput"?undefined:req.body.answer??null);
            if(!result)return res.status(409).json({error:"Invalid answer or a Qwen result already exists. Refresh the log."});
            if(result.review){qaLog.save(entry,result.review);usage(result.review.answers.qwen.model,"Local comparison",true)}
            return res.json(result);
          }
          if(req.body.viaRouter !== undefined && (typeof req.body.viaRouter !== "boolean" || (req.body.viaRouter && !router)))
            return res.status(400).json({error:"Invalid or unavailable OpenRouter selection."});
          comparing.add(entry);
          try{
            const result=await compare(row,review=>qaLog.save(entry,review),()=>member(id)?.owner&&qaLog.entry(entry),req.body.viaRouter);
            return res.json(result);
          }catch{
            return res.status(409).json({error:"Cannot save this comparison. Refresh the log."});
          }finally{comparing.delete(entry)}
        }
        if (action === "qa") {
          const page = qaLog.page(req.body);
          return page ? res.json({...page,models,router}) : res.status(400).json({ error: "Invalid log filter." });
        }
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
