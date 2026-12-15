import { expect } from "@playwright/test";
import { chromium } from "playwright";
import express from "express";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import data from "../src/india.json" with { type: "json" };
const { hotels } = data;
import { gallery } from "../src/phone/artwork.js";

const app = express();
app.use(express.static(process.env.ANDROID_ASSETS || "dist-android"));
const server = app.listen(0, "127.0.0.1");
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
const context = await browser.newContext({
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  isMobile: true,
});
const base = "http://127.0.0.1:" + server.address().port + "/mobile.html#";
const errors = [];
async function open(path) {
  const p = await context.newPage();
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (req) => {
    if (
      /^https?:/.test(req.url()) &&
      !req.url().startsWith(new URL(base).origin + "/")
    )
      errors.push(req.url());
  });
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) errors.push([r.status(), r.url()]);
  });
  await p.goto(base + path);
  return p;
}
try {
  const unique = new Set();
  assert.equal(new Set(hotels.map((h) => gallery(h).join("/"))).size, 1000);
  for (const h of hotels) {
    const group = gallery(h);
    assert.equal(group.length, 3);
    assert.equal(new Set(group).size, 3, h.id);
    for (const value of group) {
      assert.match(value, /^(hills|city|coast|heritage)-[0-8]$/);
      unique.add(value);
    }
  }
  assert.equal(unique.size, 36);
  let page = await open("/");
  const byName = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  await page.locator(".m-hotel").first().waitFor();
  for (const [label, path] of [
    ["Saved", "/saved"],
    ["Book", "/book"],
    ["Trips", "/trips"],
    ["Profile", "/me"],
    ["Explore", "/"],
  ]) {
    await link(label).click();
    await page.waitForURL(base + path);
    await page
      .locator(".m-tabs a[aria-current=page]")
      .filter({ hasText: label })
      .waitFor();
    assert.equal(await link(label).getAttribute("aria-current"), "page");
  }
  const images = await page.evaluate(async () => {
    const src = new Set(
      [...document.querySelectorAll(".m-hotel .hotel-art>div")].map((e) =>
        getComputedStyle(e).backgroundImage.slice(5, -2),
      ),
    );
    await Promise.all(
      [...src].map(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (img.naturalWidth < 1200) throw Error("Missing sheet");
      }),
    );
    return [...src];
  });
  assert.ok(images.length >= 2);
  await byName("Show more hotels").click();
  await expect(page.locator(".m-hotel")).toHaveCount(22);
  await byName("Filters").click();
  const states = page.getByLabel("State or union territory");
  await expect(states.locator("option")).toHaveCount(37);
  const options = await states
    .locator("option")
    .evaluateAll((list) =>
      list
        .slice(1)
        .map((e) => [e.value, Number(e.textContent.match(/\((\d+)\)/)[1])]),
    );
  assert.equal(options.length, 36);
  const rendered = new Set();
  for (const [value, n] of options) {
    await states.selectOption(value);
    await page
      .getByRole("heading", {
        name: n + " " + (n === 1 ? "hotel" : "hotels"),
        exact: true,
      })
      .waitFor();
    // Wait for the selected region and each expansion before measuring it.
    for (let shown = 10; shown < n; shown += 12) {
      await byName("Show more hotels").click();
      await expect(page.locator(".m-hotel")).toHaveCount(
        Math.min(shown + 12, n),
      );
    }
    await expect(page.locator(".m-hotel")).toHaveCount(n);
    const visible = await page
      .locator(".m-hotel")
      .evaluateAll((articles) =>
        articles.map((a) => [
          a.querySelector("a").hash.split("/").pop(),
          a.querySelector(".hotel-art").dataset.art,
          a.querySelector(".m-controls a:last-child").href,
        ]),
      );
    assert.equal(visible.length, n);
    for (const [id, art, map] of visible) {
      assert.equal(art, gallery(hotels.find((h) => h.id === id))[0]);
      assert.ok(
        map.startsWith("https://www.google.com/maps/search/?api=1&query="),
      );
      rendered.add(id);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      375,
    );
  }
  assert.equal(rendered.size, 1000);
  console.log(
    "1000 distinct hotel cards across 36 regions. All galleries have three distinct images. All cards have Google Maps links.",
  );
  await byName("Clear").click();
  await byName("Meet halfway").click();
  await page.getByLabel("Second city").selectOption("Kolkata");
  await page
    .getByText(/Kolkata · .* km/)
    .first()
    .waitFor();
  await byName("Clear").click();
  await page.getByLabel("Search hotels").fill("Taj Lake Palace");
  await byName("Save Taj Lake Palace").click();
  await expect(byName("Save Taj Lake Palace")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await link("View Taj Lake Palace").click();
  await byName("Image 3").click();
  await page.getByText("3 / 3").waitFor();
  await link("Write a review").click();
  await byName("Save review").click();
  await page.getByText("Choose a star rating", { exact: false }).waitFor();
  await byName("4 stars").click();
  await page
    .getByLabel("Your experience")
    .fill("Example experience in Udaipur");
  await page.getByLabel("Trip type").selectOption("Friends");
  await page.locator("input[type=file]").setInputFiles("public/stays.png");
  await page.getByAltText("Review attachment").waitFor();
  await byName("Save review").click();
  await link("Edit review").waitFor();
  await page.getByText("Example experience in Udaipur").waitFor();
  await page.close();
  page = await open("/saved");
  await link("View Taj Lake Palace").click();
  await page.getByAltText("Your hotel photo").waitFor();
  await page.getByText("1 / 4").waitFor();
  await link("Edit review").click();
  await byName("5 stars").click();
  await page.getByLabel("Your experience").fill("Experience after editing.");
  await byName("Save review").click();
  await page.getByText("Experience after editing.").waitFor();
  await link("Edit review").click();
  page.once("dialog", (dialog) => dialog.accept());
  await byName("Delete review").click();
  await link("Write a review").waitFor();
  assert.equal(await page.getByAltText("Your hotel photo").count(), 0);
  console.log(
    "Search, midpoint, favourites, review creation, photo attachment, relaunch, editing and deletion passed.",
  );
  await link("Book").click();
  await page
    .getByText("Casa Maré")
    .click()
    .catch(async (e) => {
      console.log(
        errors,
        page.url(),
        (await page.locator("body").innerText()).slice(0, 350),
      );
      throw e;
    });
  await page.getByRole("heading", { name: "Sample reviews" }).waitFor();
  assert.equal(await page.locator("article.m-note").count(), 2);
  await byName("Reserve").first().click();
  await byName("Hold rooms & continue").click();
  await page.getByText("Simulate payment ·").click();
  await page.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  await page.close();
  page = await open("/trips");
  await page.getByText("Casa Maré").waitFor();
  await link("Profile").click();
  await link("About & credits").click();
  await page.getByText("Software licences").click();
  await page.locator("pre").filter({ hasText: "lucide" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Illustrative reviews, checkout, local trip persistence and credits passed with zero external requests.",
  );
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    const reason = String(error.stack || error)
      .slice(0, 1800)
      .replaceAll("%", "%25")
      .replaceAll("\n", "%0A")
      .replaceAll("\r", "%0D");
    console.error("::error file=tests/android.mjs::" + reason);
  }
  throw error;
} finally {
  await browser.close();
  server.close();
}
