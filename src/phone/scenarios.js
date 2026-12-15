import { clean, matchesPlace } from "../places.js";
// Fictional, local-only stays. Stable IDs let a user reopen bookings after an upgrade.
import { cities } from "../regions.js";
import { facilities } from "../guide.js";
import directory from "../india.json" with { type: "json" };

const regionsByCity = {
  "02": "Tirupati|Vijayawada|Visakhapatnam",
  "03": "Guwahati",
  "05": "Chandigarh",
  "07": "Delhi",
  "09": "Ahmedabad",
  10: "Gurugram",
  11: "Shimla|Manali",
  12: "Srinagar",
  13: "Alappuzha|Kochi|Kovalam|Munnar|Thiruvananthapuram|Varkala",
  16: "Mumbai|Pune|Nagpur",
  18: "Shillong",
  19: "Bengaluru|Hampi|Mysuru",
  21: "Puri|Bhubaneswar",
  22: "Puducherry",
  23: "Amritsar",
  24: "Jaipur|Jaisalmer|Jodhpur|Udaipur",
  25: "Chennai|Madurai|Ooty|Kodaikanal|Coimbatore",
  28: "Kolkata|Darjeeling",
  29: "Gangtok",
  33: "Goa",
  34: "Patna",
  35: "Bhopal",
  36: "Agra|Lucknow|Varanasi",
  39: "Haridwar|Rishikesh|Mussoorie|Dehradun|Nainital",
  40: "Hyderabad",
  41: "Leh",
  "01": "Port Blair",
};
const regionOf = Object.fromEntries(
  Object.entries(regionsByCity).flatMap(([code, names]) =>
    names.split("|").map((city) => [city, code]),
  ),
);
const viewFor = (city) => {
  for (const [view, names] of Object.entries({
    Sea: "Mumbai|Kovalam|Visakhapatnam|Goa|Port Blair|Chennai|Puducherry|Puri|Varkala|Kochi",
    Mountain: "Darjeeling|Gangtok|Leh|Manali|Shimla|Mussoorie|Dehradun",
    Lake: "Bengaluru|Hyderabad|Udaipur|Nainital|Bhopal|Srinagar|Kodaikanal|Chandigarh",
    Valley: "Munnar|Shillong|Ooty",
    River:
      "Alappuzha|Varanasi|Rishikesh|Haridwar|Patna|Kolkata|Vijayawada|Guwahati",
    Landmark: "Amritsar|Jaipur|Jaisalmer|Agra|Mysuru|Jodhpur|Hampi",
  }))
    if (names.split("|").includes(city)) return view;
  return "City";
};
function plan(view, tier) {
  const premium = tier === 0,
    mid = tier === 1;
  return {
    view,
    wifi: tier === 2 ? "Extra cost" : "Free",
    breakfast: tier === 2 ? "Extra cost" : "Included",
    lunch: premium ? "Extra cost" : "Unavailable",
    dinner: premium ? "Included" : mid ? "Extra cost" : "Unavailable",
    ac: "Available",
    pool: premium ? "Available" : "Unavailable",
    parking: mid ? "Unavailable" : "Available",
    access: premium ? "Available" : "Unavailable",
    restaurant: tier === 2 ? "Unavailable" : "Available",
    ev: premium ? "Available" : "Unavailable",
    pets: mid ? "Available" : "Unavailable",
  };
}
export const sampleById = new Map();
const samples = [
  ["Goa", "Casa Maré", "Courtyard"],
  ["Jaipur", "Gulabi Haveli", "Courtyard"],
  ["Manali", "Pine & Peak", "Mountain"],
  ["Alappuzha", "Palmwater Retreat", "River"],
  ["Udaipur", "Lakeview Mahal", "Lake"],
  ["Munnar", "The Tea Garden", "Valley"],
];
for (const [i, [city, name, view]] of samples.entries()) {
  const facts = plan(view, i % 2);
  facts.pool = [0, 1, 4].includes(i) ? "Available" : "Unavailable";
  facts.parking = facts.pool === "Available" ? "Unavailable" : "Available";
  facts.access = i % 2 ? "Available" : "Unavailable";
  if (i === 4) facts.dinner = "Extra cost";
  const id = "demo-" + i;
  sampleById.set(id, {
    id,
    name,
    city,
    region: regionOf[city],
    facts,
    stars: [5, 4],
  });
}
for (const [city, point] of Object.entries(cities)) {
  const region = regionOf[city];
  if (!region) throw Error("Missing region for " + city);
  for (const [tier, brand] of [
    "Amber Terrace",
    "Fern Court",
    "The Indigo Loft",
  ].entries()) {
    const id = "demo-" + clean(city) + "-" + tier;
    const view = [viewFor(city), "Garden", "Courtyard"][tier];
    const photo =
      {
        Sea: 0,
        Landmark: 1,
        Mountain: 2,
        River: 3,
        Lake: 4,
        Valley: 5,
        Garden: 3,
        Courtyard: 1,
      }[view] ?? 6;
    const facts = plan(view, tier);
    sampleById.set(id, {
      id,
      name: brand + " · " + city,
      city,
      region,
      tier,
      point,
      photo,
      facts,
      stars: [
        [5, 5],
        [5, 4],
        [4, 4],
      ][tier],
      notes: [
        "The " +
          view.toLowerCase() +
          " view was the highlight of our stay. " +
          [
            "We could walk straight out to the pool.",
            "Our dog settled in quickly.",
            "I would pack a travel kettle.",
          ][tier],
        [
          "We had dinner here both nights. Lunch cost extra.",
          "Breakfast was included. We paid separately for dinner.",
          "The room was quiet. Budget extra for Wi-Fi and breakfast.",
        ][tier],
      ],
      rate: [5900, 3700, 2150][tier],
    });
  }
}
for (const s of sampleById.values()) {
  s.score = (s.stars[0] + s.stars[1]) / 2;
  s.amenities = Object.keys(s.facts)
    .filter((k) => k !== "view" && s.facts[k] !== "Unavailable")
    .map((k) => facilities[k]);
  s.amenities.push(s.facts.view + " view");
}
export function sampleMatches(s, term) {
  return matchesPlace(term, [s.name, s.city, directory.regions[s.region]]);
}
