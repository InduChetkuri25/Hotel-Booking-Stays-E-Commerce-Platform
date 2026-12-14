import { test } from "node:test";
import assert from "node:assert/strict";
import { km, licensed, photos } from "../src/commons.js";
import directory from "../src/india.json" with { type: "json" };

test("800 sourced names in all states and territories have no booking inventory", () => {
  const { regions, hotels } = directory;
  assert.equal(Object.keys(regions).length, 36);
  assert.equal(hotels.length, 800);
  assert.equal(new Set(hotels.map((h) => h.region)).size, 36);
  assert.equal(new Set(hotels.map((h) => h.id)).size, 800);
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
