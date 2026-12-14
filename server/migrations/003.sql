CREATE TABLE image_files (id TEXT PRIMARY KEY REFERENCES property_images(id) ON DELETE CASCADE, webp TEXT NOT NULL);
CREATE TABLE google_accounts (user_id TEXT PRIMARY KEY REFERENCES users(id), subject TEXT UNIQUE NOT NULL);
CREATE TABLE passkeys (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), public_key TEXT NOT NULL, counter BIGINT NOT NULL
);
CREATE TABLE auth_challenges (
 id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), purpose TEXT NOT NULL, expires TEXT NOT NULL
);
CREATE TABLE authenticators (
 user_id TEXT PRIMARY KEY REFERENCES users(id), secret TEXT NOT NULL, last_step INTEGER NOT NULL,
 pending_until TEXT
);
CREATE TABLE recovery_codes (
 user_id TEXT NOT NULL REFERENCES users(id), digest TEXT NOT NULL, PRIMARY KEY(user_id,digest)
);
CREATE INDEX sessions_user_id ON sessions(user_id);
CREATE INDEX challenges_expiry ON auth_challenges(expires);
