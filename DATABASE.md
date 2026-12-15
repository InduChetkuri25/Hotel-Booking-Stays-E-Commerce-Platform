# Database and recovery

Node's SQLite driver opens DATA_DIR/stay.db in WAL mode by default. DATABASE_URL switches the adapter to PostgreSQL. Migrations in server/migrations run in version order under the write lock and are recorded in migrations. The first migration seeds the optional six-property catalog once. Later launches preserve bookings and account data. Add new versioned files and append their identifiers in server/db.js.

| Domain | Tables |
| --- | --- |
| Accounts | users, roles, sessions, tokens, team_invites, passkeys, google_accounts, authenticators, recovery_codes, auth_challenges |
| Listings | properties, listing_checks, property_images, image_files, amenities, property_amenities, room_types, room_units |
| Inventory | inventory_blocks, rate_calendars, inventory_holds, room_nights |
| Orders | reservations, reservation_rooms, guests, payments, refunds, invoices |
| Discovery | promotions, wishlists, saved_searches, reviews |
| Membership | loyalty_accounts, loyalty_transactions, redemptions, subscriptions |
| Communication | conversations, messages, support_tickets, notifications, audit_logs |

Keys are text. Most IDs use random UUIDs. Reservation days are India-local ISO dates with checkout excluded. Event timestamps are UTC. Money uses integer INR. The reservation stores an immutable-at-checkout JSON pricing breakdown that changes on authorized rebooking. Invoices retain their transaction breakdown. The primary key of room_nights is the physical unit and day pair. reservation_rooms retains unit assignments after cancellation. Dated blocks are exclusive of the end day.

Migration 003 keeps newly encoded WebP images in image_files and preserves historical filesystem URLs. PostgreSQL dumps include new photo data. Keep any historical images volume and protect MFA_KEY in a separate secret store. Restoring the database alone cannot decrypt enrolled authenticator secrets.

## SQLite recovery

Stop writes before copying the database and photo directory together. Use an unused destination. Only restore a trusted snapshot. These commands preserve the original data and exclude the development mailbox. Sessions and reset tokens are cleared from the copy.

```sh
npm run backup -- backups/snapshot-01
DATA_DIR=backups/recovered-01 npm run restore -- backups/snapshot-01
DATA_DIR=backups/recovered-01 PORT=3100 npm start
```

Check listings, images, booking counts, login and a representative search before switching the service to the recovered directory. Keep the old data until the restore has been accepted.

## PostgreSQL recovery

With the database container running, pause app writes for a consistent database and image backup. Keep a protected copy of the images from the uploads volume alongside the dump. Use unique names and verify storage availability first.

```sh
umask 077
mkdir -p backups
mkdir backups/pg-01
docker compose stop app
docker compose exec -T db pg_dump -U staynest -Fc staynest > backups/pg-01/stay.dump
docker compose cp app:/app/data/images backups/pg-01/images
docker compose start app
docker compose exec -T db createdb -U staynest restored
docker compose exec -T db pg_restore -U staynest --exit-on-error -d restored < backups/pg-01/stay.dump
docker compose exec -T db psql -U staynest -d restored -v ON_ERROR_STOP=1 -c 'DELETE FROM sessions; DELETE FROM tokens; DELETE FROM auth_challenges; DELETE FROM authenticators WHERE pending_until IS NOT NULL; SELECT count(*) FROM properties;'
```

Create the parent backups directory first if absent. Use an isolated app with DATABASE_URL pointed at the new database and a separate image volume containing the restored images. Check row counts, files and functional requests before cutover. Never overwrite the live database during a recovery test. Encrypt snapshots, restrict access and apply the same deletion and retention rules as live storage.


### Isolated PostgreSQL recovery

Migration 004 adds private listing review references, guest policies, review dates and indexes. The backup helper requires PostgreSQL 17 client tools, sha256sum and a private directory. Use a trusted machine on the database network with libpq connection settings and protected credentials. Specify the database name in PGDATABASE. Do not pass passwords on the command line. Set a private, encrypted TMPDIR with enough room to extract the archive.

```sh
PGDATABASE=staynest sh scripts/postgres-backup.sh backup backups/snapshot-01
PGDATABASE=staynest_rehearsal sh scripts/postgres-backup.sh restore backups/snapshot-01
```

Create the new, empty rehearsal database in advance. The helper copies the public schema, including WebP uploads. It omits session, email token and pending challenge rows. It checks the snapshot checksum, refuses an occupied target and restores in a transaction that also removes pending authenticator enrollments. The checksum detects corruption. Only restore trusted backups. Protect the MFA encryption key separately and preserve any legacy file uploads.
