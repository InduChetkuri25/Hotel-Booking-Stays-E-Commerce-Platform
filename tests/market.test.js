import { TOTP } from "otpauth";
import { io } from "socket.io-client";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";
import { today, add } from "../server/common.js";

mkdirSync("data", { recursive: true });
const dir = mkdtempSync("data/test-");
const pgURL = process.env.TEST_DATABASE_URL || "";
const schema = "test_" + randomUUID().replaceAll("-", "");
const env = {
  ...process.env,
  DATA_DIR: dir,
  NODE_ENV: "test",
  PORT: "0",
  MFA_KEY: randomUUID(),
  GOOGLE_CLIENT_ID: "",
  DATABASE_URL: pgURL,
  SMTP_URL: "",
  SEED_DEMO: "true",
  PGOPTIONS: "-c search_path=" + schema,
};
const postgres = pgURL ? new pg.Client({ connectionString: pgURL }) : null;
let server, url;
async function start() {
  server = spawn(process.execPath, ["server/index.js"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const out = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("server failed");
    }),
  ]);
  url =
    "http://127.0.0.1:" +
    Number(out[0].toString().trim().split(" ").pop()) +
    "/api";
}
async function stop() {
  if (server?.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, "exit");
  }
}
before(async () => {
  if (postgres) {
    await postgres.connect();
    await postgres.query("CREATE SCHEMA " + schema);
    await postgres.query("SET search_path TO " + schema);
  }
  await start();
});
after(async () => {
  await stop();
  if (postgres) {
    await postgres.query("DROP SCHEMA " + schema + " CASCADE");
    await postgres.end();
  }
  rmSync(dir, { recursive: true, force: true });
});
function client() {
  let cookie = "";
  const request = async (path, body, status = 200) => {
    const res = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: {
        cookie,
        ...(!(body instanceof FormData) && {
          "Content-Type": "application/json",
        }),
        "X-StayNest": "1",
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    const value = await res.json();
    if (status)
      assert.equal(
        res.status,
        status,
        path + " " + (value?.error || res.status),
      );
    else return { status: res.status, value };
    return value;
  };
  request.socket = () =>
    io(new URL(url).origin, {
      extraHeaders: { Cookie: cookie },
      transports: ["websocket"],
      reconnection: false,
    });
  return request;
}
const password = randomUUID(),
  host = client(),
  customer = client(),
  admin = client(),
  second = client();
async function register(call, name, role = "CUSTOMER") {
  const input = { email: name + "@example.org", password, name, role };
  await call("/auth/register", input);
  const me = await call("/me");
  assert.equal(me.role, role);
  const code = readFileSync(dir + "/mail/" + me.id + "-verify.txt", "utf8")
    .split(" ")
    .pop();
  await call("/auth/code", { code });
  assert.equal((await call("/me")).verified, 1);
  return input;
}
const property = {
  name: "Test Inn",
  city: "Pune",
  kind: "Hotel",
  address: "Test Road",
  lat: 18.5,
  lng: 73.8,
  accessible: 1,
  amenities: ["Pool"],
  arrival: "14:00",
  departure: "11:00",
  policy: "Flexible",
  description: "Integration fixture",
};
const day = add(today(), 7),
  dates = { start: day, end: add(day, 2) };
const pay = {
  name: "Tester",
  phone: "1234567890",
  billing: "Test road",
  method: "success",
};
let key, room, booking, hostId;
test("signup, verification, sign-in, role protections and CSRF", async () => {
  const a = await register(admin, "staff");
  execFileSync(process.execPath, ["server/admin.js", a.email, "ADMIN"], {
    env,
  });
  await admin("/auth/login", a);
  assert.equal((await admin("/me")).role, "ADMIN");
  await register(host, "owner", "OWNER");
  hostId = (await host("/me")).id;
  const user = await register(customer, "customer");
  await register(second, "other");
  await customer("/auth/logout", {});
  assert.equal(await customer("/me"), null);
  await customer("/auth/login", user);
  await customer("/manage", undefined, 403);
  await customer("/auth/register", { ...user, role: "ADMIN" }, 400);
  assert.equal(
    (await fetch(url + "/auth/logout", { method: "POST" })).status,
    403,
  );
});
test("owner creates property, room, Starter limit and admin approval", async () => {
  key = (await host("/manage/properties", property)).id;
  await host("/manage/properties", property, 409);
  await host("/manage/rooms/" + key, {
    name: "Suite",
    capacity: 4,
    rate: 1000,
    extra: 150,
    units: 1,
  });
  const p = (await host("/manage")).properties[0];
  room = p.rooms[0].id;
  await customer("/admin/properties/" + key, { status: "APPROVED" }, 403);
  await customer(
    "/properties/" + key + "?" + new URLSearchParams(dates),
    undefined,
    404,
  );
  await admin("/admin/properties/" + key, { status: "APPROVED" });
});
test("search filters, physical blocks, seasonal pricing, fees and discount", async () => {
  const find = async (params) =>
    (
      await customer(
        "/search?" + new URLSearchParams({ ...dates, city: "Pune", ...params }),
      )
    ).count;
  assert.equal(await find({ amenity: "Pool", accessible: 1 }), 1);
  assert.equal(await find({ rooms: 2 }), 0);
  assert.equal(await find({ min: 3000 }), 0);
  const unit = (await host("/manage")).properties[0].rooms[0].units[0].id;
  const path = "/manage/calendar/" + room;
  await host(path, { ...dates, unit });
  assert.equal(await find({}), 0);
  await host(path, { ...dates, unit, clear: true });
  await host(path, { ...dates, rate: 2000 });
  const price = await customer("/quote", {
    ...dates,
    adults: 3,
    room,
    promo: "nest10",
    total: 1,
  });
  assert.deepEqual(
    [
      price.base,
      price.extra,
      price.discount,
      price.tax,
      price.fee,
      price.total,
    ],
    [4000, 300, 430, 464, 116, 4450],
  );
  await customer("/quote", { ...dates, room, points: 1 }, 409);
  const sat = add(today(), ((6 - new Date(today()).getUTCDay() + 7) % 7) + 14);
  assert.equal(
    (await customer("/quote", { room, start: sat, end: add(sat, 1) })).base,
    1200,
  );
});
test("two simultaneous requests for the last room, authorization and retry-safe payment", async () => {
  const attempts = await Promise.all(
    [customer, second].map((c) => c("/holds", { room, ...dates, total: 1 }, 0)),
  );
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
  const winner = attempts[0].status === 200 ? customer : second;
  const loser = winner === customer ? second : customer;
  booking = attempts.find((a) => a.status === 200).value.id;
  const path = "/trips/" + booking;
  await loser(path, undefined, 404);
  assert.equal(
    (await customer("/search?city=Pune&" + new URLSearchParams(dates))).count,
    0,
  );
  assert.equal(
    (await winner(path + "/pay", { ...pay, method: "failure" })).state,
    "PAYMENT_PENDING",
  );
  const confirmed = await winner(path + "/pay", pay);
  assert.equal(confirmed.state, "CONFIRMED");
  assert.equal(confirmed.total, 4600);
  assert.equal((await winner(path + "/pay", pay)).invoices.length, 1);
  await winner(
    "/reviews/" + booking,
    { cleanliness: 5, service: 4, value_rating: 4, comment: "Stay" },
    403,
  );
  const newDates = { start: day, end: add(day, 1) };
  await winner(
    path + "/change",
    { ...newDates, apply: true, expected: 1 },
    409,
  );
  const changed = await winner(path + "/change", {
    ...newDates,
    apply: true,
    expected: 2300,
  });
  assert.equal(changed.refunds[0].amount, 2300);
  const cancelled = await winner(path + "/cancel", {});
  assert.equal(cancelled.state, "REFUNDED");
  assert.equal(
    cancelled.refunds.reduce((a, r) => a + r.amount, 0),
    4600,
  );
  await winner(path + "/cancel", {}, 409);
  await admin("/manage/trips/" + booking, { state: "REFUNDED" }, 409);
});
test("expired hold releases room and cannot be paid", async () => {
  const r = await customer("/holds", { ...dates, room });
  const sql = "UPDATE inventory_holds SET expires='2000-01-01'";
  if (postgres) await postgres.query(sql);
  else {
    const db = new DatabaseSync(dir + "/stay.db");
    db.exec(sql);
    db.close();
  }
  await customer("/trips/" + r.id + "/pay", pay, 409);
  const replacement = await customer("/holds", { ...dates, room });
  assert.equal((await customer("/trips/" + r.id)).state, "EXPIRED");
  await customer("/trips/" + replacement.id + "/cancel", {});
});
test("verified review, owner response, moderation, loyalty ledger and redemption", async () => {
  const r = await customer("/holds", {
    room,
    start: today(),
    end: add(today(), 1),
  });
  await customer("/trips/" + r.id + "/pay", pay);
  for (const state of ["CHECKED_IN", "CHECKED_OUT"])
    await host("/manage/trips/" + r.id, { state });
  await host("/manage/trips/" + r.id, { state: "CHECKED_OUT" }, 409);
  const review = "/reviews/" + r.id;
  await customer(review, {
    cleanliness: 5,
    service: 4,
    value_rating: 3,
    comment: "Clean room",
  });
  await host(review + "/action", { action: "reply", response: "Thanks" });
  const get = () =>
    customer("/properties/" + key + "?" + new URLSearchParams(dates));
  assert.equal((await get()).rating, 4);
  await second(review + "/action", { action: "report" });
  await admin(review + "/action", { visible: 0 });
  assert.equal((await get()).rating, 0);
  const points = Math.floor(r.total / 50);
  assert.equal((await customer("/me")).wallet.balance, points);
  const next = await customer("/holds", { ...dates, room, points });
  await customer("/trips/" + next.id + "/pay", pay);
  assert.equal((await customer("/me")).wallet.balance, 0);
  await customer("/trips/" + next.id + "/cancel", {});
  assert.equal((await customer("/me")).wallet.balance, points);
});
test("team acceptance, entitlements, ticket access and host messaging", async () => {
  const email = "other@example.org";
  await host("/manage/team", { email }, 403);
  await host("/manage/plan", { plan: "Business" });
  await host("/manage/team", { email });
  await second("/manage", undefined, 403);
  await second("/invites", { owner: hostId, accept: true });
  assert.equal((await second("/manage")).properties.length, 1);
  await host("/manage/plan", { plan: "Professional" });
  await second("/manage", undefined, 403);
  await host("/manage/team", { email, remove: true });
  const t = await customer("/threads", { subject: "Help", body: "Test" });
  await host("/threads/" + t.id, undefined, 403);
  await admin("/threads/" + t.id, { status: "CLOSED" });
  await customer("/threads/" + t.id, { body: "More" }, 409);
  const c = await customer("/threads", {
    property: key,
    subject: "Stay",
    body: "Hi",
  });
  await host("/threads/" + c.id, { body: "Hello" });
  assert.equal((await customer("/threads/" + c.id)).messages.length, 2);
});
test("sessions, reservations and inventory survive restart without reseeding", async () => {
  await stop();
  await start();
  assert.equal((await customer("/me")).email, "customer@example.org");
  assert.equal((await host("/manage")).properties.length, 1);
  assert.equal(
    (await admin("/manage")).trips.find((t) => t.id === booking).state,
    "REFUNDED",
  );
  assert.equal(
    (await customer("/search?" + new URLSearchParams(dates))).count,
    7,
  );
});
test("password reset invalidates sessions and is single-use", async () => {
  const email = "other@example.org";
  await second("/auth/login", { email, password });
  const me = await second("/me");
  await second("/auth/send", { email });
  const code = readFileSync(dir + "/mail/" + me.id + "-reset.txt", "utf8")
    .split(" ")
    .pop();
  const replacement = randomUUID();
  await second("/auth/code", { code, password: replacement });
  assert.equal(await second("/me"), null);
  await second("/auth/code", { code, password }, 400);
  await second("/auth/login", { email, password: replacement });
  await second("/account", { action: "delete", password: replacement });
  assert.equal(await second("/me"), null);
  await second("/auth/login", { email, password: replacement }, 401);
});
test(
  "authenticated inbox updates only after message commit",
  { timeout: 5000 },
  async () => {
    const socket = host.socket();
    try {
      await once(socket, "connect");
      const event = once(socket, "inbox");
      const c = await customer("/threads", {
        property: key,
        subject: "Question",
        body: "Is parking available?",
      });
      await event;
      const thread = await host("/threads/" + c.id);
      assert.equal(thread.messages[0].body, "Is parking available?");
    } finally {
      socket.close();
    }
  },
);
test("photo validation, reapproval, saved search, wishlist and paging", async () => {
  const path = "/manage/images/" + key;
  const image = (bytes) => {
    const body = new FormData();
    body.set("image", new Blob([bytes], { type: "image/png" }), "image.png");
    return body;
  };
  await customer(path, image("invalid"), 403);
  await host(path, image("invalid"), 400);
  await host(path, image(readFileSync("public/stays.png")));
  const listing = (await host("/manage")).properties[0];
  assert.equal(listing.status, "PENDING");
  assert.equal(listing.images.length, 1);
  await stop();
  await start();
  const res = await fetch(new URL(listing.images[0].url, url));
  assert.equal(res.headers.get("content-type"), "image/webp");
  await res.arrayBuffer();
  await admin("/admin/properties/" + key, { status: "APPROVED" });
  await customer("/saved", { ...dates, city: "Pune" });
  const saved = await customer("/saved");
  assert.equal(JSON.parse(saved[0].filters).city, "Pune");
  await customer("/saved", { remove: saved[0].id });
  assert.equal((await customer("/saved")).length, 0);
  await customer("/likes/" + key, {});
  const search = "/search?" + new URLSearchParams(dates);
  assert.equal((await customer(search + "&likes=1")).items[0].id, key);
  assert.equal((await customer(search + "&page=2")).items.length, 1);
});
test("authenticator enrollment survives restart and blocks replay, including backup codes", async () => {
  const a = client(),
    b = client();
  const input = await register(a, "factor");
  const { secret, qr } = await a("/auth/security", {
    action: "start",
    password,
  });
  assert.match(qr, /^data:image\/png/);
  const t = new TOTP({ secret });
  const otp = t.generate();
  const { codes } = await a("/auth/security", {
    action: "enable",
    password,
    otp,
  });
  assert.equal(codes.length, 8);
  await stop();
  await start();
  const login = await b("/auth/login", input);
  assert.equal(login.mfaRequired, true);
  assert.equal(await b("/me"), null);
  await b("/auth/factor", { challenge: login.challenge, otp }, 401);
  await b("/auth/factor", { challenge: login.challenge, otp: codes[0] });
  assert.equal((await b("/me")).email, input.email);
  await b("/auth/factor", { challenge: login.challenge, otp: codes[1] }, 401);
  await b(
    "/auth/security",
    { action: "disable", password, otp: codes[0] },
    401,
  );
  await b("/auth/security", { action: "disable", password, otp: codes[1] });
  assert.equal(await a("/me"), null);
  assert.equal((await a("/auth/login", input)).ok, true);
  await a("/auth/google/start", {}, 403);
});
test("account exports are scoped to the traveller and other sessions can be revoked", async () => {
  const current = client(),
    other = client();
  await other("/account/export", undefined, 401);
  const login = await register(current, "personal");
  await other("/auth/login", login);
  const copy = await current("/account/export");
  assert.deepEqual(copy.profile, {
    email: login.email,
    name: "personal",
    role: "CUSTOMER",
  });
  assert.deepEqual(copy.trips, []);
  assert.deepEqual(copy.reviews, []);
  assert.deepEqual(copy.wishlist, []);
  assert.ok(!JSON.stringify(copy).includes(password));
  await current("/account/sessions/others", {});
  assert.equal(await other("/me"), null);
  assert.equal((await current("/me")).email, login.email);
  const userData = await customer("/account/export");
  assert.ok(userData.trips.length >= 1);
  assert.ok(userData.reviews.length >= 1);
});
test("reviewed terms gate production search and quotes, and staff need MFA", async () => {
  const approve = "/admin/properties/" + key;
  const path = "/properties/" + key + "?" + new URLSearchParams(dates);
  await admin(approve, { status: "APPROVED", reviewed: true }, 409);
  await host("/manage/properties", {
    ...property,
    id: key,
    local_id: "Accepted",
    couples: "Unknown",
    view_name: "Mountain",
    reference: "review-001",
  });
  await customer(path, undefined, 404);
  await admin(approve, { status: "APPROVED", reviewed: true });
  const listing = await customer(path);
  assert.equal(listing.terms.local_id, "Accepted");
  assert.equal(listing.terms.reference, undefined);
  assert.ok(!JSON.stringify(listing).includes("review-001"));
  const search = "/search?" + new URLSearchParams(dates);
  assert.equal(
    (await customer(search + "&city=पुणे&localId=Accepted&view=Mountain")).count,
    1,
  );
  assert.equal((await customer(search + "&couples=Accepted")).count, 0);
  await stop();
  env.NODE_ENV = "production";
  await start();
  try {
    assert.ok((await host("/me")).needsMfa);
    await host("/manage", undefined, 403);
    assert.equal((await customer(search)).count, 1);
    await customer("/quote", { ...dates, room });
    const sql = "UPDATE listing_checks SET reviewed='2000-01-01'";
    if (postgres) await postgres.query(sql);
    else {
      const db = new DatabaseSync(dir + "/stay.db");
      db.exec(sql);
      db.close();
    }
    assert.equal((await customer(search)).count, 0);
    await customer(path, undefined, 404);
    await customer("/quote", { ...dates, room }, 404);
  } finally {
    await stop();
    env.NODE_ENV = "test";
  }
});
