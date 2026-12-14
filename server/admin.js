import { tx, close, migrate } from "./db.js";
import { audit, check } from "./common.js";
const [email, role] = process.argv.slice(2);
check(
  email && ["ADMIN", "SUPPORT"].includes(role),
  "Usage: npm run admin -- email ADMIN|SUPPORT",
);
await migrate();
await tx(async (db) => {
  const user = check(
    await db.one(
      "SELECT id FROM users WHERE email=? AND verified=1 AND disabled=0 AND role='CUSTOMER'",
      email.toLowerCase(),
    ),
    "Verified customer required",
  );
  await db.query("UPDATE users SET role=? WHERE id=?", role, user.id);
  await db.query("DELETE FROM sessions WHERE user_id=?", user.id);
  await db.query("DELETE FROM auth_challenges WHERE user_id=?", user.id);
  await audit(db, null, "CLI_GRANT_" + role, user.id);
});
await close();
