import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { TOTP, Secret } from "otpauth";
import qr from "qrcode";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { z } from "zod";
import { now, id, later } from "./db.js";
import { check, audit, str } from "./common.js";

const random = () => randomBytes(32).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const key = process.env.MFA_KEY;
if (key && key.length < 32)
  throw Error("Use at least 32 random characters for MFA_KEY");
const clientId = process.env.GOOGLE_CLIENT_ID;
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const origin = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const site = origin ? new URL(origin) : null;
if (site && site.protocol !== "https:" && site.hostname !== "localhost")
  throw Error("Use an HTTPS PUBLIC_ORIGIN");
const rpID = site?.hostname;
function seal(secret, uid) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    Buffer.from(digest(key), "hex"),
    iv,
  );
  cipher.setAAD(Buffer.from(uid));
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}
function unseal(secret, uid) {
  check(key, "Authenticator service unavailable", 503);
  const bytes = Buffer.from(secret, "base64");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(digest(key), "hex"),
    bytes.subarray(0, 12),
  );
  cipher.setAAD(Buffer.from(uid));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([
    cipher.update(bytes.subarray(28)),
    cipher.final(),
  ]).toString("utf8");
}
const totp = (secret, email) =>
  new TOTP({ issuer: "StayNest", label: email, secret });
async function challenge(db, purpose, uid = null, value = random()) {
  await db.query(
    "INSERT INTO auth_challenges VALUES (?,?,?,?)",
    digest(value),
    uid,
    purpose,
    later(180000),
  );
  return value;
}
async function consume(db, purpose, value) {
  const record = await db.one(
    "DELETE FROM auth_challenges WHERE id=? AND purpose=? AND expires>? RETURNING user_id",
    digest(str(512).parse(value)),
    purpose,
    now(),
  );
  return check(record, "Expired or invalid challenge. Please start again.", 401)
    .user_id;
}
const active = (db, uid) =>
  db.one(
    "SELECT * FROM authenticators WHERE user_id=? AND pending_until IS NULL",
    uid,
  );
