import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { seed } from "./seed.js";

export const id = randomUUID;
export const now = () => new Date().toISOString();
export const later = (ms) => new Date(Date.now() + ms).toISOString();
export const data = process.env.DATA_DIR || "data";
mkdirSync(data + "/images", { recursive: true, mode: 0o700 });
const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null;
const sqlite = pool ? null : new DatabaseSync(data + "/stay.db");
sqlite?.exec(
  "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000",
);
export async function close() {
  if (pool) await pool.end();
  else sqlite.close();
}

function adapter(client) {
  // All reads within this snapshot share a transaction and a single pg client.
  // Keep requests ordered when multiple callers await results together.
  let pending = Promise.resolve();
  function send(sql, args) {
    const result = pending.then(() => client.query(sql, args));
    pending = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  const query = async (sql, ...args) => {
    if (!client) return sqlite.prepare(sql).all(...args);
    let i = 0;
    return (
      await send(
        sql.replaceAll("?", () => "$" + ++i),
        args,
      )
    ).rows;
  };
  const exec = (sql) => (client ? send(sql) : sqlite.exec(sql));
  const one = async (...args) => (await query(...args))[0];
  return {
    query,
    one,
    exec,
    production: process.env.NODE_ENV === "production",
  };
}

// Use an exclusive SQLite writer or transaction-scoped Postgres lock, including across processes.
let tail = Promise.resolve();
async function transaction(fn, read) {
  const client = pool ? await pool.connect() : null;
  const db = adapter(client);
  try {
    await db.exec(
      client
        ? read
          ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
          : "BEGIN"
        : read
          ? "BEGIN"
          : "BEGIN IMMEDIATE",
    );
    if (client && !read) await db.exec("SELECT pg_advisory_xact_lock(732821)");
    const result = await fn(db);
    await db.exec("COMMIT");
    return result;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  } finally {
    client?.release();
  }
}
export function tx(fn, read = false) {
  if (pool) return transaction(fn, read);
  const result = tail.then(() => transaction(fn, read));
  tail = result.catch(() => {});
  return result;
}
export async function migrate() {
  await tx(async (db) => {
    await db.exec(
      "CREATE TABLE IF NOT EXISTS migrations (version TEXT PRIMARY KEY)",
    );
    for (const version of ["001", "002", "003", "004"]) {
      if (
        await db.one("SELECT version FROM migrations WHERE version=?", version)
      )
        continue;
      await db.exec(
        readFileSync(
          new URL("./migrations/" + version + ".sql", import.meta.url),
          "utf8",
        ),
      );
      await db.query("INSERT INTO migrations VALUES (?)", version);
      if (version === "001" && process.env.SEED_DEMO !== "false")
        await seed(db);
    }
  });
}
