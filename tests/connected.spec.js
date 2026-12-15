import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("account trip booked on laptop can be seen and cancelled from an independent phone browser", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(60000);
  const email = randomUUID() + "@example.org",
    password = randomUUID();
  await page.goto("/mobile.html#/login");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill("Journey Guest");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /Explore/ })).toBeVisible();
  await page.getByRole("link", { name: "Book", exact: true }).click();
  await page.getByRole("link", { name: /Casa Maré/ }).click();
  await page
    .getByRole("button", { name: "Reserve", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Hold rooms & continue" }).click();
  await page.getByLabel("Phone").fill("9800000000");
  await page.getByLabel("Billing address").fill("Example");
  await page.getByText("Simulate payment ·").click();
  await expect(
    page.getByRole("heading", { name: "Booking confirmed" }),
  ).toBeVisible();
  const url = page.url();
  await expect(page.getByText("Print or save PDF")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.goto("/mobile.html#/profile");
  await page.getByText("Download account and trip data").click();
  expect((await download).suggestedFilename()).toEqual("StayNest-account.json");
  await page.getByRole("link", { name: "Book", exact: true }).click();
  await page.getByRole("link", { name: /Casa Maré/ }).click();
  await page
    .getByRole("button", { name: "Reserve", exact: true })
    .first()
    .click();
  await expect(page.getByText(/Dates overlap/)).toBeVisible();
  const hold = page.getByRole("button", { name: "Hold rooms & continue" });
  await expect(hold).toBeDisabled();
  await page.getByLabel("I need another stay for these dates").check();
  await expect(hold).toBeEnabled();
  await page.goto(url);
  const phone = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await phone.goto("/mobile.html#/trips");
    await phone.getByLabel("Email", { exact: true }).fill(email);
    await phone.getByLabel("Password", { exact: true }).fill(password);
    await phone.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(phone.getByText("Casa Maré")).toBeVisible();
    await phone.goto(url);
    await expect(
      phone.getByRole("heading", { name: "Booking confirmed" }),
    ).toBeVisible();
    phone.once("dialog", (d) => d.accept());
    await phone.getByRole("button", { name: /Cancel booking/ }).click();
    await expect(phone.getByText(/Refund · SIMULATED/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Refund · SIMULATED/)).toBeVisible();
  } finally {
    await phone.close();
  }
});
