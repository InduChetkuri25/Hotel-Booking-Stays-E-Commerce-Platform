import { z } from "zod";
import { id } from "./db.js";
import { integer, str, days, add, today, check } from "./common.js";
import { stay, inventory, price, fits } from "./pricing.js";
const filters = stay.omit({ promo: true, points: true }).extend({
  city: z.string().max(100).default(""),
  kind: z.string().default(""),
  amenity: z.string().default(""),
  policy: z.string().default(""),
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
  return { ...p, rooms, reviews, rating, amenities, images };
}
export function catalog(api) {
  api(
    "get",
    "/search",
    async (db, u, { query }) => {
      const f = filters.parse(query);
      const s = stay.parse(f);
      const n = days(s.start, s.end).length;
      const properties = await db.query(
        "SELECT * FROM properties WHERE status='APPROVED' ORDER BY photo,id",
      );
      const items = [];
      for (const property of properties) {
        const q = f.city.trim().toLowerCase();
        if (
          ![property.city, property.name, property.address].some((v) =>
            v.toLowerCase().includes(q),
          ) ||
          (f.kind && property.kind !== f.kind) ||
          (f.accessible && !property.accessible) ||
          (f.policy && property.policy !== f.policy)
        )
          continue;
        const liked =
          u &&
          (await db.one(
            "SELECT * FROM wishlists WHERE user_id=? AND property_id=?",
            u.id,
            property.id,
          ));
        if (f.likes && !liked) continue;
        const p = await details(db, property);
        if (
          p.rating < f.rating ||
          (f.amenity && !p.amenities.includes(f.amenity))
        )
          continue;
        const rates = [];
        for (const room of p.rooms) {
          if (
            !fits(room, s) ||
            (await inventory(db, room.id, s)).length < s.rooms
          )
            continue;
          const cost = await price(db, room, s);
          const nightly = Math.round((cost.base + cost.extra) / n / s.rooms);
          if (nightly >= f.min && nightly <= f.max) rates.push(nightly);
        }
        if (rates.length) items.push({ ...p, nightly: Math.min(...rates) });
      }
      if (f.sort === "rating") items.sort((a, b) => b.rating - a.rating);
      if (["low", "high"].includes(f.sort))
        items.sort(
          (a, b) => (a.nightly - b.nightly) * (f.sort === "low" ? 1 : -1),
        );
      return {
        items: items.slice((f.page - 1) * 6, f.page * 6),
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
            "SELECT * FROM properties WHERE id=? AND status='APPROVED'",
            params.id,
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
          "SELECT r.* FROM room_types r JOIN properties p ON r.property_id=p.id WHERE r.id=? AND p.status='APPROVED'",
          params.id,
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
