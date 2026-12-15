import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import { z } from "zod";
import { data, id, now, later } from "./db.js";
import { check, str, audit } from "./common.js";
import { security, signIn, options, requireFactor } from "./security.js";
import { wallet } from "./pricing.js";

const email = z.email().max(254).toLowerCase();
const password = z.string().min(10).max(128);
const token = () => randomBytes(32).toString("hex");
const digest = (v) => createHash("sha256").update(v).digest("hex");
const derive = (value, salt) =>
  promisify(scrypt)(value, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
async function hash(value) {
  const salt = token();
  return (
    salt + ":" + (await derive(password.parse(value), salt)).toString("hex")
  );
}
async function matches(user, value) {
  const [salt, stored] = user?.password.split(":") || [token()];
  const actual = await derive(password.parse(value), salt);
  return stored && timingSafeEqual(actual, Buffer.from(stored, "hex"));
}
export const sessionId = (req) =>
  digest(
    req.headers.cookie?.match(/(?:^|; *)staynest=([a-f0-9]{64})(?:;|$)/)?.[1] ||
      "",
  );
export const current = (db, req) =>
  db.one(
    `SELECT u.id,u.email,u.name,u.role,u.owner_id,u.verified FROM sessions s JOIN users u ON s.user_id=u.id
 WHERE s.id=? AND s.expires>? AND u.disabled=0`,
    sessionId(req),
    now(),
  );
async function login(db, user, res) {
  const key = token();
  await db.query(
    "INSERT INTO sessions VALUES (?,?,?)",
    digest(key),
    user.id,
    later(604800000),
  );
  res.cookie("staynest", key, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === "production" ||
      process.env.SECURE_COOKIE === "true",
    sameSite: "lax",
    path: "/",
    maxAge: 604800000,
  });
  return { ok: true };
}
async function send(db, user, purpose) {
  const key = token();
  await db.query(
    "DELETE FROM tokens WHERE user_id=? AND purpose=?",
    user.id,
    purpose,
  );
  await db.query(
    "INSERT INTO tokens VALUES (?,?,?,?)",
    digest(key),
    user.id,
    purpose,
    later(1800000),
  );
  const subject = "StayNest · " + purpose;
  const text =
    "Enter this " + purpose + " code in StayNest within 30 minutes: " + key;
  if (process.env.SMTP_URL) {
    await nodemailer
      .createTransport(process.env.SMTP_URL, {
        requireTLS: process.env.NODE_ENV === "production",
        connectionTimeout: 8000,
        socketTimeout: 10000,
      })
      .sendMail({ from: process.env.MAIL_FROM, to: user.email, subject, text });
  } else if (process.env.NODE_ENV !== "production") {
    await mkdir(data + "/mail", { recursive: true, mode: 0o700 });
    await writeFile(
      data + "/mail/" + user.id + "-" + purpose + ".txt",
      user.email + "\n" + text,
      { mode: 0o600 },
    );
  } else check(false, "Email delivery is not configured", 503);
}
export function auth(api) {
  security(api, { login, matches, sessionId });
  api("post", "/owner", async (db, u) => {
    check(u.role === "CUSTOMER");
    await db.query("UPDATE users SET role='OWNER' WHERE id=?", u.id);
    await audit(db, u, "OWNER", u.id);
  });
  api(
    "get",
    "/me",
    async (db, u) =>
      u
        ? {
            ...u,
            needsMfa:
              db.production &&
              u.role !== "CUSTOMER" &&
              !(await db.one(
                "SELECT user_id FROM authenticators WHERE user_id=? AND pending_until IS NULL",
                u.id,
              )),
            wallet: await wallet(db, u.id),
            likes: (
              await db.query(
                "SELECT property_id FROM wishlists WHERE user_id=?",
                u.id,
              )
            ).map((l) => l.property_id),
          }
        : null,
    true,
  );
  api(
    "post",
    "/auth/register",
    async (db, u, { body }, res) => {
      const input = z
        .object({
          name: str(),
          email,
          password,
          role: z.enum(["CUSTOMER", "OWNER"]).default("CUSTOMER"),
        })
        .parse(body);
      check(
        !(await db.one("SELECT id FROM users WHERE email=?", input.email)),
        "Email already registered",
        409,
      );
      const user = { ...input, id: id() };
      await db.query(
        "INSERT INTO users (id,email,name,password,role,created) VALUES (?,?,?,?,?,?)",
        user.id,
        user.email,
        user.name,
        await hash(input.password),
        user.role,
        now(),
      );
      await db.query(
        "INSERT INTO loyalty_accounts(user_id) VALUES (?)",
        user.id,
      );
      await send(db, user, "verify");
      await audit(db, user, "REGISTER", user.id);
      return signIn(db, user, res, login);
    },
    true,
  );
  api(
    "post",
    "/auth/login",
    async (db, u, { body }, res) => {
      const user = await db.one(
        "SELECT * FROM users WHERE email=? AND disabled=0",
        email.parse(body.email),
      );
      check(
        await matches(user, body.password),
        "Incorrect email or password",
        401,
      );
      return signIn(db, user, res, login);
    },
    true,
  );
  api(
    "post",
    "/auth/logout",
    async (db, u, req, res) => {
      await db.query("DELETE FROM sessions WHERE id=?", sessionId(req));
      res.clearCookie("staynest");
    },
    true,
  );
  api(
    "post",
    "/auth/send",
    async (db, u, { body }) => {
      if (body.purpose === "verify") {
        check(u);
        await send(db, u, "verify");
      } else {
        const user = await db.one(
          "SELECT id,email FROM users WHERE email=? AND disabled=0",
          email.parse(body.email),
        );
        if (user) await send(db, user, "reset");
      }
    },
    true,
  );
  api(
    "post",
    "/auth/code",
    async (db, u, { body }) => {
      const record = check(
        await db.one(
          "SELECT * FROM tokens WHERE id=? AND expires>?",
          digest(str().parse(body.code)),
          now(),
        ),
        "Invalid or expired code",
        400,
      );
      if (record.purpose === "reset") {
        await db.query(
          "UPDATE users SET password=? WHERE id=?",
          await hash(body.password),
          record.user_id,
        );
        for (const table of ["sessions", "auth_challenges", "passkeys"])
          await db.query(
            "DELETE FROM " + table + " WHERE user_id=?",
            record.user_id,
          );
        await db.query(
          "DELETE FROM authenticators WHERE user_id=? AND pending_until IS NOT NULL",
          record.user_id,
        );
      } else {
        check(u?.id === record.user_id);
        await db.query("UPDATE users SET verified=1 WHERE id=?", u.id);
      }
      await db.query(
        "DELETE FROM tokens WHERE user_id=? AND purpose=?",
        record.user_id,
        record.purpose,
      );
    },
    true,
  );
  api("post", "/account/sessions/others", async (db, u, req) => {
    await db.query(
      "DELETE FROM sessions WHERE user_id=? AND id<>?",
      u.id,
      sessionId(req),
    );
  });
  api("get", "/account/export", async (db, u, req, res) => {
    res.set("Cache-Control", "private, no-store");
    // Whitelist portable guest fields. Never include credentials, payment data,
    // host contacts, other travellers or internal moderation notes.
    return {
      exportedAt: now(),
      profile: { name: u.name, email: u.email, role: u.role },
      trips: await db.query(
        "SELECT r.id,p.name,p.city,t.name AS room,r.start_day,r.end_day,r.quantity,r.adults,r.children,r.state,r.total,r.policy FROM reservations r JOIN room_types t ON t.id=r.room_id JOIN properties p ON p.id=t.property_id WHERE r.user_id=? ORDER BY r.created",
        u.id,
      ),
      wishlist: await db.query(
        "SELECT p.name,p.city FROM wishlists w JOIN properties p ON p.id=w.property_id WHERE w.user_id=?",
        u.id,
      ),
      reviews: await db.query(
        "SELECT v.reservation_id,v.cleanliness,v.service,v.value_rating,v.comment FROM reviews v JOIN reservations r ON r.id=v.reservation_id WHERE r.user_id=?",
        u.id,
      ),
    };
  });
  api("get", "/account", async (db, u) => ({
    security: await options(db, u),
    invites: await db.query(
      "SELECT i.owner_id,u.name FROM team_invites i JOIN users u ON i.owner_id=u.id WHERE i.user_id=?",
      u.id,
    ),
    sessions: await db.query(
      "SELECT expires FROM sessions WHERE user_id=? AND expires>?",
      u.id,
      now(),
    ),
    transactions: await db.query(
      "SELECT * FROM loyalty_transactions WHERE user_id=? ORDER BY created DESC",
      u.id,
    ),
    notices: await db.query(
      "SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC LIMIT 20",
      u.id,
    ),
  }));
  api("post", "/account", async (db, u, { body }, res) => {
    if (body.action === "name")
      return void (await db.query(
        "UPDATE users SET name=? WHERE id=?",
        str().parse(body.name),
        u.id,
      ));
    if (body.action === "delete") {
      await requireFactor(db, u, body.otp);
      check(
        await matches(
          await db.one("SELECT password FROM users WHERE id=?", u.id),
          body.password,
        ),
        "Incorrect password",
      );
      check(
        !(await db.one(
          "SELECT id FROM reservations WHERE user_id=? AND state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CHECKED_IN')",
          u.id,
        )) &&
          !(await db.one(
            "SELECT id FROM properties WHERE owner_id=? AND status!='ARCHIVED'",
            u.id,
          )),
        "Resolve active bookings and archive your properties before deletion",
        409,
      );
      await db.query(
        "UPDATE users SET owner_id=NULL,role='CUSTOMER' WHERE owner_id=?",
        u.id,
      );
      await db.query("DELETE FROM team_invites WHERE owner_id=?", u.id);
      await db.query(
        "UPDATE users SET disabled=1,email=?,password='',name='Deleted user',verified=0,owner_id=NULL WHERE id=?",
        id(),
        u.id,
      );
      await db.query(
        "UPDATE guests SET name='Deleted user',phone='',billing='' WHERE reservation_id IN (SELECT id FROM reservations WHERE user_id=?)",
        u.id,
      );
      await db.query(
        "UPDATE messages SET body='[deleted]' WHERE sender=?",
        u.id,
      );
      await db.query(
        "UPDATE conversations SET subject='[deleted]' WHERE user_id=?",
        u.id,
      );
      await db.query(
        "DELETE FROM reviews WHERE reservation_id IN (SELECT id FROM reservations WHERE user_id=?)",
        u.id,
      );
      for (const table of [
        "tokens",
        "google_accounts",
        "authenticators",
        "passkeys",
        "recovery_codes",
        "auth_challenges",
        "team_invites",
        "notifications",
        "wishlists",
        "saved_searches",
      ])
        await db.query("DELETE FROM " + table + " WHERE user_id=?", u.id);
      await audit(db, u, "DELETE", u.id);
    } else check(body.action === "logoutAll");
    await db.query("DELETE FROM sessions WHERE user_id=?", u.id);
    await db.query("DELETE FROM auth_challenges WHERE user_id=?", u.id);
    res.clearCookie("staynest");
  });
}
