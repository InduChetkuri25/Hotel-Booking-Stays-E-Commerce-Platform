CREATE TABLE team_invites (
 owner_id TEXT REFERENCES users, user_id TEXT REFERENCES users,
 PRIMARY KEY(owner_id,user_id)
);
ALTER TABLE invoices ADD COLUMN breakdown TEXT;
