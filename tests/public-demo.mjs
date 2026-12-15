import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import express from "express";
import assert from "node:assert/strict";

const mount = "/nested/StayNest/";
const app = express();
app.use(mount, express.static(process.env.DEMO_PATH || "dist-demo"));
const server = createServer(app);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
try {
  const url =
    "http://127.0.0.1:" + server.address().port + mount + "index.html";
  const page = await browser.newPage();
  const issues = [];
  page.setDefaultTimeout(8000);
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  page.on("pageerror", (e) => {
    console.log(e);
    issues.push(e.message);
  });
  page.on("request", (req) => {
    if (
      !req.url().startsWith(url.slice(0, -10)) ||
      req.url().includes("/api/") ||
      req.method() !== "GET"
    )
      issues.push(req.url());
  });
  page.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) issues.push([r.url(), r.status()]);
  });
  await page.goto(url);
  await page.getByText("Casa Maré").waitFor();
  assert.equal(await page.locator("article.stay").count(), 6);
  await page.getByPlaceholder("Where are you going?").fill("Goa");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Save Casa Maré" }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.getByLabel("Location map").waitFor();
  await page.locator("article.stay a").first().click();
  await page.getByRole("button", { name: "Reserve" }).first().click();
  await page.getByRole("button", { name: "Hold rooms & continue" }).click();
  await page.getByText("Simulate payment ·").click();
  await page.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  console.log(
    "Guest sees six stays, can search, use map, and simulate checkout.",
  );
  await page.locator("header .sign").click();
  await page.getByText("View as Host").click();
  await page.getByRole("heading", { name: "Host dashboard" }).waitFor();
  await page.getByText("Reservations", { exact: true }).click();
  await page.getByText(/Casa Maré.*CONFIRMED/).waitFor();
  await page.locator("header .sign").click();
  await page.getByText("View as Admin").click();
  await page
    .getByRole("heading", { name: "Platform administration" })
    .waitFor();
  await page.getByText("Payments", { exact: true }).click();
  await page.getByText(/Casa Maré.*CONFIRMED/).waitFor();
  console.log("Host and admin can view the same simulated reservation.");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator("header .sign").click();
  await page.getByText("View as Guest").click();
  await page.getByText("Casa Maré").waitFor();
  await page.goto(url + "#/trips");
  await page.reload();
  await page.getByText("Casa Maré", { exact: false }).first().waitFor();
  await page.goto(url + "#/india");
  await page.getByText("1000 listings").waitFor();
  await page.getByRole("button", { name: "Meet halfway" }).click();
  await page
    .getByText(/Mumbai · .+ km/)
    .first()
    .waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await page.locator("header .sign").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Reset demo").click();
  await page.waitForFunction(() => !sessionStorage.getItem("staynest.demo.3"));
  await page.getByText("Casa Maré").first().waitFor();
  await page.goto(url + "#/trips");
  await page.reload();
  await page.getByText(/No trips here yet/).waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  assert.deepEqual(issues, []);
  console.log(
    "No server calls, external requests, HTTP or JS errors. Mobile reload preserves trips until reset.",
  );
} finally {
  await browser.close();
  server.close();
}
