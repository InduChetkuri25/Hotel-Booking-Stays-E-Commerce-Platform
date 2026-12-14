import { backup, DatabaseSync } from "node:sqlite";
import { cpSync, mkdirSync, existsSync } from "node:fs";
import { resolve, sep, join, dirname } from "node:path";

const [mode, input] = process.argv.slice(2);
if (process.env.DATABASE_URL)
  throw Error("Use pg_dump and pg_restore for PostgreSQL");
if (!["backup", "restore"].includes(mode) || !input)
  throw Error("Supply backup or restore and a snapshot directory");
const data = resolve(process.env.DATA_DIR || "data");
const snapshot = resolve(input);
const [source, target] =
  mode === "backup" ? [data, snapshot] : [snapshot, data];
if (existsSync(target) || target.startsWith(source + sep))
  throw Error("Choose a new destination outside the source");
const db = new DatabaseSync(join(source, "stay.db"), { readOnly: true });
if (
  db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
  db.prepare("PRAGMA foreign_key_check").get()
)
  throw Error("Integrity check failed");
db.prepare("SELECT version FROM migrations").all();
mkdirSync(dirname(target), { mode: 0o700, recursive: true });
mkdirSync(target, { mode: 0o700 });
await backup(db, join(target, "stay.db"));
db.close();
cpSync(join(source, "images"), join(target, "images"), { recursive: true });
const copy = new DatabaseSync(join(target, "stay.db"));
// Previously issued sign-in and reset credentials must never be reactivated by a restore.
copy.exec("DELETE FROM sessions; DELETE FROM tokens;");
console.log(
  "Properties copied:",
  copy.prepare("SELECT COUNT(*) AS n FROM properties").get().n,
);
if (
  copy
    .prepare("SELECT name FROM sqlite_master WHERE name='auth_challenges'")
    .get()
)
  copy.exec(
    "DELETE FROM auth_challenges; DELETE FROM authenticators WHERE pending_until IS NOT NULL;",
  );
copy.close();
