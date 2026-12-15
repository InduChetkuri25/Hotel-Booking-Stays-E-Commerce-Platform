import { z } from "zod";
import { id, now, later } from "./db.js";
import {
  publication,
  freshness,
  date,
  integer,
  str,
  days,
  today,
  add,
  check,
} from "./common.js";

export const stay = z.object({
  start: date,
  end: date,
  adults: integer(1, 60).default(2),
  children: integer(0, 30).default(0),
  rooms: integer(1, 10).default(1),
  promo: z.string().trim().toUpperCase().max(24).default(""),
  points: integer(0, 10000000).default(0),
});
export const rules = z
  .object({
    earn: integer(1, 10000),
    days: integer(1, 3650),
    cap: integer(0, 50),
  })
  .parse({
    earn: process.env.LOYALTY_INR_PER_POINT || 50,
    days: process.env.LOYALTY_DAYS || 365,
    cap: process.env.LOYALTY_PERCENT || 20,
  });
export async function wallet(db, uid) {
  const credits = await db.query(
    "SELECT * FROM loyalty_transactions WHERE user_id=? AND remaining>0 AND expires>? ORDER BY expires",
    uid,
    now(),
  );
  const earned =
    (await db.one("SELECT earned FROM loyalty_accounts WHERE user_id=?", uid))
      ?.earned || 0;
  return {
    balance: credits.reduce((a, c) => a + c.remaining, 0),
    tier: earned >= 2000 ? "Gold" : earned >= 500 ? "Silver" : "Classic",
    earned,
    rules,
  };
}
export async function loyalty(db, r, action) {
  const uid = r.user_id;
  let points = JSON.parse(r.price).points;
  if (action === "Earn") {
    points = Math.floor(r.total / rules.earn);
    await db.query(
      "UPDATE loyalty_accounts SET earned=earned+? WHERE user_id=?",
      points,
      uid,
    );
  } else if (action === "Redeem") {
    let left = points;
    if (!left) return;
    for (const c of await db.query(
      "SELECT * FROM loyalty_transactions WHERE user_id=? AND remaining>0 AND expires>? ORDER BY expires",
      uid,
      now(),
    )) {
      const used = Math.min(left, c.remaining);
      await db.query(
        "UPDATE loyalty_transactions SET remaining=remaining-? WHERE id=?",
        used,
        c.id,
      );
      await db.query(
        "INSERT INTO redemptions VALUES (?,?,?)",
        r.id,
        c.id,
        used,
      );
      left -= used;
      if (!left) break;
    }
    check(!left, "Points have expired or been used", 409);
    points = -points;
  } else {
    if (!points) return;
    for (const c of await db.query(
      "SELECT * FROM redemptions WHERE reservation_id=?",
      r.id,
    )) {
      await db.query(
        "UPDATE loyalty_transactions SET remaining=remaining+? WHERE id=?",
        c.points,
        c.credit_id,
      );
    }
  }
  if (points)
    await db.query(
      "INSERT INTO loyalty_transactions VALUES (?,?,?,?,?,?,?,?)",
      id(),
      uid,
      r.id,
      points,
      action,
      now(),
      action === "Earn" ? later(rules.days * 86400000) : null,
      action === "Earn" ? points : 0,
    );
}
export async function inventory(db, room, s, exclude = "") {
  return db.query(
    `SELECT u.* FROM room_units u WHERE u.room_id=?
 AND NOT EXISTS(SELECT 1 FROM inventory_blocks b WHERE b.unit_id=u.id AND b.day>=? AND b.day<?)
 AND NOT EXISTS(SELECT 1 FROM room_nights n LEFT JOIN inventory_holds h ON h.reservation_id=n.reservation_id
 WHERE n.unit_id=u.id AND n.day>=? AND n.day<? AND n.reservation_id<>? AND (h.expires IS NULL OR h.expires>?)) ORDER BY u.label`,
    room,
    s.start,
    s.end,
    s.start,
    s.end,
    exclude,
    now(),
  );
}
export function roomCost(room, s, dates, rates) {
  const nights = dates.map((day) => {
    const special = rates.find((r) => r.day === day);
    const weekend = [0, 6].includes(new Date(day).getUTCDay());
    return {
      day,
      rate: special?.rate ?? Math.round(room.rate * (weekend ? 1.2 : 1)),
      reason: special ? "Seasonal" : weekend ? "Weekend" : "Standard",
    };
  });
  const base = nights.reduce((a, n) => a + n.rate, 0) * s.rooms;
  const extra =
    Math.max(0, s.adults + s.children - 2 * s.rooms) *
    room.extra *
    nights.length;
  return { nights, base, extra };
}
export async function price(db, room, s) {
  const dates = days(s.start, s.end);
  const rates = await db.query(
    "SELECT * FROM rate_calendars WHERE room_id=? AND day>=? AND day<?",
    room.id,
    s.start,
    s.end,
  );
  const { nights, base, extra } = roomCost(room, s, dates, rates);
  const offer =
    s.promo &&
    (await db.one(
      "SELECT * FROM promotions WHERE code=? AND active=1 AND until_day>=? AND (property_id IS NULL OR property_id=?)",
      s.promo,
      today(),
      room.property_id,
    ));
  check(!s.promo || offer, "This code is not valid for this stay", 400);
  const discount = Math.round(((base + extra) * (offer?.percent || 0)) / 100);
  const subtotal = base + extra - discount;
  check(
    s.points <= Math.floor((subtotal * rules.cap) / 100),
    "Points may cover up to " + rules.cap + "% of your discounted rate",
    400,
  );
  const net = subtotal - s.points;
  const tax = Math.round(net * 0.12),
    fee = Math.round(net * 0.03);
  return {
    nights,
    rooms: s.rooms,
    base,
    extra,
    discount,
    promo: s.promo,
    points: s.points,
    tax,
    fee,
    total: net + tax + fee,
  };
}
export function fits(room, s) {
  return (
    s.adults >= s.rooms && s.adults + s.children <= room.capacity * s.rooms
  );
}
export async function quote(db, u, body, existing) {
  const s = stay.parse(body);
  days(s.start, s.end);
  const room = check(
    await db.one(
      "SELECT r.*,p.policy FROM room_types r JOIN properties p ON p.id=r.property_id WHERE r.id=? AND p.status='APPROVED'" +
        publication(db),
      str().parse(body.room),
      ...freshness(db),
    ),
    "Room unavailable",
    404,
  );
  check(
    fits(room, s),
    "Check capacity and include at least one adult per room",
    400,
  );
  const units = await inventory(db, room.id, s, existing?.id);
  check(units.length >= s.rooms, "No longer available for these dates", 409);
  if (s.points && !existing)
    check(
      (await wallet(db, u.id)).balance >= s.points,
      "Insufficient points",
      409,
    );
  return {
    room,
    s,
    units: units.slice(0, s.rooms),
    price: await price(db, room, s),
  };
}
export function refundable(r) {
  if (r.policy === "Strict") return 0;
  if (r.start_day >= add(today(), 2)) return r.total;
  return Math.floor(r.total / 2);
}
