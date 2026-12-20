// Refuses to share the app on the internet while a known default password still works.
// node --conditions=react-server --env-file=.env.local --import tsx scripts/check-share-safe.mts
import { all, db } from "../src/lib/db";
import { verifyPassword } from "../src/lib/password";

const DEFAULTS = ["change-me-now", "test1234", "password", "123456", "12345678"];
const weak = all<{ login: string; role: string; pw_hash: string; disabled: number }>("select login, role, pw_hash, disabled from users")
  .filter((u) => !u.disabled && DEFAULTS.some((p) => verifyPassword(p, u.pw_hash)))
  .map((u) => `${u.role} "${u.login}"`);
const secretOk = (process.env.SESSION_SECRET ?? "").length >= 24;
db.close();

if (!secretOk) console.error("✖ SESSION_SECRET in .env.local is missing or shorter than 24 characters.");
if (weak.length) console.error(`✖ These accounts still use a default password: ${weak.join(", ")}.\n  Teacher page → reset the password (students) or change it, or disable the account.`);
if (!secretOk || weak.length) process.exit(1);
console.log("✔ Safe to share: no default passwords, session secret set.");
