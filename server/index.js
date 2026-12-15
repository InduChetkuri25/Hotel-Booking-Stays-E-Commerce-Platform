import express from "express";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { Server } from "socket.io";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { ZodError } from "zod";
import { tx, data, migrate, now } from "./db.js";
import { check, today } from "./common.js";
import { auth, current } from "./auth.js";
import { catalog } from "./catalog.js";
import { bookings, expire } from "./reservations.js";
import { management } from "./management.js";
import { community } from "./community.js";

if (process.env.RENDER === "true") {
  for (const name of ["DATABASE_URL", "SMTP_URL", "MAIL_FROM", "MFA_KEY"])
    if (!process.env[name]) throw Error("Render requires " + name);
  const mail = new URL(process.env.SMTP_URL);
  if (!["smtps:", "smtp:"].includes(mail.protocol))
    throw Error("Provide an SMTP URL");
}
await migrate();
const dev = process.argv.includes("--dev");
const app = express();
if (process.env.RENDER === "true") app.set("trust proxy", 1);
const google = process.env.GOOGLE_CLIENT_ID
  ? ["https://accounts.google.com"]
  : [];
const http = createServer(app);
function sameHost(req) {
  const origin = req.headers.origin;
  return (
    !origin ||
    (URL.canParse(origin) && new URL(origin).host === req.headers.host)
  );
}
const io = new Server(http, {
  allowRequest: (req, cb) => cb(null, sameHost(req)),
});
io.use(async (socket, next) => {
  try {
    const user = await tx((db) => current(db, socket.request), true);
    if (!user) return next(new Error("Sign in"));
    socket.join(user.id);
    next();
  } catch {
    next(new Error("Invalid session"));
  }
});
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: dev
      ? false
      : {
          directives: {
            "upgrade-insecure-requests": null,
            "img-src": [
              "'self'",
              "data:",
              "blob:",
              "https://upload.wikimedia.org",
              ...google,
            ],
            "connect-src": [
              "'self'",
              "https://en.wikipedia.org",
              "https://commons.wikimedia.org",
              ...google,
            ],
            "script-src": ["'self'", ...google],
            "frame-src": ["'self'", ...google],
            "style-src": ["'self'", "'unsafe-inline'", ...google],
          },
        },
    strictTransportSecurity: process.env.NODE_ENV === "production",
  }),
);
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 400 }),
  express.json({ limit: "32kb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!sameHost(req) || req.headers["x-staynest"] !== "1")
    )
      return res.status(403).json({ error: "Request header required" });
    next();
  },
);
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 60000,
    limit: 25,
    message: { error: "Too many attempts. Try again in a minute." },
  }),
);
const upload = multer({
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 4 },
}).single("image");
function api(method, path, fn, open = false, image = false) {
  app[method]("/api" + path, ...(image ? [upload] : []), async (req, res) => {
    if (method === "post" && !req.body && !req.file) req.body = {};
    const result = await tx(async (db) => {
      const user = await current(db, req);
      check(open || user, "Sign in to continue", 401);
      if (
        db.production &&
        user &&
        user.role !== "CUSTOMER" &&
        !open &&
        !path.startsWith("/auth/") &&
        !path.startsWith("/account")
      ) {
        check(user.verified, "Verify your email in Profile first");
        check(
          await db.one(
            "SELECT user_id FROM authenticators WHERE user_id=? AND pending_until IS NULL",
            user.id,
          ),
          "Enable an authenticator in Profile before using staff tools",
        );
      }
      if (method === "post") await expire(db);
      if (
        process.env.NODE_ENV === "production" &&
        !user?.verified &&
        !open &&
        (path.startsWith("/manage") ||
          path === "/holds" ||
          path.startsWith("/threads"))
      )
        check(false, "Verify your email in your profile first", 403);
      const output = await fn(db, user, req, res);
      if (method === "post" && path.startsWith("/threads")) {
        const c = await db.one(
          "SELECT c.user_id,p.owner_id FROM conversations c LEFT JOIN properties p ON p.id=c.property_id WHERE c.id=?",
          req.params.id || output.id,
        );
        res.locals.recipients = [
          c.user_id,
          ...(c.owner_id
            ? [c.owner_id]
            : (
                await db.query(
                  "SELECT id FROM users WHERE role IN ('SUPPORT','ADMIN')",
                )
              ).map((row) => row.id)),
        ];
      }
      return output;
    }, method === "get");
    if (res.locals.recipients) io.to(res.locals.recipients).emit("inbox");
    res.json(result === undefined ? { ok: true } : result);
  });
}
api(
  "get",
  "/health",
  async (db) => ({
    ok: !!(await db.one("SELECT version FROM migrations")),
    today: today(),
    simulated: true,
  }),
  true,
);
auth(api);
catalog(api);
bookings(api);
management(api);
community(api);
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Unknown endpoint" }),
);
app.use((err, req, res, next) => {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return res
      .status(400)
      .json({ error: issue.path.join(".") + " " + issue.message });
  }
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.message });
  if (!err.status)
    console.error(
      err.name,
      err.code,
      err.stack?.split("\n").find((s) => s.includes("server/")),
    );
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "Unable to complete request" });
});
app.get("/images/:id.webp", async (req, res, next) => {
  const image = await tx(
    (db) => db.one("SELECT webp FROM image_files WHERE id=?", req.params.id),
    true,
  );
  if (!image) return next();
  res
    .set("Cache-Control", "private, max-age=600")
    .type("image/webp")
    .send(Buffer.from(image.webp, "base64"));
});
app.use("/images", express.static(resolve(data, "images")), (req, res) =>
  res.sendStatus(404),
);
if (dev) {
  const vite = await import("vite");
  const v = await vite.createServer({
    server: {
      middlewareMode: true,
      hmr: { server: http },
      fs: { allow: [resolve("src"), resolve("node_modules")] },
    },
  });
  app.use(v.middlewares);
} else {
  app.use(express.static("dist"));
  app.get("/{*path}", (req, res) => res.sendFile(resolve("dist/index.html")));
}
async function cleanup() {
  await tx(async (db) => {
    await expire(db);
    for (const table of ["sessions", "tokens", "auth_challenges"])
      await db.query("DELETE FROM " + table + " WHERE expires<=?", now());
    await db.query("DELETE FROM authenticators WHERE pending_until<=?", now());
  });
}
await cleanup();
setInterval(() => cleanup().catch((e) => console.error(e.code)), 15000).unref();
http.listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log("StayNest listening on", http.address().port),
);
