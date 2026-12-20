// Set a user's password: npm run set-password -- <login> <new-password>
import { db, run, one } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";

const [login, pw] = process.argv.slice(2);
if (!login || !pw || pw.length < 8) throw new Error("usage: npm run set-password -- <login> <new-password (8+ characters)>");
if (!one("select 1 from users where login = ?", login.toLowerCase())) throw new Error(`no user with login "${login}"`);
run("update users set pw_hash = ?, must_change_pw = 0, failed = 0, locked_until = 0 where login = ?", hashPassword(pw), login.toLowerCase());
console.log(`Password updated for ${login}.`);
db.close();
