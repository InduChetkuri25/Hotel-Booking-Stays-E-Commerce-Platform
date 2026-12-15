import { placeWords } from "./places.js";
export { placeWords } from "./places.js";
import directory from "./india.json" with { type: "json" };
import { clean, cities } from "./regions.js";
import { km } from "./commons.js";

export const facilities = {
  view: "View",
  wifi: "Wi-Fi",
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  parking: "Parking",
  pool: "Pool",
  ac: "Air conditioning",
  restaurant: "Restaurant",
  access: "Step-free access",
  pets: "Pets allowed",
  ev: "EV charging",
};
export const views = [
  "Sea",
  "Lake",
  "River",
  "Mountain",
  "Valley",
  "Garden",
  "City",
  "Landmark",
  "Courtyard",
];
export const mealKeys = ["breakfast", "lunch", "dinner"];
export const choices = (key) =>
  key === "view"
    ? [...views, "None"]
    : [
        ...(key === "wifi"
          ? ["Free"]
          : mealKeys.includes(key)
            ? ["Included"]
            : []),
        "Available",
        "Extra cost",
        "Unavailable",
      ];
export const factsFor = (hotel, reviews) => ({
  ...hotel.facts,
  ...reviews[hotel.id]?.facts,
});
export function matchesFacts(facts, score, filters) {
  if (filters.min && !(score >= Number(filters.min))) return false;
  if (
    filters.view &&
    (filters.view === "any"
      ? !views.includes(facts.view)
      : facts.view !== filters.view)
  )
    return false;
  return (filters.needs || "")
    .split(",")
    .filter(Boolean)
    .every((key) => {
      if (key === "free") return facts.wifi === "Free";
      if (key === "included") return facts.breakfast === "Included";
      return ["Available", "Free", "Included", "Extra cost"].includes(
        facts[key],
      );
    });
}
const names = directory.hotels.map((h) =>
  [h.name, h.near, directory.regions[h.region]].map(clean),
);
const centers = new Map(
  Object.entries(cities).map(([name, point]) => [clean(name), point]),
);
const regionCodes = new Map(
  Object.entries(directory.regions).map(([code, name]) => [clean(name), code]),
);
const highlighted = new Map(
  [
    "wv-33-mitaroysuitesgoa",
    "wv-39-gangaambience",
    "wv-19-eagleeyeresort",
    "6505860",
    "6494480",
    "6480605",
  ].map((id, i) => [id, i]),
);
export function findHotels(
  { q = "", region = "", style, nearby, sort, ...filters } = {},
  reviews = {},
  theme,
) {
  const words = placeWords(q),
    key = words?.join(""),
    center = nearby && centers.get(key);
  if (!words) return [];
  const exactRegion = regionCodes.get(key),
    exactCity = centers.get(key);
  const results = [];
  for (const [i, h] of directory.hotels.entries()) {
    if ((region && h.region !== region) || (style && theme?.(h)[0] !== style))
      continue;
    let distance;
    const direct = exactRegion
      ? h.region === exactRegion
      : exactCity
        ? names[i][1] === key ||
          (names[i][0].includes(key) && h.point && km(exactCity, h.point) < 35)
        : words.every((word) => names[i].some((n) => n.includes(word)));
    if (!direct) {
      if (!center || !h.point || (distance = km(center, h.point)) > 35)
        continue;
    }
    const facts = factsFor(h, reviews),
      score = reviews[h.id]?.stars;
    if (!matchesFacts(facts, score, filters)) continue;
    results.push({
      hotel:
        distance === undefined ? h : { ...h, nearKm: Math.round(distance) },
      distance: distance || 0,
      score: score || 0,
      info: Object.keys(facts).length,
    });
  }
  if (
    sort === "rating" ||
    words.length ||
    region ||
    filters.needs ||
    filters.view ||
    filters.min ||
    sort === "details"
  ) {
    results.sort(
      (a, b) =>
        (sort === "rating" && b.score - a.score) ||
        a.distance - b.distance ||
        b.info - a.info ||
        b.score - a.score,
    );
  } else if (!style)
    results.sort(
      (a, b) =>
        (highlighted.get(a.hotel.id) ?? 99) -
        (highlighted.get(b.hotel.id) ?? 99),
    );
  return results.map((r) => r.hotel);
}
export const hasCenter = (term) => centers.has(placeWords(term)?.join(""));

const destinations = [
  ...new Set([
    ...Object.keys(cities),
    ...Object.values(directory.regions),
    ...directory.hotels.map((h) => h.near),
  ]),
];
export function suggestPlaces(term) {
  const needle = placeWords(term)?.join("");
  if (!needle || needle.length < 2 || needle.length > 50) return [];
  function distance(s) {
    if (s.startsWith(needle)) return 0;
    if (Math.abs(s.length - needle.length) > 2 || needle.length < 4) return 99;
    let prev = Array.from({ length: s.length + 1 }, (_, i) => i);
    for (const c of needle) {
      const row = [prev[0] + 1];
      for (let j = 0; j < s.length; j++)
        row.push(
          Math.min(row[j] + 1, prev[j + 1] + 1, prev[j] + Number(c !== s[j])),
        );
      prev = row;
    }
    return prev[s.length];
  }
  return destinations
    .map((x) => [x, distance(clean(x))])
    .filter(([x, v]) => v <= 2 && clean(x) !== needle)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 4)
    .map(([x]) => x);
}
