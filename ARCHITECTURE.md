# StayNest architecture

The Express process serves the JSON API, Socket.IO and either Vite middleware or the built React SPA. React Router controls navigation. React Hook Form and Zod validate authentication forms. The server independently validates input. The client lazy-loads the regional map and Recharts dashboard. A socket sends an inbox invalidation to participants only. The client reloads authorized messages over HTTP.

## Reservation boundaries

The database adapter in server/db.js sends parameterized SQL to Node's built-in SQLite driver or pg. A transaction includes validation, availability, ledger adjustments, inventory allocation, notifications and audit records. SQLite serializes work on one connection and uses BEGIN IMMEDIATE for writes. PostgreSQL uses a transaction-scoped advisory lock across writers. Read snapshots use repeatable read in PostgreSQL. A composite room-night primary key provides a second check against overlapping allocations.

1. Search considers only approved properties. A unit must cover the whole half-open interval and have no inventory block or active room-night claim. At least one adult per room is required. Capacity counts children too.
2. A quote reserves nothing. Holding repeats the calculation, assigns units, creates the DRAFT and transitions to HELD in one transaction. The ten-minute deadline is absolute. Expiry releases claims on a write or background sweep. Search ignores expired holds immediately.
3. PAYMENT_PENDING tracks a simulator attempt. Failure leaves the original deadline intact. Successful settlement consumes available credits, creates a payment and invoice, clears the hold and changes the state to CONFIRMED. A repeated successful submission returns the existing reservation. Transaction rollback preserves the old booking if an adjustment fails.
4. Flexible bookings at least two calendar days away can change dates, guests and quantity within the original room category. Changes require a fresh server price, retain the original promotion and points, and settle only the difference. The client must confirm the resulting amount. Cancellation releases inventory. Paid flexible stays refund 100% at least two days ahead and 50% later through arrival day. Strict stays refund zero. An administrator can refund the remaining simulated balance. Points are returned to the original credit lots with their existing expiration dates.
5. Hosts check in confirmed stays from arrival through the night before departure. CHECKED_OUT is allowed only after CHECKED_IN, earns credits once, and allows one editable review per reservation. These are records of simulated stays.

## Pricing assumptions

All prices are whole INR. Saturday and Sunday nights cost 120% of base, rounded per room. Dated rates override that price. Each guest over two per room costs the room's extra rate per night. Apply the current valid percentage promotion, then loyalty credits. Round a 12% illustrative tax and 3% service fee separately on the discounted amount. These sample tax rules require validation before commercial use.

Credits earn one per ₹50 by default. The earliest expiring available credits are consumed first. Each point discounts ₹1 up to 20% of the post-promotion subtotal. The default lifetime is 365 days. Silver begins at 500 lifetime points and Gold at 2,000.

## Operating limits

A single process suits local development and small demonstrations. Broad writer serialization favors correctness over throughput. Search assembles property details before pagination. Large catalogs need query batching and load tests. Socket rooms and rate limits are process-local. Multiple replicas require shared signaling, rate limits and storage. Plan changes start a new simulated 30-day term with no proration. Expired plans revert to Starter controls. Existing listings remain intact on expiry. Advanced reports and team access require an active entitlement.
