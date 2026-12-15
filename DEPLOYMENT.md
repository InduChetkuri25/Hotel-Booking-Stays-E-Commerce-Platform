# Deployment and verification

StayNest is a development marketplace with a local payment simulator. The full application expects the UI, API, cookie and Socket.IO endpoint on one origin. The separate public demo runs entirely in the browser.

## Render with PostgreSQL

[Review the deployment on Render](https://render.com/deploy?repo=https://github.com/InduChetkuri25/Hotel-Booking-Stays-E-Commerce-Platform)

This Blueprint proposes a **paid** Starter Docker service and a **paid** Basic 256 MB PostgreSQL 17 instance with 1 GB of initial storage, both in Singapore. Check current prices, storage, data residency and backup terms in Render before approving. Opening the link alone does not run the deployment.

1. Sign in to Render, authorize access to this repository and review the main branch Blueprint. If necessary, choose **New → Blueprint** and select the repository. The Blueprint path is `render.yaml`.
2. In Render's secret fields enter `SMTP_URL` for a TLS-capable transactional SMTP provider and `MAIL_FROM` for a sender verified with that provider. Use a URL-encoded SMTP username and password. The formats are `smtps://USER:PASSWORD@HOST:465` or `smtp://USER:PASSWORD@HOST:587` with STARTTLS. Keep secrets out of chat, Git and browser code. A working sender is required for verification and password recovery.
3. Review the resources and charges, then apply only when ready. Render connects `DATABASE_URL` over its internal network, blocks external database connections and generates `MFA_KEY`. Store a protected copy of the key separately. Existing authenticator enrollments need the same key after recovery. The app listens on Render's port and runs transactional migrations at startup. The Blueprint sets `SEED_DEMO=false`. A fresh service has the 1,000-entry informational directory and an empty booking marketplace. Production search excludes simulated inventory.
4. Wait for the service to become Live. Copy the **web service URL** from Render. This is the public link to share. Open `/api/health` on that origin, then `/india` and `/login`. Use a private browser to verify public access. Register a test account, verify the email in Profile and confirm the same account appears on a separate phone at `/mobile.html#/login`. Restart only the web service and confirm the account persists. Exercise simulated booking only after approving a property through the process below. The database holds new uploads as well as accounts, sessions and reservations.
5. Passkeys use Render's HTTPS origin automatically. For a custom domain, set `PUBLIC_ORIGIN` to its exact HTTPS origin before enrolling devices. Passkeys are domain-bound. To enable Google, create a web client with that authorized JavaScript origin, set `GOOGLE_CLIENT_ID` on the service and redeploy. Google client secrets do not belong in the client. Test using a separate Google account. Authenticator codes are optional under Profile after email verification.
6. Automatic deploys are off. For future releases, back up the database and key, review migrations and deploy the intended commit manually. Retain the same database and key. Removing the database can destroy the saved data. Monitor storage and verify recoverability before collecting real customer details.

The public demo and this deployment do not share data. Server-side accounts begin empty. The 1,000 directory entries remain independent of the six simulated properties. Real hotel reservations and live payments require supplier agreements, current availability, payment integration and commercial readiness checks.

### Approval and recovery checks

- Keep all secrets in Render. Enable an authenticator from Profile before using staff functions. Use the customer promotion command in the README for the first administrator.
- Have an owner submit rooms, policy details, evidence reference and licensed images. An independent administrator must verify the documents, inventory, rates and photos outside the app before approving. Keep the evidence reference free of personal data. It is visible to the host and staff. Production inventory expires from search and quotes after 90 days. Suspend, review again and approve only if current. A property edit or image change triggers another review.
- The 90-day interval is a configurable-in-source operating assumption. It does not establish availability for a particular night. Keep checkout simulated until a supplier connection, payment provider, refunds and reconciliation have been tested.
- Keep the domain stable. After authorizing the backend, the connected web interface runs at `/mobile.html` on the same server as the API. To add a browser sign-in link to the offline client, set `VITE_STAYNEST_ORIGIN` to that exact public HTTPS origin during builds. Rebuild, increment the Android version code and sign an update with the existing key. Local trips and reviews stay separate.
- Review [PostgreSQL recovery](DATABASE.md) and perform an isolated restore before taking customer data. Confirm HTTPS, emails, MFA, access controls and recovery after deployment. Roll back application code manually to a reviewed, schema-compatible revision. Recover data only into a separate database.

## GitHub Pages demo

[Public StayNest demo](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/) uses the root of the gh-pages branch. Build and validate it with the following commands after npm ci.

```sh
npm run build:pages
npm run test:demo
npm run test:laptop
npm run test:android
npm run test:release
```

Retain existing published, signed APKs and their SHA-256 files at the root of dist-demo before updating Pages. Never include signing credentials or app data. Deploy only the contents of dist-demo, including .nojekyll, to the gh-pages branch. Relative assets and hash routing support the repository path. The test serves the files in a subdirectory and checks navigation, booking, role switching, mobile reload and network isolation.

The installable travel app lives in the `app/` subdirectory and shares the packaged Android interface. The service worker caches a versioned allowlist of static assets in this scope. It requires HTTPS or localhost. New versions take over after previous windows close. Only the local simulator, device reviews and favourites persist across launches. Users can clear them in Profile. The Pages app has no access to server accounts or inventory.

The root demo build runs the catalog, booking and management logic against a temporary browser SQLite database using sql.js. It initializes synthetic roles for a single visitor and bypasses server authentication by design. Bookings and messages are simulated within that tab, and persist in sessionStorage through reloads until Reset demo or the end of the browser session. Browser storage limits apply. No production data, API keys or shared accounts belong in this build. The normal npm run build command creates the server-backed application in dist.

## Node.js

Use Node.js 24. Run from the project root.

```sh
npm ci
npm run build
npm start
```

Set PORT to change the default 3000 listener. The dev command uses Vite and should stay private. The start command serves dist. Both pick up a local .env when present. See [.env.example](.env.example). For an external PostgreSQL service, provide DATABASE_URL through the host's secret store. Use a dedicated database, certificate-verified TLS and a role with rights to run the initial migrations. For SQLite, persist DATA_DIR on a local volume.

## Docker Compose

Use Docker with BuildKit and Compose v2. Provide a unique high-entropy URL-safe POSTGRES_PASSWORD through the shell or a protected local .env. Keep it stable for the lifetime of the volume. Compose binds the app to loopback and keeps PostgreSQL internal.

```sh
docker compose up --build -d --wait
docker compose ps
docker compose logs --tail 20 app
docker compose down
```

The last command stops the stack and preserves volumes. Keep the PostgreSQL volume and any legacy uploads volume. New uploads live in PostgreSQL. Use a different PORT if a local instance is already running. For a cloud build behind a managed TLS proxy with CODEX_PROXY_CERT provided, use the following instead of the first command. BuildKit mounts the certificate only for dependency installation.

```sh
docker build --secret id=proxy_ca,src="$CODEX_PROXY_CERT" -t staynest:local .
docker compose up -d --no-build --wait
```

The container runs as the node user. Compose defaults to development settings for local HTTP testing with the compiled UI. For a production-like service, set NODE_ENV=production, SMTP_URL and MAIL_FROM, provision HTTPS and set SEED_DEMO=false before initializing the database. Do not publish the development mailbox. Use the operator CLI inside the service with `docker compose exec app npm run admin -- operator@example.org ADMIN` after verifying the account.

## Checks

- GET /api/health must return a successful database check, today's India date and simulated=true.
- Request /api/search with start and end in YYYY-MM-DD format. In a seeded local development instance, tomorrow through the following night should return six listings.
- Open discovery, reserve a demo room, exercise the failure and success simulator modes, and check My trips after a process restart.
- Run npm test and npm run test:e2e after building. The GitHub Actions workflow exercises both databases, Chromium and a Docker image build on pushes and pull requests. Its temporary database is intended only for the isolated hosted CI runner.

## Before public access to the server-backed application

Terminate HTTPS at a trusted reverse proxy. Preserve the original Host, allow Socket.IO upgrades and restrict access to the app listener. Apply per-client rate limits at the proxy. Configure operational monitoring, protected backups and retention, and test restores before accepting user data. The development server and local mail mode must stay private. This application has no live payment or supplier integration. Review tax, cancellation, accessibility, privacy and consumer disclosures and complete security and concurrency load testing before commercial use.
