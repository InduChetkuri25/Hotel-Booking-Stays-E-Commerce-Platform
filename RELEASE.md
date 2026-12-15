# StayNest travel app 1.2

Released 15 December 2026 for public testing. [Open the travel app](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/app/) or [try the host and guest simulator](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/).

**Use fictional guest information.** Bookings, charges and refunds are simulations. Public app data stays in this installation or browser. The separate account service has a [Render setup for review](DEPLOYMENT.md). Applying the Blueprint would start paid services.

## What changed

| Audit issue | Fix and check |
| --- | --- |
| B01 · Lost trips across tabs | Serialize writes, detect stale snapshots and migrate the old device database. Tests book in one tab, update the profile in another, reload and check concurrent favourites and reset. |
| B02 · Indian scripts | Recognize supported aliases such as मुंबई, హైదరాబాద్ and சென்னை. Unsupported input no longer expands to all listings. |
| B03 · Wrong state | “Hotels in Goa” returns 41 matches from Goa. |
| B04 · Navigation contrast | Darker navigation labels pass the tested contrast rule. |
| B05 · Duplicate filters | A single filter and app shortcut appear on the marketplace directory. |
| B06 · Equal origins | Duplicate cities produce an explanation and zero ranked matches. A third city is optional. |
| B07 · Install on narrow screens | Profile provides an install action and instructions when a native prompt is unavailable. |
| B08 · Hotel link labels | Each result’s accessible name contains the displayed hotel name. |
| B09 · Keyboard gallery | Focus the gallery and use arrow keys, Home or End. Enlarge, zoom and close using controls. |
| B10 · Near me | Choose a nearby city explicitly for distance results. The app avoids guessing your location. |

**Plan trip** estimates rooms, meals and other expenses, divides the total and saves a checklist. The optional share sheet leaves out private checklist items. The booking simulator warns about overlapping stays, highlights the lowest available calendar night and shows the cancellation deadline in India time. Print or save a trip as a PDF where supported.

## Verification

- The release suite ran on laptop and mobile viewports and the bundled travel interface. It covers the ten reported issues, planner persistence and three targeted axe rules. This is a limited accessibility check.
- The laptop test covered an offline relaunch, filters, saved comparison and simulated trip persistence. The Android asset test scanned 1,000 cards across 36 regions and exercised galleries, saved hotels, review photos and checkout. Each gallery has three image choices. Illustrations are reused.
- Version code 3 targets Android API 36. The APK signature verifies with the same certificate as 1.1. The APK assets matched the tested build. The signed App Bundle passed bundletool validation. A Chromium upgrade simulation using files from the two APKs retained an existing review, saved hotel and simulated booking. The Android 15 emulator package manager reported version 1.2 installed for the primary user. Android system services repeatedly restarted during boot, so native launch and device features remain unverified.
- SQLite and PostgreSQL 17 each passed 19 automated tests. Seven browser journeys passed against the local account service, including registration on a laptop, signing in from an independent phone browser, retrieving the trip and cancelling it. A Docker smoke test against an empty PostgreSQL instance served both interfaces with four migrations and zero sample listings. A PostgreSQL recovery rehearsal retained six test properties and 30 room units and rejected a second restore into an occupied destination.
- GitHub Pages reported successful builds for the app at `62f1007` and the [signed APK](https://induchetkuri25.github.io/Hotel-Booking-Stays-E-Commerce-Platform/StayNest-v1.2.apk) at `812a04a`. The published APK Git blob matched the local file. The test environment’s network proxy returned HTTP 403 before reaching the public site. The browser tests ran against the locally served release files.

## Before accepting real bookings

1. **Hosting and identity** — Approve Render and the email sender, verify domain and real delivery, test hosted restart and recovery, and ship the approved HTTPS origin in the next Android update. There is no automatic upload of device history.
2. **Supply and trust** — Contract suppliers and obtain current room counts, inclusive rates, accurate licensed photos, guest policies and reliable amenities. The 1,000-entry directory has historical and unknown fields. The 168 fictional examples are separate. Personal notes and sample ratings do not constitute public reviews. Obtain the necessary rights before displaying external ratings or reviews.
3. **Payments** — Integrate a merchant account, test real provider event handling and reconciliation, validate tax rules, refunds and settlement, and arrange support for failed bookings.
4. **Operations** — Approve privacy, terms, retention and deletion procedures. Test monitoring, incident response, backup retention, peak load, failover and rollback on the actual host.
5. **Client release** — Test installation and upgrade on physical Android devices, file picker, print, sharing, offline behaviour and Play internal distribution. Test installed updates on Chrome and Edge, additional browsers, screen readers and low-memory devices.

The 23-section audit includes additional product ideas. This release addresses the ten confirmed defects and a subset of the roadmap. It carries no commercial launch approval.
