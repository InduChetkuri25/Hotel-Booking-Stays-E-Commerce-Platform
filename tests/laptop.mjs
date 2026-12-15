import { expect } from "@playwright/test";
import express from "express";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

const app = express();
app.use("/nested/StayNest", express.static("dist-demo"));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base =
  "http://127.0.0.1:" + server.address().port + "/nested/StayNest/app/";
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
});
const errors = [];
const p = await ctx.newPage();
try {
  p.setDefaultTimeout(30000);
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const search = p.getByLabel("Search hotels");
  await p.goto(base);
  await button("Install app").waitFor();
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  const expected = await p.evaluate(async () => {
    const { scope } = await navigator.serviceWorker.ready;
    const manifest = await (await fetch("manifest.webmanifest")).json();
    const links = Array.from(
      document.querySelectorAll(".m-grid article"),
    ).slice(0, 3);
    return [
      scope,
      manifest.display,
      manifest.icons.length,
      new Set(links.map((e) => e.offsetTop)).size,
    ];
  });
  assert.deepEqual(expected, [base, "standalone", 2, 1]);
  await ctx.setOffline(true);
  await p.reload();
  await search.fill("Goa");
  await button("Directory · 41").waitFor();
  await button("Meals & amenities").click();
  await button("Breakfast included").click();
  await button("Free Wi-Fi").click();
  await button("Directory · 1").waitFor();
  await button("Save Mitaroy Suites Goa").click();
  await expect(button("Save Mitaroy Suites Goa")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.getByRole("link", { name: "View Mitaroy Suites Goa" }).click();
  await p.getByText("Wikivoyage reported", { exact: false }).waitFor();
  await p.getByRole("link", { name: "Write a review" }).click();
  await button("4 stars").click();
  await p.getByText("Add views, meals & amenities").click();
  await p.getByLabel("Dinner", { exact: true }).selectOption("Unavailable");
  await p.getByLabel("View", { exact: true }).selectOption("Sea");
  await p
    .getByLabel("Your experience")
    .fill("Personal test of dinner availability");
  await button("Save review").click();
  await p.getByText("Your rating · 4/5").waitFor();
  await p.reload();
  await p.getByText("My note").first().waitFor();
  await p.getByRole("link", { name: "Explore", exact: true }).click();
  await button("Meals & amenities").click();
  await p.getByLabel("Minimum rating").selectOption("4");
  await p
    .getByRole("combobox", { name: "Scenic view", exact: true })
    .selectOption("Sea");
  await button("Directory · 1").waitFor();
  await button("Dinner").click();
  await button("Directory · 0").waitFor();
  await button("Clear").click();
  await button("Directory · 1000").waitFor();
  await expect(search).toHaveValue("");
  await search.fill("Manali");
  await button("Directory · 6").waitFor();
  await search.blur();
  const nearby = button("Include nearby · 35 km");
  await expect(nearby).toHaveAttribute("aria-pressed", "false");
  await nearby.click();
  await expect(nearby).toHaveAttribute("aria-pressed", "true");
  await button("Directory · 9").waitFor();
  await p
    .getByText(/km from centre/)
    .first()
    .waitFor();
  await button("Save Flamingo Resort").click();
  await expect(button("Save Flamingo Resort")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.getByRole("link", { name: "Saved", exact: true }).click();
  await p.getByText("Compare saved hotels").click();
  await p.getByRole("cell", { name: "4/5" }).waitFor();
  await p.getByRole("cell", { name: "Unavailable" }).first().waitFor();
  await p.getByRole("link", { name: "Explore", exact: true }).click();
  await search.fill("Vizag");
  await button("Demo stays · 3").click();
  await button("Meals & amenities").click();
  await p
    .getByRole("combobox", { name: "Scenic view", exact: true })
    .selectOption("Sea");
  for (const name of ["Breakfast included", "Lunch", "Dinner", "Wi-Fi"])
    await button(name).click();
  await button("Demo stays · 1").waitFor();
  await p.getByText("Amber Terrace · Visakhapatnam").click();
  await p.getByText(/5\/5 · Two fictional/).waitFor();
  await button("Reserve").first().click();
  await button("Hold rooms & continue").click();
  await p.getByText("Simulate payment ·").click();
  await p.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  await p.reload();
  await p.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  await p.getByRole("link", { name: "Trips", exact: true }).click();
  await p
    .getByText("Amber Terrace · Visakhapatnam", { exact: false })
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Laptop installation metadata, offline launch, search, meals, views, ratings, comparison and demo booking persistence passed.",
  );
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    const reason = String(
      p.url() +
        " " +
        (
          await p
            .locator("main")
            .innerText({ timeout: 1000 })
            .catch(() => "")
        ).slice(0, 450) +
        " " +
        (error.stack || error),
    )
      .slice(0, 1800)
      .replaceAll("%", "%25")
      .replaceAll("\n", "%0A")
      .replaceAll("\r", "%0D");
    console.error("::error file=tests/laptop.mjs::" + reason);
  }
  throw error;
} finally {
  await browser.close();
  server.close();
}
