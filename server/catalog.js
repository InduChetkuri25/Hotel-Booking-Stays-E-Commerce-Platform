import { z } from "zod";
import { matchesPlace } from "../src/places.js";
import { id, now } from "./db.js";
import {
  publication,
  cutoff,
  freshness,
  integer,
  str,
  days,
  add,
  today,
  check,
} from "./common.js";
import { stay, inventory, price, fits, roomCost } from "./pricing.js";
const filters = stay.omit({ promo: true, points: true }).extend({
  city: z.string().max(100).default(""),
  kind: z.string().default(""),
  amenity: z.string().default(""),
  policy: z.string().default(""),
  localId: z.enum(["", "Accepted"]).default(""),
  couples: z.enum(["", "Accepted"]).default(""),
  view: z
    .enum(["", "Sea", "Lake", "Mountain", "Garden", "City", "River", "Forest"])
    .default(""),
  accessible: z.enum(["", "1"]).default(""),
  min: integer(0, 1000000).default(0),
  max: integer(0, 1000000).default(1000000),
  rating: integer(0, 5).default(0),
  sort: z.enum(["recommended", "low", "high", "rating"]).default("recommended"),
  page: integer(1).default(1),
  likes: z.enum(["1"]).optional(),
});
export const reviewSQL = `SELECT v.*,u.name,p.id AS property_id,p.name AS property,p.owner_id FROM reviews v JOIN reservations r ON v.reservation_id=r.id JOIN users u ON u.id=r.user_id JOIN room_types t ON t.id=r.room_id JOIN properties p ON p.id=t.property_id`;
export async function details(db, p) {
  const reviews = await db.query(
    reviewSQL + " WHERE p.id=? AND v.visible=1",
    p.id,
  );
  const rating = reviews.length
    ? Number(
        (
          reviews.reduce(
            (a, v) => a + v.cleanliness + v.service + v.value_rating,
            0,
          ) /
          3 /
          reviews.length
        ).toFixed(1),
      )
    : 0;
  const images = await db.query(
    "SELECT * FROM property_images WHERE property_id=?",
    p.id,
  );
  const amenities = (
    await db.query(
      "SELECT amenity FROM property_amenities WHERE property_id=?",
      p.id,
    )
  ).map((r) => r.amenity);
  const rooms = await db.query(
    "SELECT * FROM room_types WHERE property_id=? ORDER BY rate",
    p.id,
  );
  const terms = await db.one(
    "SELECT local_id,couples,view_name,reviewed FROM listing_checks WHERE property_id=? AND reviewed>=?",
    p.id,
    cutoff(),
  );
  const sample = db.sampleById?.get(p.id);
  return {
    ...p,
    rooms,
    terms,
    reviews,
    rating,
    amenities,
    images,
    ...(sample ? { sampleScore: sample.score, facts: sample.facts } : {}),
  };
}
export function catalog(api) {
  api(
    "get",
    "/search",
    async (db, u, { query }) => {
      const f = filters.parse(query);
      const s = stay.parse(f);
      const dates = days(s.start, s.end);
      // A single consistent snapshot for all candidates. Hydrate full reviews and
      // photos for only the six properties on the page being returned.
      const available = await db.query(
        `SELECT t.*, a.units FROM room_types t JOIN (
          SELECT u.room_id, COUNT(*) AS units FROM room_units u
          WHERE NOT EXISTS(SELECT 1 FROM inventory_blocks b WHERE b.unit_id=u.id AND b.day>=? AND b.day<?)
          AND NOT EXISTS(SELECT 1 FROM room_nights n LEFT JOIN inventory_holds h ON h.reservation_id=n.reservation_id
            WHERE n.unit_id=u.id AND n.day>=? AND n.day<? AND (h.expires IS NULL OR h.expires>?))
          GROUP BY u.room_id
        ) a ON a.room_id=t.id`,
        s.start,
        s.end,
        s.start,
        s.end,
        now(),
      );
      const rates = new Map();
      for (const row of await db.query(
        "SELECT * FROM rate_calendars WHERE day>=? AND day<?",
        s.start,
        s.end,
      )) {
        if (!rates.has(row.room_id)) rates.set(row.room_id, []);
        rates.get(row.room_id).push(row);
      }
      const quotes = new Map();
      for (const room of available) {
        if (!fits(room, s) || +room.units < s.rooms) continue;
        const cost = roomCost(room, s, dates, rates.get(room.id) || []);
        const nightly = Math.round(
          (cost.base + cost.extra) / dates.length / s.rooms,
        );
        if (nightly >= f.min && nightly <= f.max)
          quotes.set(
            room.property_id,
            Math.min(quotes.get(room.property_id) ?? Infinity, nightly),
          );
      }
      const scores = new Map(
        (
          await db.query(
            `SELECT t.property_id, SUM(v.cleanliness+v.service+v.value_rating) AS total, COUNT(*) AS votes FROM reviews v JOIN reservations r ON v.reservation_id=r.id JOIN room_types t ON r.room_id=t.id WHERE v.visible=1 GROUP BY t.property_id`,
          )
        ).map((r) => [
          r.property_id,
          Number((+r.total / 3 / +r.votes).toFixed(1)),
        ]),
      );
      const liked = new Set(
        f.likes && u
          ? (
              await db.query(
                "SELECT property_id FROM wishlists WHERE user_id=?",
                u.id,
              )
            ).map((r) => r.property_id)
          : [],
      );
      const equipped = new Set(
        f.amenity
          ? (
              await db.query(
                "SELECT property_id FROM property_amenities WHERE amenity=?",
                f.amenity,
              )
            ).map((r) => r.property_id)
          : [],
      );
      const properties = await db.query(
        "SELECT p.* FROM properties p WHERE p.status='APPROVED'" +
          publication(db) +
          " ORDER BY p.photo,p.id",
        ...freshness(db),
      );
      // Keep the six original examples first in the local simulator.
      if (db.sampleById)
        properties.sort(
          (a, b) =>
            Number(!/^demo-\d+$/.test(a.id)) - Number(!/^demo-\d+$/.test(b.id)),
        );
      const checked = new Map();
      if (f.localId || f.couples || f.view)
        for (const row of await db.query(
          "SELECT property_id,local_id,couples,view_name FROM listing_checks WHERE reviewed>=?",
          cutoff(),
        ))
          checked.set(row.property_id, row);
      const items = [];
      for (const property of properties) {
        const q = f.city.trim().toLowerCase();
        if (
          !(db.sampleById?.has(property.id)
            ? db.sampleMatches(db.sampleById.get(property.id), q)
            : matchesPlace(q, [
                property.city,
                property.name,
                property.address,
              ])) ||
          (f.kind && property.kind !== f.kind) ||
          (f.accessible && !property.accessible) ||
          (f.policy && property.policy !== f.policy)
        )
          continue;
        const key = property.id;
        const terms = checked.get(key);
        if (
          (f.localId && terms?.local_id !== f.localId) ||
          (f.couples && terms?.couples !== f.couples) ||
          (f.view && terms?.view_name !== f.view)
        )
          continue;
        const rating = scores.get(key) || db.sampleById?.get(key)?.score || 0;
        if (
          !quotes.has(key) ||
          rating < f.rating ||
          (f.likes && !liked.has(key)) ||
          (f.amenity && !equipped.has(key))
        )
          continue;
        items.push({ property, nightly: quotes.get(key), rating });
      }
      if (f.sort === "rating")
        items.sort(
          (a, b) =>
            (b.rating || b.sampleScore || 0) - (a.rating || a.sampleScore || 0),
        );
      if (["low", "high"].includes(f.sort))
        items.sort(
          (a, b) => (a.nightly - b.nightly) * (f.sort === "low" ? 1 : -1),
        );
      return {
        items: await Promise.all(
          items
            .slice((f.page - 1) * 6, f.page * 6)
            .map(async ({ property, nightly }) => ({
              ...(await details(db, property)),
              nightly,
            })),
        ),
        count: items.length,
      };
    },
    true,
  );
  api(
    "get",
    "/properties/:id",
    async (db, u, { params, query }) => {
      const s = stay.parse({ ...query, promo: "", points: 0 });
      days(s.start, s.end);
      const p = await details(
        db,
        check(
          await db.one(
            "SELECT p.* FROM properties p WHERE p.id=? AND p.status='APPROVED'" +
              publication(db),
            params.id,
            ...freshness(db),
          ),
          "Listing unavailable",
          404,
        ),
      );
      for (const room of p.rooms) {
        room.available = fits(room, s)
          ? (await inventory(db, room.id, s)).length
          : 0;
        room.price = await price(db, room, s);
      }
      return p;
    },
    true,
  );
  api(
    "get",
    "/calendar/:id",
    async (db, u, { params, query }) => {
      const room = check(
        await db.one(
          "SELECT r.* FROM room_types r JOIN properties p ON r.property_id=p.id WHERE r.id=? AND p.status='APPROVED'" +
            publication(db),
          params.id,
          ...freshness(db),
        ),
      );
      const start = query.start || today(),
        end = add(start, 28);
      const s = stay.parse({ start, end });
      return Promise.all(
        (await price(db, room, s)).nights.map(async (n) => ({
          ...n,
          available: (
            await inventory(db, room.id, { start: n.day, end: add(n.day, 1) })
          ).length,
        })),
      );
    },
    true,
  );
  api(
    "get",
    "/offers",
    (db) =>
      db.query(
        "SELECT a.*,p.name FROM promotions a LEFT JOIN properties p ON a.property_id=p.id WHERE active=1 AND until_day>=? AND (property_id IS NULL OR p.status='APPROVED')",
        today(),
      ),
    true,
  );
  api("post", "/likes/:id", async (db, u, { params }) => {
    check(
      await db.one(
        "SELECT id FROM properties WHERE id=? AND status='APPROVED'",
        params.id,
      ),
    );
    if (
      await db.one(
        "SELECT * FROM wishlists WHERE user_id=? AND property_id=?",
        u.id,
        params.id,
      )
    )
      await db.query(
        "DELETE FROM wishlists WHERE user_id=? AND property_id=?",
        u.id,
        params.id,
      );
    else await db.query("INSERT INTO wishlists VALUES (?,?)", u.id, params.id);
  });
  api("get", "/saved", (db, u) =>
    db.query("SELECT * FROM saved_searches WHERE user_id=?", u.id),
  );
  api("post", "/saved", async (db, u, { body }) => {
    if (body.remove)
      await db.query(
        "DELETE FROM saved_searches WHERE id=? AND user_id=?",
        str().parse(body.remove),
        u.id,
      );
    else
      await db.query(
        "INSERT INTO saved_searches VALUES (?,?,?)",
        id(),
        u.id,
        JSON.stringify(filters.parse(body)),
      );
  });
}
