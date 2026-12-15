import directory from "../india.json" with { type: "json" };
const featured = {
  "wv-19-eagleeyeresort": ["hills", 0],
  "wv-33-mitaroysuitesgoa": ["coast", 0],
  "wv-33-ozranheightsbeachresort": ["coast", 8],
  6505860: ["heritage", 0],
  6494480: ["heritage", 1],
  6480605: ["heritage", 2],
  6462018: ["city", 1],
  6501690: ["heritage", 3],
  6504442: ["city", 2],
  6505389: ["city", 4],
  6505576: ["city", 0],
  6462579: ["heritage", 4],
  6464288: ["heritage", 5],
  6467860: ["hills", 0],
  6473763: ["heritage", 6],
  6468612: ["city", 6],
  6494663: ["coast", 8],
  6496931: ["city", 8],
  6501404: ["city", 3],
  6480894: ["city", 5],
};
const localOrder = new Map();
const counts = new Map();
for (const item of directory.hotels) {
  if (!item.facts) continue;
  const n = counts.get(item.near) || 0;
  localOrder.set(item.id, n);
  counts.set(item.near, n + 1);
}
export function artwork(h) {
  if (featured[h.id]) return featured[h.id];
  const key = String(h.id)
    .split("")
    .reduce((s, c) => (31 * s + c.charCodeAt(0)) >>> 0, 7);
  const [theme, choices] =
    h.region === "41"
      ? ["hills", [7, 4]]
      : /houseboat/i.test(h.name) && h.region === "12"
        ? ["hills", [2]]
        : /jungle|tiger|wildlife|corbett|kanha/i.test(h.name)
          ? ["hills", [6, 8, 5]]
          : /^(11|12|29|39)$/.test(h.region)
            ? ["hills", [0, 1, 3, 4, 5]]
            : /^(03|17|18|20|26|30|31)$/.test(h.region) ||
                /darjeeling|ooty|munnar|coorg/i.test(h.near)
              ? ["hills", [1, 4, 5, 8]]
              : /^(01|14)$/.test(h.region)
                ? ["coast", [4, 6, 8, 2]]
                : /^(33|22|52)$/.test(h.region) ||
                    /beach|seaside|ocean|bayview/i.test(h.name)
                  ? ["coast", [0, 2, 3, 5, 6, 8]]
                  : h.region === "13"
                    ? ["coast", [0, 1, 3, 7, 8]]
                    : h.region === "24" ||
                        /palace|haveli|mahal|heritage|fort\b/i.test(h.name)
                      ? ["heritage", [2, 3, 4, 5, 6, 8]]
                      : ["city", [0, 1, 2, 3, 4, 5, 6, 7, 8]];
  // Spread new directory covers out within a destination. Keep existing artwork stable.
  if (h.facts) {
    const index = localOrder.get(h.id) || 0;
    return [theme, choices[(index + Number(h.region)) % choices.length]];
  }
  return [theme, choices[key % choices.length]];
}

// Each directory entry has its own sequence, drawn from shared illustration sheets.
// Keep the secondary scenes in the same theme, with neutral interiors available across themes.
const supportingScenes = {
  heritage: [
    "heritage-8",
    "heritage-5",
    "heritage-3",
    "city-3",
    "city-4",
    "city-6",
    "heritage-4",
    "heritage-7",
    "city-1",
  ],
  city: [
    "city-3",
    "city-4",
    "city-5",
    "city-8",
    "heritage-8",
    "city-7",
    "city-1",
    "city-6",
    "heritage-5",
    "heritage-3",
  ],
  coast: [
    "coast-6",
    "coast-8",
    "coast-3",
    "coast-2",
    "coast-1",
    "city-3",
    "coast-7",
    "city-4",
    "hills-8",
  ],
  hills: [
    "hills-4",
    "hills-3",
    "hills-8",
    "city-3",
    "hills-5",
    "city-4",
    "hills-1",
    "coast-7",
    "heritage-5",
  ],
};
const assigned = new Map();
const used = new Set();
const recent = new Map();
for (const hotel of directory.hotels) {
  const [theme, main] = artwork(hotel);
  const first = theme + "-" + main;
  const pool = supportingScenes[theme].filter((t) => t !== first);
  const pairs = pool.length * (pool.length - 1);
  const count = recent.get(first) || 0;
  for (let offset = 0; offset < pairs; offset++) {
    const n =
      (count * (pool.length + 1) +
        (hotel.id === "6494480" ? 48 : main * 11) +
        offset) %
      pairs;
    const left = Math.floor(n / (pool.length - 1)),
      right = n % (pool.length - 1);
    const a = pool[left],
      b = pool[right >= left ? right + 1 : right];
    const sequence = [first, a, b];
    const signature = sequence.join("/");
    if (!used.has(signature)) {
      used.add(signature);
      assigned.set(hotel.id, sequence);
      recent.set(first, count + 1);
      break;
    }
  }
}
export const gallery = (h) => assigned.get(h.id);
