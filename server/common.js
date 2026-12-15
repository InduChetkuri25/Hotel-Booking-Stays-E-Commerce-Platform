import { z } from "zod";
import { id, now } from "./db.js";
export const str = (max = 100) => z.string().trim().min(1).max(max);
export const integer = (min = 0, max = 100000) =>
  z.coerce.number().int().min(min).max(max);
export const date = z.iso.date();
export function check(ok, message = "Access denied", status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status });
  return ok;
}
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const add = (day, n) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function days(start, end, max = 31) {
  date.parse(start);
  date.parse(end);
  const n = (Date.parse(end) - Date.parse(start)) / 86400000;
  check(
    start >= today() && n > 0 && n <= max && end <= add(today(), 730),
    "Choose 1–" + max + " nights within the next two years",
    400,
  );
  return Array.from({ length: n }, (_, i) => add(start, i));
}
export const audit = (db, u, action, key) =>
  db.query(
    "INSERT INTO audit_logs VALUES (?,?,?,?,?)",
    id(),
    u?.id || null,
    action,
    key,
    now(),
  );
export const notify = (db, uid, body) =>
  db.query(
    "INSERT INTO notifications VALUES (?,?,?,?)",
    id(),
    uid,
    body,
    now(),
  );
// Exclude expired evidence in both browsing and checkout, even without a scheduled worker.
export function publication(db) {
  return db.production
    ? " AND p.demo=0 AND EXISTS(SELECT 1 FROM listing_checks c WHERE c.property_id=p.id AND c.reviewed>=?)"
    : "";
}
export const cutoff = () => new Date(Date.now() - 90 * 86400000).toISOString();
export const freshness = (db) => (db.production ? [cutoff()] : []);
export const plans = { Starter: 0, Professional: 999, Business: 2499 };
export async function plan(db, uid) {
  const sub = await db.one(
    "SELECT * FROM subscriptions WHERE user_id=? ORDER BY created DESC LIMIT 1",
    uid,
  );
  return sub?.expires > now() ? sub.plan : "Starter";
}
export async function owner(db, u) {
  check(["OWNER", "MANAGER"].includes(u.role));
  if (u.role === "OWNER") return u.id;
  check(
    u.owner_id &&
      (await plan(db, u.owner_id)) === "Business" &&
      (await db.one(
        "SELECT id FROM users WHERE id=? AND disabled=0",
        u.owner_id,
      )),
    "Team access is inactive",
  );
  return u.owner_id;
}
export async function managed(db, u, key) {
  const uid = await owner(db, u);
  return check(
    await db.one(
      "SELECT * FROM properties WHERE owner_id=? AND id=?",
      uid,
      key,
    ),
  );
}
