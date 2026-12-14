import { z } from "zod";
import { id, now, later } from "./db.js";
import { str, check, today, add, managed, notify, audit } from "./common.js";
import { quote, loyalty, refundable } from "./pricing.js";

export async function expire(db) {
  const expired = await db.query(
    "SELECT reservation_id FROM inventory_holds WHERE expires<=?",
    now(),
  );
  for (const { reservation_id: key } of expired) {
    await db.query("UPDATE reservations SET state='EXPIRED' WHERE id=?", key);
    await release(db, key);
  }
}
async function release(db, key) {
  await db.query("DELETE FROM room_nights WHERE reservation_id=?", key);
  await db.query("DELETE FROM inventory_holds WHERE reservation_id=?", key);
}
async function allocate(db, key, q) {
  for (const unit of q.units) {
    await db.query("INSERT INTO reservation_rooms VALUES (?,?)", key, unit.id);
    for (const n of q.price.nights)
      await db.query(
        "INSERT INTO room_nights VALUES (?,?,?)",
        unit.id,
        n.day,
        key,
      );
  }
}
async function settle(db, key, amount, price) {
  if (amount > 0)
    await db.query(
      "INSERT INTO payments VALUES (?,?,?,'SIMULATED',?)",
      id(),
      key,
      amount,
      now(),
    );
  if (amount < 0)
    await db.query(
      "INSERT INTO refunds VALUES (?,?,?,'SIMULATED',?)",
      id(),
      key,
      -amount,
      now(),
    );
  if (amount)
    await db.query(
      "INSERT INTO invoices VALUES (?,?,?,?,?)",
      id(),
      key,
      amount,
      now(),
      price
        ? JSON.stringify(price)
        : (await db.one("SELECT price FROM reservations WHERE id=?", key))
            .price,
    );
}
export const tripsSQL = `SELECT r.*,t.name AS room,p.name AS property,p.id AS property_id,p.demo,p.city,p.owner_id,p.photo,p.arrival,p.departure,p.address,h.expires,g.name AS guest,g.phone
 FROM reservations r JOIN room_types t ON r.room_id=t.id JOIN properties p ON p.id=t.property_id
 LEFT JOIN guests g ON r.id=g.reservation_id LEFT JOIN inventory_holds h ON h.reservation_id=r.id`;
