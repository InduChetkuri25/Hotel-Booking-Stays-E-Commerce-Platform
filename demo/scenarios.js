import { amenities, addRoom } from "../server/seed.js";
import { sampleById, sampleMatches } from "../src/phone/scenarios.js";

// Only the installed app and standalone PWA have this extended simulator.
// Existing devices keep their reservations, room IDs, reviews and wishlists.
export async function setupSamples(db, sqlite) {
  db.sampleById = sampleById;
  db.sampleMatches = sampleMatches;
  if (await db.one("SELECT id FROM properties WHERE id=?", "demo-goa-0"))
    return;
  sqlite.run("BEGIN");
  try {
    for (const s of sampleById.values()) {
      if (s.point) {
        const [lat, lon] = s.point;
        await db.query(
          "INSERT INTO properties VALUES (?,NULL,?,?,?,?,?,?,?,?,?,'14:00','11:00','APPROVED',1,?)",
          s.id,
          s.name,
          s.city,
          ["Resort", "Hotel", "Apartment"][s.tier],
          "A fictional " +
            s.city +
            " stay with a " +
            s.facts.view.toLowerCase() +
            " view. Try a reservation and explore the meal plan below.",
          s.city + ", India",
          lat + s.tier * 0.007,
          lon - s.tier * 0.006,
          Number(s.facts.access === "Available"),
          s.tier === 2 ? "Strict" : "Flexible",
          s.photo,
        );
        await addRoom(db, s.id, "Classic room", 2, s.rate, 0, 3);
        await addRoom(db, s.id, "Family suite", 4, s.rate + 1700, 450, 2);
      }
      await amenities(db, s.id, s.amenities);
    }
    sqlite.run("COMMIT");
  } catch (e) {
    sqlite.run("ROLLBACK");
    throw e;
  }
}
