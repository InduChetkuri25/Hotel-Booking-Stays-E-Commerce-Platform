import { z } from "zod";
import { id, now } from "./db.js";
import { str, integer, check, managed, owner, audit } from "./common.js";
import { reviewSQL } from "./catalog.js";
const threads = `SELECT c.*,p.name AS property,p.owner_id,t.status FROM conversations c LEFT JOIN properties p ON p.id=c.property_id LEFT JOIN support_tickets t ON t.conversation_id=c.id`;
const staff = (u) => ["SUPPORT", "ADMIN"].includes(u.role);
async function thread(db, u, key) {
  const c = check(await db.one(threads + " WHERE c.id=?", key));
  if (c.user_id !== u.id) {
    if (c.property_id) await managed(db, u, c.property_id);
    else check(staff(u));
  }
  return c;
}
export function community(api) {
  api("post", "/reviews/:id", async (db, u, { body, params: { id: key } }) => {
    const rating = integer(1, 5);
    const r = z
      .object({
        cleanliness: rating,
        service: rating,
        value_rating: rating,
        comment: str(1500),
      })
      .parse(body);
    check(
      await db.one(
        "SELECT id FROM reservations WHERE id=? AND user_id=? AND state='CHECKED_OUT'",
        key,
        u.id,
      ),
      "A completed stay is required",
    );
    await db.query(
      `INSERT INTO reviews (reservation_id,cleanliness,service,value_rating,comment) VALUES (?,?,?,?,?)
 ON CONFLICT(reservation_id) DO UPDATE SET cleanliness=excluded.cleanliness,service=excluded.service,value_rating=excluded.value_rating,comment=excluded.comment`,
      key,
      r.cleanliness,
      r.service,
      r.value_rating,
      r.comment,
    );
  });
  api("post", "/reviews/:id/action", async (db, u, { params, body }) => {
    const r = check(
      await db.one(reviewSQL + " WHERE v.reservation_id=?", params.id),
    );
    if (body.action === "report")
      await db.query(
        "UPDATE reviews SET reported=1 WHERE reservation_id=?",
        params.id,
      );
    else if (body.action === "reply") {
      await managed(db, u, r.property_id);
      await db.query(
        "UPDATE reviews SET response=? WHERE reservation_id=?",
        str(1000).parse(body.response),
        params.id,
      );
    } else {
      check(u.role === "ADMIN");
      await db.query(
        "UPDATE reviews SET reported=0,visible=? WHERE reservation_id=?",
        integer(0, 1).parse(body.visible),
        params.id,
      );
    }
    await audit(db, u, "REVIEW", params.id);
  });
  api("get", "/threads", async (db, u) => {
    if (staff(u))
      return db.query(
        threads +
          " WHERE c.property_id IS NULL OR c.user_id=? ORDER BY c.created DESC",
        u.id,
      );
    if (["OWNER", "MANAGER"].includes(u.role))
      return db.query(
        threads + " WHERE p.owner_id=? OR c.user_id=? ORDER BY c.created DESC",
        await owner(db, u),
        u.id,
      );
    return db.query(
      threads + " WHERE c.user_id=? ORDER BY c.created DESC",
      u.id,
    );
  });
  api("post", "/threads", async (db, u, { body }) => {
    const key = id(),
      p = body.property || null;
    if (p)
      check(
        await db.one(
          "SELECT id FROM properties WHERE id=? AND status='APPROVED' AND owner_id IS NOT NULL",
          str().parse(p),
        ),
        "Demo properties have no host. Contact support instead.",
        400,
      );
    await db.query(
      "INSERT INTO conversations VALUES (?,?,?,?,?)",
      key,
      u.id,
      p,
      str().parse(body.subject),
      now(),
    );
    if (!p)
      await db.query("INSERT INTO support_tickets VALUES (?,'OPEN')", key);
    await db.query(
      "INSERT INTO messages VALUES (?,?,?,?,?)",
      id(),
      key,
      u.id,
      str(2000).parse(body.body),
      now(),
    );
    return { id: key };
  });
  api("get", "/threads/:id", async (db, u, { params }) => {
    const c = await thread(db, u, params.id);
    return {
      ...c,
      messages: await db.query(
        "SELECT m.*,u.name FROM messages m JOIN users u ON m.sender=u.id WHERE m.conversation_id=? ORDER BY m.created",
        c.id,
      ),
    };
  });
  api("post", "/threads/:id", async (db, u, { params, body }) => {
    const c = await thread(db, u, params.id);
    if (body.status) {
      check(staff(u) && c.status);
      await db.query(
        "UPDATE support_tickets SET status=? WHERE conversation_id=?",
        z.enum(["OPEN", "CLOSED"]).parse(body.status),
        c.id,
      );
      await audit(db, u, "TICKET_" + body.status, c.id);
    } else {
      check(c.status !== "CLOSED", "Ticket closed", 409);
      await db.query(
        "INSERT INTO messages VALUES (?,?,?,?,?)",
        id(),
        c.id,
        u.id,
        str(2000).parse(body.body),
        now(),
      );
    }
  });
}