export async function trip(db, u, key) {
  const row = check(
    await db.one(tripsSQL + " WHERE r.id=? AND r.user_id=?", key, u.id),
    "Booking not found",
    404,
  );
  if (row.expires && row.expires <= now()) row.state = "EXPIRED";
  return {
    ...row,
    price: JSON.parse(row.price),
    refundable: refundable(row),
    review: await db.one("SELECT * FROM reviews WHERE reservation_id=?", key),
    invoices: await db.query(
      "SELECT * FROM invoices WHERE reservation_id=? ORDER BY created",
      key,
    ),
    refunds: await db.query(
      "SELECT * FROM refunds WHERE reservation_id=?",
      key,
    ),
  };
}
export function bookings(api) {
  api(
    "post",
    "/quote",
    async (db, u, { body }) => (await quote(db, u, body)).price,
  );
  api("post", "/holds", async (db, u, { body }) => {
    const q = await quote(db, u, body);
    const { s, room, price } = q;
    if (body.expected !== undefined)
      check(
        body.expected === price.total,
        "Price changed. Review the quote again.",
        409,
      );
    const key = id();
    await db.query(
      "INSERT INTO reservations VALUES (?,?,?,?,?,?,?,?,'DRAFT',?,?,?,?)",
      key,
      u.id,
      room.id,
      s.start,
      s.end,
      s.adults,
      s.children,
      s.rooms,
      price.total,
      JSON.stringify(price),
      room.policy,
      now(),
    );
    await allocate(db, key, q);
    await db.query(
      "INSERT INTO inventory_holds VALUES (?,?)",
      key,
      later(10 * 60000),
    );
    await db.query("UPDATE reservations SET state='HELD' WHERE id=?", key);
    await audit(db, u, "HOLD", key);
    return trip(db, u, key);
  });
  api("get", "/trips", (db, u) =>
    db.query(tripsSQL + " WHERE r.user_id=? ORDER BY r.created DESC", u.id),
  );
  api("get", "/trips/:id", (db, u, { params }) => trip(db, u, params.id));
  api(
    "post",
    "/trips/:id/pay",
    async (db, u, { body, params: { id: key } }) => {
      const r = await trip(db, u, key);
      if (r.state === "CONFIRMED") return r;
      check(
        ["HELD", "PAYMENT_PENDING"].includes(r.state) && r.expires > now(),
        "Hold expired or closed. Search again.",
        409,
      );
      const g = z
        .object({
          name: str(),
          phone: z.string().regex(/^[+0-9 ()-]{7,20}$/),
          billing: str(300),
          method: z.enum(["success", "failure"]),
        })
        .parse(body);
      check(
        (
          await db.one(
            "SELECT status FROM properties WHERE id=?",
            r.property_id,
          )
        ).status === "APPROVED",
        "Listing unavailable",
        409,
      );
      await db.query(
        "UPDATE reservations SET state='PAYMENT_PENDING' WHERE id=?",
        key,
      );
      if (g.method === "failure") {
        await db.query(
          "INSERT INTO payments VALUES (?,?,?,'FAILED',?)",
          id(),
          key,
          r.total,
          now(),
        );
        return trip(db, u, key);
      }
      await loyalty(db, { ...r, price: JSON.stringify(r.price) }, "Redeem");
      await db.query(
        "INSERT INTO guests VALUES (?,?,?,?)",
        key,
        g.name,
        g.phone,
        g.billing,
      );
      await settle(db, key, r.total);
      await db.query("DELETE FROM inventory_holds WHERE reservation_id=?", key);
      await db.query(
        "UPDATE reservations SET state='CONFIRMED' WHERE id=?",
        key,
      );
      await notify(db, u.id, "Simulated booking confirmed at " + r.property);
      if (r.owner_id)
        await notify(db, r.owner_id, "New simulated booking at " + r.property);
      await audit(db, u, "CONFIRMED", key);
      return trip(db, u, key);
    },
  );
  api(
    "post",
    "/trips/:id/change",
    async (db, u, { params: { id: key }, body }) => {
      const r = await trip(db, u, key);
      check(
        r.state === "CONFIRMED" &&
          r.start_day >= add(today(), 2) &&
          r.policy === "Flexible",
        "Only flexible stays at least two days away can change",
        409,
      );
      const q = await quote(
        db,
        u,
        {
          ...body,
          room: r.room_id,
          promo: r.price.promo,
          points: r.price.points,
        },
        r,
      );
      const { price, s } = q;
      if (body.apply !== true) return price;
      check(
        body.expected === price.total,
        "Price changed. Review the new quote.",
        409,
      );
      await release(db, key);
      await db.query(
        "DELETE FROM reservation_rooms WHERE reservation_id=?",
        key,
      );
      await allocate(db, key, q);
      await settle(db, key, price.total - r.total, price);
      await db.query(
        "UPDATE reservations SET start_day=?, end_day=?, adults=?,children=?,quantity=?,total=?,price=? WHERE id=?",
        s.start,
        s.end,
        s.adults,
        s.children,
        s.rooms,
        price.total,
        JSON.stringify(price),
        key,
      );
      await audit(db, u, "MODIFIED", key);
      return trip(db, u, key);
    },
  );
  api("post", "/trips/:id/cancel", async (db, u, { params: { id: key } }) => {
    const r = await trip(db, u, key);
    check(
      ["HELD", "PAYMENT_PENDING", "CONFIRMED"].includes(r.state) &&
        r.start_day >= today(),
      "Booking cannot be cancelled",
      409,
    );
    await release(db, key);
    await db.query("UPDATE reservations SET state='CANCELLED' WHERE id=?", key);
    if (r.state === "CONFIRMED") {
      if (r.refundable) {
        await settle(db, key, -r.refundable);
        await db.query(
          "UPDATE reservations SET state='REFUNDED' WHERE id=?",
          key,
        );
      }
      await loyalty(db, { ...r, price: JSON.stringify(r.price) }, "Return");
    }
    await audit(db, u, "CANCELLED", key);
    return trip(db, u, key);
  });
  api("post", "/manage/trips/:id", async (db, u, { params, body }) => {
    const r = check(await db.one(tripsSQL + " WHERE r.id=?", params.id));
    if (u.role !== "ADMIN") await managed(db, u, r.property_id);
    if (body.state === "CHECKED_IN")
      check(
        r.state === "CONFIRMED" &&
          r.start_day <= today() &&
          r.end_day > today(),
        "Check-in requires a current confirmed stay",
        409,
      );
    else if (body.state === "CHECKED_OUT") {
      check(r.state === "CHECKED_IN", "Check in first", 409);
      await loyalty(db, r, "Earn");
    } else {
      check(
        u.role === "ADMIN" &&
          body.state === "REFUNDED" &&
          ["CANCELLED", "CONFIRMED", "REFUNDED"].includes(r.state),
      );
      const refunded = Number(
        (
          await db.one(
            "SELECT COALESCE(SUM(amount),0) AS amount FROM refunds WHERE reservation_id=?",
            r.id,
          )
        ).amount,
      );
      // Only refund collected funds, accounting for adjustments and cancelled unpaid holds.
      const paid = Number(
        (
          await db.one(
            "SELECT COALESCE(SUM(amount),0) AS amount FROM payments WHERE reservation_id=? AND status='SIMULATED'",
            r.id,
          )
        ).amount,
      );
      const balance = paid - refunded;
      check(balance > 0, "No remaining captured amount", 409);
      await release(db, r.id);
      await settle(db, r.id, -balance);
      if (r.state === "CONFIRMED") await loyalty(db, r, "Return");
    }
    await db.query(
      "UPDATE reservations SET state=? WHERE id=?",
      body.state,
      r.id,
    );
    await audit(db, u, body.state, r.id);
    await notify(db, r.user_id, r.property + " · " + body.state);
    return { ok: true };
  });
}
