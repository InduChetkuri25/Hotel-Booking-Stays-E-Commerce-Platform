import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
async function register(page, owner = false) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill(owner ? "Mira Host" : "Sam Guest");
  if (owner) await page.getByLabel("Account type").selectOption("OWNER");
  await page.getByLabel("Email").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", {
      name: owner ? "Host dashboard" : "Find your next escape.",
    }),
  ).toBeVisible();
}
test("guest discovers a listing, saves, pays after decline, downloads invoice and cancels", async ({
  page,
}) => {
  await register(page);
  await page.getByPlaceholder("Where are you going?").fill("Goa");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Save Casa Maré" }).click();
  await expect(
    page.getByRole("button", { name: "Save Casa Maré" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: /Casa Maré/ }).click();
  await expect(page.getByText("Demonstration property")).toBeVisible();
  await page.getByRole("button", { name: "Reserve" }).first().click();
  await page.getByLabel("Promo code").fill("NEST10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Promotion", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hold rooms & continue" }).click();
  await page.getByLabel("Phone").fill("9812345678");
  await page.getByLabel("Billing address").fill("Example address");
  await page.getByLabel("Payment simulator").selectOption("failure");
  await page.getByText("Simulate payment ·").click();
  await expect(page.getByText(/Simulated payment failed/)).toBeVisible();
  await page.getByLabel("Payment simulator").selectOption("success");
  await page.getByText("Simulate payment ·").click();
  await expect(
    page.getByRole("heading", { name: "Booking confirmed" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByText("Invoice ₹").click();
  expect((await download).suggestedFilename()).toMatch(/^Invoice-/);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /Cancel booking/ }).click();
  await expect(page.getByText(/Refund · SIMULATED/)).toBeVisible();
});
test("owner registers a property and adds a room type", async ({ page }) => {
  await register(page, true);
  await page.getByRole("button", { name: "Properties", exact: true }).click();
  await page.getByText("+ Register property").click();
  const form = page.locator("details form").first();
  for (const [k, value] of Object.entries({
    name: "Sunrise",
    city: "Chennai",
    address: "Sample road",
    lat: "13",
    lng: "80",
    description: "Guest house",
  }))
    await form.locator("[name=" + k + "]").fill(value);
  await page.getByText("Send for approval").click();
  await expect(page.getByText("Sunrise · PENDING")).toBeVisible();
  await page.getByText("Rooms & rates").click();
  await page.getByText(/New room category/).click();
  for (const [k, value] of Object.entries({
    name: "Sea view",
    capacity: "2",
    rate: "2000",
    extra: "0",
    units: "2",
  }))
    await page.locator("form [name=" + k + "]").fill(value);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Sunrise · Sea view · 2 units")).toBeVisible();
});
test("mobile navigation, translated discovery and date controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto("/");
  await page.getByLabel("Language and currency").click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("2");
  await expect(page.getByText("ప్రసిద్ధ గమ్యస్థానాలు")).toBeVisible();
  await page.getByRole("combobox", { name: "Language" }).selectOption("0");
  await page.getByLabel("Language and currency").click();
  await page.getByText("Guests & rooms").click();
  await page.getByLabel("More adults").click();
  await page.getByText("Done").click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Available stays" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.getByLabel("Location map")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByLabel("Menu").click();
  await page.getByRole("link", { name: "My trips" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
});
test("administrator verifies email, signs in after promotion and moderates a listing", async ({
  page,
}, info) => {
  const email = randomUUID() + "@example.org",
    password = randomUUID();
  const response = await page.request.post("/api/auth/register", {
    data: { email, password, name: "Site Operator" },
    headers: { "X-StayNest": "1" },
  });
  expect(response.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me")).json();
  const dataDir = info.config.webServer.env.DATA_DIR;
  const { readFileSync } = await import("node:fs");
  const { execFileSync } = await import("node:child_process");
  const code = readFileSync(dataDir + "/mail/" + me.id + "-verify.txt", "utf8")
    .split(" ")
    .pop();
  await page.goto("/profile");
  await page.getByLabel("Email verification code").fill(code);
  await page.getByText("Verify email", { exact: true }).click();
  await expect(page.getByText(/CUSTOMER · Verified/)).toBeVisible();
  execFileSync(process.execPath, ["server/admin.js", email, "ADMIN"], {
    env: { ...process.env, DATABASE_URL: "", DATA_DIR: dataDir },
  });
  await page.goto("/manage");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Platform administration" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Properties", exact: true }).click();
  const item = page.locator("section").filter({ hasText: "Casa Maré" });
  await item.getByText("Suspend").click();
  await expect(item.getByText("Casa Maré · SUSPENDED")).toBeVisible();
  await item.getByText("Approve", { exact: true }).click();
  await expect(item.getByText("Casa Maré · APPROVED")).toBeVisible();
});
test("India directory supports all regions, two-city planning and shareable filters", async ({
  page,
}) => {
  await page.goto("/india");
  await expect(
    page.getByRole("heading", { name: "1000 listings" }),
  ).toBeVisible();
  const state = page.getByLabel("State or union territory");
  await expect(state.locator("option")).toHaveCount(37);
  await state.selectOption("20");
  await expect(page.getByText("Hotel Vivor")).toBeVisible();
  await state.selectOption("");
  await page.getByRole("button", { name: "Meet halfway" }).click();
  await page.getByLabel("Second city").selectOption("Kolkata");
  await page.reload();
  await expect(page.getByText(/Kolkata · .+ km/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Reserve" })).toHaveCount(0);
  await page.getByRole("button", { name: "Meet halfway" }).click();
  await page.getByLabel("Hotel or place").fill("Taj Lake Palace");
  await expect(page.locator(".atlas-grid article")).toHaveCount(1);
});
test("verified user can register a device passkey and use it after logout", async ({
  page,
}, info) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const password = randomUUID();
  const headers = { "X-StayNest": "1" };
  const signup = await page.request.post("/api/auth/register", {
    headers,
    data: {
      email: randomUUID() + "@example.org",
      name: "Test Traveller",
      password,
    },
  });
  expect(signup.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me")).json();
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(
    info.config.webServer.env.DATA_DIR + "/mail/" + me.id + "-verify.txt",
    "utf8",
  )
    .split(" ")
    .pop();
  await page.request.post("/api/auth/code", { headers, data: { code } });
  await page.goto("/profile");
  await page.getByText(/Authenticator off/).click();
  await page.getByLabel("Current password").fill(password);
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByText(/1 passkey/)).toBeVisible();
  await page.request.post("/api/auth/logout", { headers, data: {} });
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page.locator("header .sign")).toHaveText(/Test/);
});
