import { test } from "node:test";
import assert from "node:assert/strict";
import { km, licensed, photos } from "../src/commons.js";
import directory from "../src/india.json" with { type: "json" };

test("1000 sourced names in all states and territories have no booking inventory", () => {
  const { regions, hotels } = directory;
  assert.equal(Object.keys(regions).length, 36);
  assert.equal(hotels.length, 1000);
  assert.equal(new Set(hotels.map((h) => h.region)).size, 36);
  assert.equal(new Set(hotels.map((h) => h.id)).size, 1000);
  for (const h of hotels) {
    assert.ok(h.name && h.near && regions[h.region]);
    assert.ok(!h.price && !h.rooms && !h.rating);
    if (h.source) assert.equal(new URL(h.source).protocol, "https:");
    else {
      assert.match(h.id, /^\d+$/);
      assert.match(h.updated, /^\d{4}-\d\d-\d\d$/);
      const [lat, lon] = h.point;
      assert.ok(lat > 6 && lat < 38 && lon > 68 && lon < 98);
    }
  }
  assert.ok(Math.abs(km([0, 0], [0, 1]) - 111.195) < 0.1);
});

test("photo lookup requires matching page, proximity, approved license, source and author", async (t) => {
  const info = {
    thumburl:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/example.jpg",
    descriptionurl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    extmetadata: {
      Artist: { value: "<a>Test Photographer</a>" },
      LicenseShortName: { value: "CC BY-SA 4.0" },
      LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" },
    },
  };
  assert.equal(
    licensed({ ...info, thumburl: "https://example.org/test" }),
    undefined,
  );
  assert.equal(
    licensed({ ...info, extmetadata: { ...info.extmetadata, Artist: null } }),
    undefined,
  );
  assert.equal(
    licensed({
      ...info,
      extmetadata: {
        ...info.extmetadata,
        LicenseShortName: { value: "All rights reserved" },
      },
    }),
    undefined,
  );
  const hotel = directory.hotels.find((h) => h.id === "6494480");
  let coordinates = hotel.point;
  t.mock.method(globalThis, "fetch", async (url) => {
    const article = {
      title: "Lake Palace",
      pageimage: "Example.jpg",
      coordinates: [{ lat: coordinates[0], lon: coordinates[1] }],
    };
    const file = { title: "File:Example.jpg", imageinfo: [info] };
    return Response.json({
      query: {
        pages: [url.startsWith("https://en.wikipedia.org/") ? article : file],
      },
    });
  });
  assert.equal((await photos([hotel]))[hotel.id].credit, "Test Photographer");
  coordinates = [0, 0];
  assert.deepEqual(await photos([hotel]), {});
});

import { findHotels, matchesFacts, choices } from "../src/guide.js";
import { sampleById, sampleMatches } from "../src/phone/scenarios.js";
test("documented details, exact locations, aliases, distances and explicit unknowns", () => {
  const entries = findHotels().filter((h) => h.facts);
  assert.equal(entries.length, 200);
  for (const h of entries) {
    assert.ok(h.source.startsWith("https://en.wikivoyage.org/wiki/"));
    for (const [key, value] of Object.entries(h.facts))
      assert.ok(choices(key).includes(value), h.name);
  }
  assert.equal(findHotels({ q: "Goa" }).length, 41);
  assert.ok(findHotels({ q: "Goa" }).every((h) => h.region === "33"));
  assert.deepEqual(
    findHotels({ q: "Bengaluru" }),
    findHotels({ q: "hotels in Bangalore" }),
  );
  assert.deepEqual(findHotels({ q: "Mumbai" }), findHotels({ q: "Bombay" }));
  assert.ok(findHotels({ q: "Hyderabad Telangana" }).length > 25);
  assert.ok(
    findHotels({ q: "Manali", nearby: true }).some((h) => h.nearKm <= 35),
  );
  assert.equal(
    findHotels({ q: "Goa", needs: "included,free" })[0].name,
    "Mitaroy Suites Goa",
  );
  assert.equal(matchesFacts({}, undefined, { needs: "wifi" }), false);
  assert.equal(
    matchesFacts({ wifi: "Unavailable" }, 5, { needs: "wifi" }),
    false,
  );
  assert.equal(
    matchesFacts({ wifi: "Extra cost" }, 5, { needs: "free" }),
    false,
  );
  assert.equal(
    matchesFacts({ wifi: "Extra cost" }, 5, { needs: "wifi" }),
    true,
  );
});
test("all simulator ratings are derived from two sample reviews and stay separate from directory facts", () => {
  assert.equal(sampleById.size, 168);
  const rows = [...sampleById.values()];
  assert.equal(rows.filter((s) => sampleMatches(s, "Vizag")).length, 3);
  for (const s of rows) {
    assert.equal(s.score, (s.stars[0] + s.stars[1]) / 2);
    assert.ok(!directory.hotels.some((h) => h.id === s.id));
    assert.ok(
      s.facts.view &&
        s.facts.breakfast &&
        s.facts.lunch &&
        s.facts.dinner &&
        s.facts.wifi,
    );
  }
});

test("Indian scripts and phrase intent never silently expand to the entire catalog", () => {
  for (const [input, city] of [
    ["मुंबई", "Mumbai"],
    ["హైదరాబాద్", "Hyderabad"],
    ["హైదరాబాద్ India", "Hyderabad"],
    ["சென்னை", "Chennai"],
    ["Hotels in Goa", "Goa"],
    ["गोवा में होटल", "Goa"],
    ["hotels in New Delhi", "Delhi"],
  ]) {
    assert.deepEqual(findHotels({ q: input }), findHotels({ q: city }), input);
    const fixtures = (q) =>
      [...sampleById.values()].filter((h) => sampleMatches(h, q));
    assert.deepEqual(fixtures(input), fixtures(city));
  }
  for (const q of ["near me", "Hotels near me", "??", "होटल", "张家界", "🧳"]) {
    assert.equal(findHotels({ q }).length, 0, q);
    assert.ok(![...sampleById.values()].some((h) => sampleMatches(h, q)), q);
  }
});
