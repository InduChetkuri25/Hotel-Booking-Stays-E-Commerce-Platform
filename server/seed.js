import { id } from "./db.js";
const catalog = [
  [
    "Goa",
    "Casa Maré",
    "Villa",
    15.58,
    73.74,
    5400,
    "Unwind under coconut palms in a whitewashed courtyard villa a short stroll from the shore.",
  ],
  [
    "Jaipur",
    "Gulabi Haveli",
    "Hotel",
    26.92,
    75.82,
    3900,
    "Carved arches and a flower-filled courtyard frame this quiet escape in the Pink City.",
  ],
  [
    "Manali",
    "Pine & Peak",
    "Chalet",
    32.24,
    77.18,
    4200,
    "Wake up to Himalayan views through the pines and spend the evening by the fireplace.",
  ],
  [
    "Alleppey",
    "Palmwater Retreat",
    "Resort",
    9.49,
    76.34,
    3600,
    "A thatched hideaway on the Kerala backwaters with a private jetty and a garden café.",
  ],
  [
    "Udaipur",
    "Lakeview Mahal",
    "Hotel",
    24.57,
    73.68,
    6300,
    "Watch the light change over Lake Pichola from a marble terrace in the old city.",
  ],
  [
    "Munnar",
    "The Tea Garden",
    "Resort",
    10.09,
    77.06,
    4800,
    "Settle into a hillside cabin among the tea estates, with valley walks and breakfast on the deck.",
  ],
];
export async function addRoom(
  db,
  property,
  name,
  capacity,
  rate,
  extra,
  units,
) {
  const room = id();
  await db.query(
    "INSERT INTO room_types VALUES (?,?,?,?,?,?)",
    room,
    property,
    name,
    capacity,
    rate,
    extra,
  );
  for (let i = 1; i <= units; i++)
    await db.query(
      "INSERT INTO room_units VALUES (?,?,?)",
      id(),
      room,
      name + " " + i,
    );
  return room;
}
export async function amenities(db, property, list) {
  await db.query(
    "DELETE FROM property_amenities WHERE property_id=?",
    property,
  );
  for (const name of new Set(list)) {
    await db.query(
      "INSERT INTO amenities VALUES (?) ON CONFLICT DO NOTHING",
      name,
    );
    await db.query(
      "INSERT INTO property_amenities VALUES (?,?)",
      property,
      name,
    );
  }
}
export async function seed(db) {
  for (const [
    i,
    [city, name, kind, lat, lng, rate, description],
  ] of catalog.entries()) {
    const key = "demo-" + i;
    await db.query(
      "INSERT INTO properties VALUES (?,NULL,?,?,?,?,?,?,?,?,?,'14:00','11:00','APPROVED',1,?)",
      key,
      name,
      city,
      kind,
      description,
      city + ", India",
      lat,
      lng,
      i % 2,
      i === 4 ? "Strict" : "Flexible",
      i,
    );
    await amenities(db, key, [
      "Wi-Fi",
      "Breakfast",
      ...(["Hotel", "Villa"].includes(kind) ? ["Pool"] : ["Parking"]),
      i % 2 ? "Air conditioning" : "Garden",
    ]);
    await addRoom(db, key, "Deluxe double", 2, rate, 0, 3);
    await addRoom(db, key, "Family suite", 4, rate + 1900, 650, 2);
  }
  await db.query(
    "INSERT INTO promotions VALUES ('NEST10',NULL,10,'2099-12-31',1)",
  );
}
