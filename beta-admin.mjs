import { DatabaseSync } from "node:sqlite";
import { betaAccess } from "./beta.mjs";
const db = new DatabaseSync(
  (process.env.LOONA_DATA || "private") + "/loona.sqlite",
  { open: true },
);
const beta = betaAccess(db);
const [action, mail] = process.argv.slice(2);
const email = mail?.trim().toLowerCase();
if (action === "owner") {
  const account = db
    .prepare("SELECT id FROM accounts WHERE email=?")
    .get(email);
  if (!account) throw Error("Account not found.");
  db.prepare(
    "INSERT OR REPLACE INTO betaMembers(account,owner,joined) VALUES(?,1,?)",
  ).run(account.id, Date.now());
  console.log("Beta owner enabled.");
} else if (action === "invite") {
  const invite = beta.issue(email);
  console.log(
    "Single-use code",
    invite.code,
    "expires",
    new Date(invite.expires).toISOString(),
  );
} else
  throw Error(
    "Use node beta-admin.mjs invite EMAIL or node beta-admin.mjs owner EMAIL",
  );
db.close();
