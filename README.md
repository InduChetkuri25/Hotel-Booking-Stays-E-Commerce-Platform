# StayNest v2.0

A hotel and accommodation marketplace for India by **CHETKURI INDU**. React, Vite, Tailwind CSS, Express, Socket.IO, SQLite and PostgreSQL.

**Simulation only.** Six original illustrated demonstration properties ship with the first local database. They represent fictional inventory. No reservation can be used for travel, no money changes hands, and no payment credentials or card numbers are needed. The full application starts without accounts or reviews.

[Review StayNest on Render](https://render.com/deploy?repo=https://github.com/InduChetkuri25/Hotel-Booking-Stays-E-Commerce-Platform) · [Setup and charges](DEPLOYMENT.md#render-with-postgresql) · [India directory sources](DIRECTORY.md)

The full server keeps accounts, sessions, new uploads and bookings in SQLite or PostgreSQL. Email sign-in, verification, password recovery and device sign-out are built in. Optional passkeys, authenticator codes with one-time recovery codes and Google Identity Services are configured in [Deployment](DEPLOYMENT.md).

## Public demo

[Open StayNest on GitHub Pages](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/). No sign-in is required. Use the Guest menu to try host and administrator views in your own tab. Simulated trips persist through reloads in the same tab. Choose Reset demo to clear changes. Use fictional details only.

[Browse India](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/#/india) covers 800 hotel directory entries in all 28 states and 8 union territories. Meet halfway compares distances from two cities. The directory offers opt-in Wikimedia photos where attribution and location match. Verify details directly with the hotel.

## Run locally

Use Node.js 24 and npm from this directory.

```sh
npm ci
npm run dev
```

Open the development server on port 3000. Vite and Express use the same origin. Restart the process for server changes. The first start applies migrations and seeds demonstration inventory. SQLite, uploaded images and the development mailbox live under the ignored data directory. Set SEED_DEMO=false **before the first start** to begin empty. See [.env.example](.env.example) for overrides.

## Try a stay

1. Search by destination, dates and room count. Choose a property and a room. The same physical units must be free every night.
2. Register or sign in. In local development, read the verification message for your own test email in the private data/mail directory and enter the code under Profile. Reset messages go to the same directory. Never share the codes.
3. Try NEST10 in the demo catalog. Select Apply and review the price. Hold the rooms for ten minutes and simulate a failed payment or a successful one. Use fictional guest and billing information.
4. Under My trips, download the voucher and transaction invoices, change eligible stays, or cancel. Owners and administrators can record check-in during the stay and checkout after check-in. Only checked-out stays unlock reviews and loyalty credits.

## Try hosting and administration

Choose **List your property** or enable hosting under Profile. Use Dashboard → Properties, then Rooms & rates. Add a room category before submitting the listing for final approval. Listing edits and photo changes need another review.

For an administrator or support agent, register a separate customer, verify the email, and run one of these operator commands against the same database. Substitute that account's email. Sign in again after a grant.

```sh
npm run admin -- operator@example.org ADMIN
npm run admin -- helper@example.org SUPPORT
```

Administrators approve listings and manage users, stays, payments, refunds, promotions and reviews in Dashboard. Support tickets are under Messages. Business subscribers can invite a verified customer to manage their properties. The invitee accepts under Profile.

## Test and build

```sh
npm test
npm run build
npm run test:e2e
npm start
```

Playwright uses system Chromium when available at /usr/bin/chromium. Otherwise install it with `npx playwright install --with-deps chromium`. Browser tests start the **built** app on port 3198. API tests create isolated SQLite data or a fresh schema when TEST_DATABASE_URL points at a dedicated PostgreSQL test database with schema creation rights. The application is JavaScript and JSX. There is no TypeScript project.

## Scope

- English is the base language. Hindi and Telugu dictionaries cover navigation, search and principal pricing labels. Some forms, dashboards, dates and validation messages remain English. USD and EUR are indicative display conversions. INR is authoritative.
- The regional map uses offline Natural Earth land geometry via world-atlas. Demo pins represent approximate locations. There is no street navigation or live hotel feed.
- Managed object storage, supplier inventory, live payment adapters and payment webhooks are outside this build.
- Images in public are original AI-generated travel illustrations. Fonts are bundled through Fontsource under their respective SIL Open Font Licenses.

See [Architecture](ARCHITECTURE.md), [API](API.md), [Database and recovery](DATABASE.md), [Security](SECURITY.md) and [Deployment](DEPLOYMENT.md).