async function checkCode(db, u, row, code) {
  const value = str(32).parse(code);
  const timestamp = Date.now();
  if (/^\d{6}$/.test(value)) {
    const offset = totp(unseal(row.secret, u.id), u.email).validate({
      token: value,
      window: 1,
      timestamp,
    });
    const step = Math.floor(timestamp / 30000) + offset;
    check(
      offset !== null && step > row.last_step,
      "Invalid or reused code. Wait for the next code.",
      401,
    );
    await db.query(
      "UPDATE authenticators SET last_step=? WHERE user_id=?",
      step,
      u.id,
    );
  } else {
    check(
      !row.pending_until &&
        (await db.one(
          "DELETE FROM recovery_codes WHERE user_id=? AND digest=? RETURNING user_id",
          u.id,
          digest(value),
        )),
      "Invalid recovery code",
      401,
    );
  }
}
export async function requireFactor(db, u, otp) {
  const row = await active(db, u.id);
  if (row) await checkCode(db, u, row, otp);
}
export async function options(db, u) {
  return {
    totpAvailable: !!key,
    mfa: !!(await active(db, u.id)),
    passwordSet: !!(await db.one(
      "SELECT id FROM users WHERE id=? AND password<>''",
      u.id,
    )),
    passkeyAvailable: !!site,
    passkeys: (await db.query("SELECT id FROM passkeys WHERE user_id=?", u.id))
      .length,
  };
}
export async function signIn(db, u, res, login) {
  if (await active(db, u.id))
    return { mfaRequired: true, challenge: await challenge(db, "mfa", u.id) };
  return login(db, u, res);
}
async function invalidate(db, uid, except = "") {
  await db.query("DELETE FROM sessions WHERE user_id=? AND id<>?", uid, except);
  await db.query("DELETE FROM auth_challenges WHERE user_id=?", uid);
}
export function security(api, { login, matches, sessionId }) {
  api(
    "get",
    "/auth/options",
    async () => ({ google: clientId || null, passkeys: !!site }),
    true,
  );
  api(
    "post",
    "/auth/factor",
    async (db, _, { body }, res) => {
      const uid = await consume(db, "mfa", body.challenge);
      const u = check(
        await db.one(
          "SELECT id,email FROM users WHERE id=? AND disabled=0",
          uid,
        ),
      );
      await checkCode(db, u, check(await active(db, uid)), body.otp);
      return login(db, u, res);
    },
    true,
  );
  api("post", "/auth/security", async (db, u, req) => {
    const { action, password, otp } = req.body;
    check(u.verified, "Verify your email first");
    const user = await db.one("SELECT password FROM users WHERE id=?", u.id);
    check(await matches(user, password), "Incorrect password", 401);
    if (action === "start") {
      check(key && !(await active(db, u.id)));
      const secret = new Secret({ size: 20 }).base32;
      await db.query("DELETE FROM authenticators WHERE user_id=?", u.id);
      await db.query(
        "INSERT INTO authenticators VALUES (?,?,?,?)",
        u.id,
        seal(secret, u.id),
        -1,
        later(600000),
      );
      return {
        secret,
        qr: await qr.toDataURL(totp(secret, u.email).toString()),
      };
    }
    if (action === "enable") {
      const row = check(
        await db.one(
          "SELECT * FROM authenticators WHERE user_id=? AND pending_until>?",
          u.id,
          now(),
        ),
        "Start setup again",
        400,
      );
      await checkCode(db, u, row, otp);
      await db.query(
        "UPDATE authenticators SET pending_until=NULL WHERE user_id=?",
        u.id,
      );
      const codes = Array.from({ length: 8 }, () =>
        randomBytes(10).toString("hex"),
      );
      for (const code of codes)
        await db.query(
          "INSERT INTO recovery_codes VALUES (?,?)",
          u.id,
          digest(code),
        );
      await invalidate(db, u.id, sessionId(req));
      await audit(db, u, "MFA_ENABLED", u.id);
      return { codes };
    }
    await requireFactor(db, u, otp);
    if (action === "disable") {
      await db.query("DELETE FROM authenticators WHERE user_id=?", u.id);
      await db.query("DELETE FROM recovery_codes WHERE user_id=?", u.id);
    } else if (action === "removeKeys") {
      await db.query("DELETE FROM passkeys WHERE user_id=?", u.id);
    } else if (action === "addKey") {
      check(site);
      const keys = await db.query(
        "SELECT id FROM passkeys WHERE user_id=?",
        u.id,
      );
      check(
        keys.length < 8,
        "Remove existing passkeys before adding another",
        409,
      );
      const options = await generateRegistrationOptions({
        rpName: "StayNest",
        rpID,
        userID: new TextEncoder().encode(u.id),
        userName: u.email,
        excludeCredentials: keys,
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      });
      await challenge(db, "register", u.id, options.challenge);
      return options;
    } else check(false, "Unknown action", 400);
    await invalidate(db, u.id, sessionId(req));
    await audit(db, u, action, u.id);
  });
  api("post", "/auth/passkey/register", async (db, u, { body }) => {
    check(site && u.id === (await consume(db, "register", body.challenge)));
    const result = await verifyRegistrationResponse({
      response: body.response,
      expectedOrigin: site.origin,
      expectedRPID: rpID,
      expectedChallenge: body.challenge,
      requireUserVerification: true,
    }).catch(() => null);
    check(result?.verified, "Unable to verify passkey", 401);
    const { credential: c } = result.registrationInfo;
    await db.query(
      "INSERT INTO passkeys VALUES (?,?,?,?)",
      c.id,
      u.id,
      Buffer.from(c.publicKey).toString("base64url"),
      c.counter,
    );
    await audit(db, u, "ADD_PASSKEY", u.id);
  });
  api(
    "post",
    "/auth/passkey/start",
    async (db) => {
      check(site);
      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "required",
      });
      await challenge(db, "signin", null, options.challenge);
      return options;
    },
    true,
  );
  api(
    "post",
    "/auth/passkey/finish",
    async (db, _, { body }, res) => {
      check(site);
      await consume(db, "signin", body.challenge);
      const c = check(
        await db.one(
          "SELECT p.* FROM passkeys p JOIN users u ON u.id=p.user_id WHERE p.id=? AND u.disabled=0",
          str(2048).parse(body.response?.id),
        ),
        "Unknown passkey",
        401,
      );
      const result = await verifyAuthenticationResponse({
        response: body.response,
        expectedOrigin: site.origin,
        expectedRPID: rpID,
        expectedChallenge: body.challenge,
        requireUserVerification: true,
        credential: {
          id: c.id,
          publicKey: new Uint8Array(Buffer.from(c.public_key, "base64url")),
          counter: Number(c.counter),
        },
      }).catch(() => null);
      check(result?.verified, "Unable to verify passkey", 401);
      await db.query(
        "UPDATE passkeys SET counter=? WHERE id=?",
        result.authenticationInfo.newCounter,
        c.id,
      );
      return signIn(db, { id: c.user_id }, res, login);
    },
    true,
  );
  api(
    "post",
    "/auth/google/start",
    async (db) => {
      check(clientId);
      return { nonce: await challenge(db, "google") };
    },
    true,
  );
  api(
    "post",
    "/auth/google",
    async (db, _, { body }, res) => {
      check(clientId);
      const result = await jwtVerify(
        str(12000).parse(body.credential),
        googleKeys,
        {
          issuer: ["https://accounts.google.com", "accounts.google.com"],
          audience: clientId,
          algorithms: ["RS256"],
          requiredClaims: ["exp", "iat", "sub", "nonce"],
          maxTokenAge: "3m",
        },
      ).catch(() => null);
      const p = check(
        result?.payload,
        "Google sign-in failed. Try again.",
        401,
      );
      check(p.email_verified === true, "Verify your Google email first", 401);
      await consume(db, "google", p.nonce);
      const address = z.email().max(254).toLowerCase().parse(p.email);
      let u = await db.one(
        "SELECT u.* FROM google_accounts g JOIN users u ON u.id=g.user_id WHERE g.subject=?",
        p.sub,
      );
      if (!u) {
        check(
          !(await db.one("SELECT id FROM users WHERE email=?", address)),
          "An account with this email exists. Use your original sign-in method.",
          409,
        );
        u = { id: id() };
        const trusted = address.endsWith("@gmail.com") || !!p.hd;
        await db.query(
          "INSERT INTO users (id,email,name,password,role,verified,created) VALUES (?,?,?,'','CUSTOMER',?,?)",
          u.id,
          address,
          str().parse(p.name || address.split("@")[0]),
          trusted ? 1 : 0,
          now(),
        );
        await db.query("INSERT INTO google_accounts VALUES (?,?)", u.id, p.sub);
        await db.query(
          "INSERT INTO loyalty_accounts(user_id) VALUES (?)",
          u.id,
        );
        await audit(db, u, "GOOGLE_REGISTER", u.id);
      }
      check(!u.disabled);
      return signIn(db, u, res, login);
    },
    true,
  );
}
