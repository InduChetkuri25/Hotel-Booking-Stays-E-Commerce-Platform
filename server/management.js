import { z } from "zod";
import { storeImage } from "./photo.js";
import { id, now, later } from "./db.js";
import {
  str,
  integer,
  date,
  today,
  days,
  check,
  plans,
  owner,
  managed,
  plan,
  audit,
  notify,
} from "./common.js";
import { addRoom, amenities } from "./seed.js";
import { tripsSQL } from "./reservations.js";
import { reviewSQL, details } from "./catalog.js";
const listing = z.object({
  name: str(),
  city: str(),
  kind: str(40),
  description: str(2500),
  address: str(300),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  accessible: integer(0, 1),
  policy: z.enum(["Flexible", "Strict"]),
  arrival: z.iso.time(),
  departure: z.iso.time(),
  local_id: z.enum(["Unknown", "Accepted", "Not accepted"]).default("Unknown"),
  couples: z.enum(["Unknown", "Accepted", "Not accepted"]).default("Unknown"),
  view_name: z
    .enum([
      "Unknown",
      "Sea",
      "Lake",
      "Mountain",
      "Garden",
      "City",
      "River",
      "Forest",
    ])
    .default("Unknown"),
  reference: z.string().trim().max(120).default(""),
  amenities: z.array(str(50)).max(30),
});
const roomSchema = z.object({
  name: str(),
  capacity: integer(1, 10),
  rate: integer(1),
  extra: integer(),
  units: integer(1, 50),
});
const admin = (u) => check(u.role === "ADMIN");
async function capacity(db, uid, next) {
  if (next !== "Starter") return;
  const rows = await db.query(
    "SELECT id FROM properties WHERE owner_id=? AND status!='ARCHIVED'",
    uid,
  );
  check(
    rows.length <= 1,
    "Archive additional listings before switching to Starter",
    409,
  );
}
export function management(api) {
  api("get", "/manage", async (db, u) => {
    const platform = u.role === "ADMIN";
    const uid = platform ? null : await owner(db, u);
    const args = platform ? [] : [uid];
    const filter = platform ? "" : " WHERE p.owner_id=?";
    const properties = [];
    for (const row of await db.query(
      "SELECT * FROM properties p" + filter + " ORDER BY p.name",
      ...args,
    )) {
      const p = await details(db, row);
      p.evidence = await db.one(
        "SELECT * FROM listing_checks WHERE property_id=?",
        p.id,
      );
      for (const r of p.rooms) {
        r.units = await db.query(
          "SELECT * FROM room_units WHERE room_id=? ORDER BY label",
          r.id,
        );
        r.rates = await db.query(
          "SELECT * FROM rate_calendars WHERE room_id=? AND day>=? ORDER BY day",
          r.id,
          today(),
        );
        r.blocks = await db.query(
          "SELECT b.*,u.label FROM inventory_blocks b JOIN room_units u ON b.unit_id=u.id WHERE u.room_id=? AND b.day>=? ORDER BY b.day",
          r.id,
          today(),
        );
      }
      properties.push(p);
    }
    const result = {
      properties,
      trips: await db.query(
        tripsSQL + filter + " ORDER BY r.created DESC",
        ...args,
      ),
      reviews: await db.query(reviewSQL + filter, ...args),
      promotions: await db.query(
        "SELECT a.*,p.name FROM promotions a LEFT JOIN properties p ON p.id=a.property_id" +
          filter,
        ...args,
      ),
    };
    if (platform)
      return {
        ...result,
        users: await db.query(
          "SELECT id,name,email,role,disabled,verified FROM users ORDER BY created DESC",
        ),
        payments: await db.query(
          "SELECT * FROM payments ORDER BY created DESC",
        ),
        refunds: await db.query("SELECT * FROM refunds ORDER BY created DESC"),
        logs: await db.query(
          "SELECT * FROM audit_logs ORDER BY created DESC LIMIT 200",
        ),
      };
    const current = await plan(db, uid);
    return {
      ...result,
      plan: current,
      plans,
      team: await db.query(
        "SELECT id,name,email FROM users WHERE owner_id=? AND role='MANAGER'",
        uid,
      ),
      history: await db.query(
        "SELECT * FROM subscriptions WHERE user_id=? ORDER BY created DESC",
        uid,
      ),
      payouts:
        current === "Starter"
          ? null
          : await db.query(
              `SELECT r.id,r.total,p.name,r.end_day FROM reservations r JOIN room_types rt ON r.room_id=rt.id JOIN properties p ON p.id=rt.property_id WHERE p.owner_id=? AND r.state='CHECKED_OUT'`,
              uid,
            ),
    };
  });
  api("post", "/manage/plan", async (db, u, { body }) => {
    check(u.role === "OWNER");
    const next = z.enum(Object.keys(plans)).parse(body.plan);
    await capacity(db, u.id, next);
    await db.query(
      "INSERT INTO subscriptions VALUES (?,?,?,?,?,?)",
      id(),
      u.id,
      next,
      plans[next],
      now(),
      later(30 * 86400000),
    );
    await audit(db, u, "PLAN_" + next, u.id);
  });
  api("post", "/manage/team", async (db, u, { body }) => {
    check(u.role === "OWNER");
    const member = check(
      await db.one(
        "SELECT * FROM users WHERE email=? AND verified=1 AND disabled=0",
        z.email().toLowerCase().parse(body.email),
      ),
      "Verified account required",
      400,
    );
    if (body.remove) {
      check(member.owner_id === u.id);
      await db.query(
        "UPDATE users SET role='CUSTOMER',owner_id=NULL WHERE id=?",
        member.id,
      );
    } else {
      check(
        (await plan(db, u.id)) === "Business" && member.role === "CUSTOMER",
        "Business plan and verified customer required",
      );
      await db.query(
        "INSERT INTO team_invites VALUES (?,?) ON CONFLICT DO NOTHING",
        u.id,
        member.id,
      );
      await notify(
        db,
        member.id,
        u.name + " invited you to manage properties. Respond in your profile.",
      );
    }
    if (body.remove)
      await db.query("DELETE FROM sessions WHERE user_id=?", member.id);
    await audit(db, u, "TEAM", member.id);
  });
  api("post", "/invites", async (db, u, { body }) => {
    const key = str().parse(body.owner);
    check(
      u.role === "CUSTOMER" &&
        (await db.one(
          "SELECT * FROM team_invites WHERE user_id=? AND owner_id=?",
          u.id,
          key,
        )),
    );
    if (body.accept === true) {
      check(
        (await plan(db, key)) === "Business" &&
          (await db.one("SELECT id FROM users WHERE id=? AND disabled=0", key)),
      );
      await db.query(
        "UPDATE users SET owner_id=?,role='MANAGER' WHERE id=?",
        key,
        u.id,
      );
      await audit(db, u, "ACCEPT_TEAM", key);
    }
    await db.query(
      "DELETE FROM team_invites WHERE user_id=? AND owner_id=?",
      u.id,
      key,
    );
  });
  api("post", "/manage/properties", async (db, u, { body }) => {
    const uid = await owner(db, u);
    const p = listing.parse(body),
      key = body.id ? str().parse(body.id) : id();
    const args = [
      p.name,
      p.city,
      p.kind,
      p.description,
      p.address,
      p.lat,
      p.lng,
      p.accessible,
      p.policy,
      p.arrival,
      p.departure,
    ];
    const status = body.archive ? "ARCHIVED" : "PENDING";
    if (body.id) {
      await managed(db, u, key);
      if (body.archive)
        check(
          !(await db.one(
            tripsSQL +
              " WHERE p.id=? AND r.state IN ('CHECKED_IN','CONFIRMED','HELD','PAYMENT_PENDING')",
            key,
          )),
          "Resolve current bookings first",
          409,
        );
      await db.query(
        "UPDATE properties SET name=?,city=?,kind=?,description=?,address=?,lat=?,lng=?,accessible=?,policy=?,arrival=?,departure=?,status=? WHERE id=?",
        ...args,
        status,
        key,
      );
    } else
      await db.query(
        "INSERT INTO properties VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,NULL)",
        key,
        uid,
        ...args,
        status,
      );
    if (!body.archive) await capacity(db, uid, await plan(db, uid));
    await amenities(db, key, p.amenities);
    await db.query("DELETE FROM listing_checks WHERE property_id=?", key);
    if (!body.archive)
      await db.query(
        "INSERT INTO listing_checks(property_id,local_id,couples,view_name,reference,submitted) VALUES (?,?,?,?,?,?)",
        key,
        p.local_id,
        p.couples,
        p.view_name,
        p.reference,
        now(),
      );
    await audit(db, u, status, key);
    return { id: key };
  });
  api(
    "post",
    "/manage/images/:id",
    async (db, u, { params, file, body }) => {
      await managed(db, u, params.id);
      if (body?.remove)
        await db.query(
          "DELETE FROM property_images WHERE id=? AND property_id=?",
          str().parse(body.remove),
          params.id,
        );
      else {
        check(file?.buffer, "Image required", 400);
        check(
          (
            await db.query(
              "SELECT id FROM property_images WHERE property_id=?",
              params.id,
            )
          ).length < 12,
          "Maximum 12 images",
          400,
        );
        const key = id();
        await storeImage(file.buffer, key, db, params.id);
      }
      await db.query(
        "UPDATE properties SET status='PENDING' WHERE id=? AND status!='ARCHIVED'",
        params.id,
      );
      await db.query(
        "UPDATE listing_checks SET reviewed=NULL, reviewer=NULL WHERE property_id=?",
        params.id,
      );
      await audit(db, u, "IMAGES", params.id);
    },
    false,
    true,
  );
  api("post", "/manage/rooms/:id", async (db, u, { params, body }) => {
    await managed(db, u, params.id);
    const r = roomSchema.parse(body);
    if (body.room) {
      const units = await db.query(
        "SELECT id FROM room_units WHERE room_id=?",
        str().parse(body.room),
      );
      check(
        units.length === r.units,
        "Physical room count is fixed for existing categories",
        400,
      );
      await db.query(
        "UPDATE room_types SET name=?,capacity=?,rate=?,extra=? WHERE id=? AND property_id=?",
        r.name,
        r.capacity,
        r.rate,
        r.extra,
        body.room,
        params.id,
      );
    } else
      await addRoom(
        db,
        params.id,
        r.name,
        r.capacity,
        r.rate,
        r.extra,
        r.units,
      );
    await audit(db, u, "ROOMS", params.id);
  });
  api("post", "/manage/calendar/:id", async (db, u, { params, body }) => {
    const room = check(
      await db.one("SELECT * FROM room_types WHERE id=?", params.id),
    );
    const p = await managed(db, u, room.property_id);
    const period = days(body.start, body.end, 366);
    if (body.unit) {
      const units = await db.query(
        "SELECT id FROM room_units WHERE room_id=?",
        room.id,
      );
      if (body.unit === "all")
        check(
          (await plan(db, p.owner_id)) === "Business",
          "Bulk blocks require Business",
        );
      else check(units.some((v) => v.id === body.unit));
      for (const { id: key } of units.filter(
        (v) => body.unit === "all" || v.id === body.unit,
      )) {
        for (const day of period) {
          if (body.clear)
            await db.query(
              "DELETE FROM inventory_blocks WHERE unit_id=? AND day=?",
              key,
              day,
            );
          else {
            check(
              !(await db.one(
                "SELECT unit_id FROM room_nights WHERE unit_id=? AND day=?",
                key,
                day,
              )),
              "Overlaps an existing reservation or hold",
              409,
            );
            await db.query(
              "INSERT INTO inventory_blocks VALUES (?,?) ON CONFLICT DO NOTHING",
              key,
              day,
            );
          }
        }
      }
    } else
      for (const day of period) {
        if (body.clear)
          await db.query(
            "DELETE FROM rate_calendars WHERE room_id=? AND day=?",
            room.id,
            day,
          );
        else
          await db.query(
            "INSERT INTO rate_calendars VALUES (?,?,?) ON CONFLICT(room_id,day) DO UPDATE SET rate=excluded.rate",
            room.id,
            day,
            integer(1).parse(body.rate),
          );
      }
    await audit(db, u, "CALENDAR", room.id);
  });
  api("post", "/manage/promos", async (db, u, { body }) => {
    const code = z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,24}$/)
      .parse(body.code);
    const existing = await db.one(
      "SELECT * FROM promotions WHERE code=?",
      code,
    );
    if (existing) {
      if (u.role !== "ADMIN") await managed(db, u, existing.property_id);
      check(body.toggle, "Code already exists", 409);
      await db.query(
        "UPDATE promotions SET active=1-active WHERE code=?",
        code,
      );
    } else {
      if (u.role !== "ADMIN") await managed(db, u, str().parse(body.property));
      await db.query(
        "INSERT INTO promotions VALUES (?,?,?,?,1)",
        code,
        body.property || null,
        integer(1, 70).parse(body.percent),
        date.parse(body.until),
      );
    }
    await audit(db, u, "PROMO", code);
  });
  api("post", "/admin/properties/:id", async (db, u, { params, body }) => {
    admin(u);
    const status = z.enum(["APPROVED", "SUSPENDED"]).parse(body.status);
    const p = check(
      await db.one("SELECT * FROM properties WHERE id=?", params.id),
    );
    check(p.status !== "ARCHIVED");
    if (status === "APPROVED")
      check(
        await db.one("SELECT id FROM room_types WHERE property_id=?", p.id),
        "Add rooms before approval",
        409,
      );
    if (status === "APPROVED" && !p.demo) {
      const evidence = await db.one(
        "SELECT reference FROM listing_checks WHERE property_id=?",
        p.id,
      );
      if (db.production || body.reviewed === true) {
        check(
          evidence?.reference && body.reviewed === true,
          "Review the operator evidence and confirm the photo rights, inventory and policies first",
          409,
        );
        check(
          await db.one(
            "SELECT id FROM property_images WHERE property_id=?",
            p.id,
          ),
          "Upload a licensed photo before approval",
          409,
        );
        check(p.owner_id !== u.id, "A second reviewer is required");
        await db.query(
          "UPDATE listing_checks SET reviewed=?, reviewer=? WHERE property_id=?",
          now(),
          u.id,
          p.id,
        );
        await audit(db, u, "LISTING_EVIDENCE_REVIEWED", p.id);
      }
    }
    await db.query("UPDATE properties SET status=? WHERE id=?", status, p.id);
    if (p.owner_id) await notify(db, p.owner_id, p.name + " · " + status);
    await audit(db, u, status, p.id);
  });
  api("post", "/admin/users/:id", async (db, u, { params }) => {
    admin(u);
    const target = check(
      await db.one(
        "SELECT * FROM users WHERE id=? AND role!='ADMIN' AND email LIKE '%@%'",
        params.id,
      ),
    );
    await db.query(
      "UPDATE users SET disabled=1-disabled WHERE id=?",
      target.id,
    );
    await db.query("DELETE FROM sessions WHERE user_id=?", target.id);
    if (target.role === "OWNER" && !target.disabled)
      await db.query(
        "UPDATE properties SET status='SUSPENDED' WHERE owner_id=? AND status='APPROVED'",
        target.id,
      );
    await audit(db, u, "TOGGLE_ACCOUNT", target.id);
  });
}
