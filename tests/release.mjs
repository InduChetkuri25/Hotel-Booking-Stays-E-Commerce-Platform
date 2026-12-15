import express from "express";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import axe from "axe-core";
import { once } from "node:events";
const app = express();
app.use(
  "/mobile",
  express.static(process.env.ANDROID_ASSETS || "dist-android"),
);
app.use("/release", express.static("dist-demo"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
const base = "http://127.0.0.1:" + server.address().port;
const root = base + "/release/";
const laptop = root + "app/";
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const go = async (p, url) => {
  await p.goto(url);
  await p.waitForSelector("main");
};
const issues = [];
const watch = (p) => {
  p.on("pageerror", (e) => console.error(e.message));
  p.on("pageerror", (e) => issues.push(e.message));
  p.setDefaultTimeout(30000);
};
async function accessibility(p) {
  await p.evaluate(axe.source);
  const failures = await p.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: {
          type: "rule",
          values: [
            "color-contrast",
            "label-content-name-mismatch",
            "scrollable-region-focusable",
          ],
        },
      })
    ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  );
  assert.deepEqual(failures, []);
}
try {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 860 },
  });
  const p = await ctx.newPage(),
    q = await ctx.newPage();
  watch(p);
  watch(q);
  await go(q, laptop + "#/profile");
  await q.getByLabel("Display name").waitFor();
  await go(p, laptop + "#/book");
  await p.getByText("Casa Maré").click();
  await btn(p, "Reserve").first().click();
  await btn(p, "Hold rooms & continue").click();
  await p.getByText("Simulate payment ·").click();
  await p.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  await go(p, laptop + "#/trips");
  await p.getByText("Casa Maré").waitFor();
  await q.getByLabel("Display name").fill("Guest Two");
  await btn(q, "Save profile").click();
  await q.getByText("Saved", { exact: true }).last().waitFor();
  await p.reload();
  await p.getByText("Casa Maré").waitFor();
  await go(q, laptop + "#/me");
  await q.getByText("Guest Two").waitFor();
  await go(p, laptop + "#/");
  await go(q, laptop + "#/");
  await Promise.all([
    btn(p, "Save Mitaroy Suites Goa").click(),
    btn(q, "Save Taj Lake Palace").click(),
  ]);
  await p.waitForFunction(
    () => JSON.parse(localStorage.savedHotels || "[]").length === 2,
  );
  await p.reload();
  for (const name of ["Mitaroy Suites Goa", "Taj Lake Palace"])
    await p
      .locator('[aria-label="Save ' + name + '"][aria-pressed="true"]')
      .waitFor();
  q.once("dialog", (d) => d.accept());
  await go(q, laptop + "#/me");
  await btn(q, "Clear my app data").click();
  await p.waitForFunction(
    () => !localStorage.savedHotels && !!localStorage["staynest.reset"],
  );
  await go(p, laptop + "#/trips");
  await p.getByText("No trips here yet.", { exact: false }).waitFor();
  console.log("B01 passed • trip, profile, two concurrent saves and reset");
  await go(p, root + "#/india");
  await p.getByText("1000 listings").waitFor();
  await btn(p, "Meet halfway").click();
  for (const text of [
    "Views, meals & amenities",
    "Open travel app with these filters",
  ])
    assert.equal(await p.getByText(text, { exact: false }).count(), 1);
  await p.getByLabel("Second city").selectOption("Mumbai");
  await p.getByText("0 listings", { exact: true }).waitFor();
  console.log("B05 and B06 passed on the marketplace");
  for (const [url, width] of [
    [laptop, 1366],
    [laptop, 375],
    [base + "/mobile/mobile.html", 375],
  ]) {
    const m = await browser.newPage({
      viewport: { width, height: 860 },
      hasTouch: width === 375,
      isMobile: width === 375,
    });
    watch(m);
    await go(m, url);
    await m.waitForSelector(".m-hotel");
    await accessibility(m);
    if (url === laptop) {
      if (width === 375)
        await m.getByRole("link", { name: "Profile", exact: true }).click();
      await btn(m, "Install app").click();
      await m.getByRole("alert").waitFor();
      if (width === 375)
        await m.getByRole("link", { name: "Explore", exact: true }).click();
    }
    await m.getByRole("link", { name: "Plan trip" }).click();
    await m.getByText("₹7,000 total").waitFor();
    await m.getByLabel("Travel & extras").fill("4000");
    await m.getByText("₹1,000 over budget").waitFor();
    await m.getByLabel("Confirm availability and total price").check();
    await btn(m, "Save plan").click();
    await m.getByText("Plan saved on this device").waitFor();
    await m.reload();
    await m.getByText("₹11,000 total").waitFor();
    assert.ok(
      await m.getByLabel("Confirm availability and total price").isChecked(),
    );
    assert.equal(
      await m.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await m.getByRole("link", { name: "Explore", exact: true }).click();
    const search = m.getByLabel("Search hotels");
    for (const [v, n] of [
      ["मुंबई", 32],
      ["హైదరాబాద్", 35],
      ["சென்னை", 22],
      ["Hotels in Goa", 41],
      ["near me", 0],
    ]) {
      await search.fill(v);
      await btn(m, "Directory · " + n).waitFor();
    }
    await m.getByLabel("Choose a nearby city").selectOption("Hyderabad");
    await btn(m, "Directory · 42").waitFor();
    await btn(m, "Clear").click();
    await btn(m, "Directory · 1000").waitFor();
    await btn(m, "Meet halfway").click();
    await m.getByLabel("Second city").selectOption("Mumbai");
    await m.getByText("Choose two different cities.").waitFor();
    await btn(m, "Directory · 0").waitFor();
    await m.getByLabel("Second city").selectOption("Delhi");
    await m.getByLabel("Third city").selectOption("Pune");
    await btn(m, "Directory · 784").waitFor();
    await btn(m, "Clear").click();
    await btn(m, "Directory · 1000").waitFor();
    await search.fill("Goa");
    await m.getByRole("link", { name: "View Mitaroy Suites Goa" }).click();
    const gallery = m.getByRole("region", { name: "Hotel gallery" });
    await gallery.focus();
    await gallery.press("End");
    await m.getByText("3 / 3").waitFor();
    await accessibility(m);
    await btn(m, "Enlarge gallery").click();
    await btn(m, "Zoom in").click();
    await btn(m, "Previous").click();
    await btn(m, "Close").click();
    assert.equal(
      await m.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    console.log("B02–04 and B06–10 passed", url, width);
    await m.close();
  }
  assert.deepEqual(issues, []);
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    const reason = String(error.stack || error)
      .slice(0, 1800)
      .replaceAll("%", "%25")
      .replaceAll("\n", "%0A")
      .replaceAll("\r", "%0D");
    console.error("::error file=tests/release.mjs::" + reason);
  }
  throw error;
} finally {
  await browser.close();
  server.close();
}
