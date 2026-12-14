import init from "sql.js";
import wasm from "sql.js/dist/sql-wasm-browser.wasm?url";
import schema from "../server/migrations/001.sql?raw";
import upgrades from "../server/migrations/002.sql?raw";
import { seed } from "../server/seed.js";
import { wallet } from "../server/pricing.js";
import { bookings, expire } from "../server/reservations.js";
import { catalog } from "../server/catalog.js";
import { management } from "../server/management.js";
import { community } from "../server/community.js";
import { now } from "./db.js";

const roles = { CUSTOMER: "Guest", OWNER: "Host", ADMIN: "Admin" };
const storageKey = "staynest.demo.3";
const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
let active = saved?.role || "CUSTOMER";
function persist(sqlite) {
  const bytes = sqlite.export();
  sqlite.run("PRAGMA foreign_keys=ON");
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  sessionStorage.setItem(
    storageKey,
    JSON.stringify({ role: active, db: btoa(raw) }),
  );
}
const routes = new Map();
function register(method, path, fn) {
  routes.set(method + " " + path, fn);
}
for (const module of [catalog, bookings, management, community])
  module(register);

register("get", "/me", async (db, u) => ({
  ...u,
  wallet: await wallet(db, u.id),
  likes: (
    await db.query("SELECT property_id FROM wishlists WHERE user_id=?", u.id)
  ).map((row) => row.property_id),
}));
register("get", "/account", async (db, u) => ({
  sessions: [],
  invites: [],
  transactions: await db.query(
    "SELECT * FROM loyalty_transactions WHERE user_id=? ORDER BY created DESC",
    u.id,
  ),
  notices: await db.query(
    "SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC",
    u.id,
  ),
}));
register("post", "/demo/switch", async (db, u, { body }) => {
  if (!Object.hasOwn(roles, body.role)) throw Error("Unknown demo role");
  active = body.role;
});
register("post", "/account", async (db, u, { body }) => {
  if (body.action !== "name" || !body.name?.trim())
    throw Error("Enter a display name");
  await db.query(
    "UPDATE users SET name=? WHERE id=?",
    body.name.trim().slice(0, 60),
    u.id,
  );
});

async function open() {
  const SQL = await init({ locateFile: () => wasm });
  const sqlite = new SQL.Database(
    saved
      ? Uint8Array.from(atob(saved.db), (ch) => ch.charCodeAt(0))
      : undefined,
  );
  sqlite.run("PRAGMA foreign_keys=ON");

  const query = async (sql, ...params) => {
    const statement = sqlite.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  };
  const db = { query, one: async (...args) => (await query(...args))[0] };
  if (saved) return { db, sqlite };
  sqlite.run(schema);
  sqlite.run(upgrades);
  for (const [role, name] of Object.entries(roles)) {
    await query(
      "INSERT INTO users (id,email,name,password,role,verified,created) VALUES (?,?,?,'',?,1,?)",
      role,
      name.toLowerCase() + "@example.invalid",
      name,
      role,
      now(),
    );
    await query("INSERT INTO loyalty_accounts (user_id) VALUES (?)", role);
  }
  await seed(db);
  await query("UPDATE properties SET owner_id='OWNER' WHERE id='demo-0'");
  return { db, sqlite };
}

// Save only this browser tab’s fictional records. No users, sessions, uploads or bookings leave this tab.
const instance = open();
async function dispatch(path, body) {
  const { db, sqlite } = await instance;
  const target = new URL(path, location.origin);
  const method = body ? "post" : "get";
  const args = target.pathname.split("/");
  let fn,
    params = {};
  for (const [key, handler] of routes) {
    const [verb, route] = key.split(" ");
    const parts = route.split("/");
    if (
      verb !== method ||
      parts.length !== args.length ||
      !parts.every((s, i) => s.startsWith(":") || s === args[i])
    )
      continue;
    fn = handler;
    parts.forEach((s, i) => {
      if (s.startsWith(":")) params[s.slice(1)] = decodeURIComponent(args[i]);
    });
    break;
  }
  if (!fn) throw Error("This action needs a connected StayNest server.");
  const request = {
    params,
    body,
    query: Object.fromEntries(target.searchParams),
  };
  if (body instanceof FormData) request.file = { buffer: body.get("image") };
  sqlite.run("BEGIN");
  try {
    await expire(db);
    const user = await db.one(
      "SELECT id,name,email,verified,role FROM users WHERE id=?",
      active,
    );
    const result = await fn(db, user, request);
    sqlite.run("COMMIT");
    if (body) {
      try {
        persist(sqlite);
      } catch {
        throw Object.assign(
          Error("Browser storage full. This change will be lost on refresh."),
          { committed: true },
        );
      }
    }
    return result ?? { ok: true };
  } catch (error) {
    if (!error.committed) sqlite.run("ROLLBACK");
    if (error.issues?.length) throw Error(error.issues[0].message);
    throw error;
  }
}
let queue = Promise.resolve();
export function demoRequest(path, body) {
  const result = queue.then(() => dispatch(path, body));
  queue = result.catch(() => {});
  return result;
}
