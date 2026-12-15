# HTTP API

Use the same origin and prefix all paths with /api. Send JSON and include the session cookie for authenticated requests. All POST requests need `X-StayNest: 1`. Image upload uses multipart form data. Monetary values are whole INR. Errors typically return an error string with HTTP 400 for invalid data, 401 for signed-out users, 403 for authorization, 404 for missing resources, 409 for state conflicts, or 429 for rate limiting.

## Public endpoints and authentication

| Method | Path | Input or output |
| --- | --- | --- |
| GET | /health | ok, today, simulated |
| GET | /me | Current account, wallet and wishlist IDs or null |
| POST | /auth/register | name, email, password of 10–128 characters, CUSTOMER or OWNER role |
| GET | /auth/options | Enabled sign-in options and public Google client ID |
| POST | /auth/login | email, password. Sets a session cookie or returns mfaRequired and challenge |
| POST | /auth/factor | challenge and otp from an authenticator or recovery code |
| POST | /auth/security | Verified account, password and any active otp. Actions start, enable, disable, addKey or removeKeys |
| POST | /auth/passkey/register | Signed-in registration response and the addKey challenge |
| POST | /auth/passkey/start, /auth/passkey/finish | Get WebAuthn options, then send challenge and response |
| POST | /auth/google/start, /auth/google | Get a nonce, then submit the resulting Google credential |
| POST | /auth/logout | Empty object. Removes the current session |
| POST | /auth/send | purpose=verify for the signed-in user, or email for reset |
| POST | /auth/code | code for verification, or code and password for reset |
| GET | /search | start, end, adults, children, rooms, city, min, max, kind, amenity, accessible=1, policy, rating, sort, page, likes=1. Returns count and up to six items |
| GET | /properties/:id | Same dates and occupancy. Includes available room quantities, quotes, images and public reviews |
| GET | /calendar/:room | Optional start. Returns 28 nights with rates and free units |
| GET | /offers | Active platform and approved-property offers |

Use ISO dates in Asia/Kolkata. Search uses average room-night price before tax and fees. Sort values are recommended, low, high and rating. The checkout day is exclusive. The maximum stay is 31 nights.

## Booking example

Choose an available room type ID from property details. POST the following structure to /quote with future dates and the selected room. The server returns a breakdown. The guest count cannot exceed the total selected capacity.

```json
{
  "room": "room-type-id",
  "start": "2027-02-10",
  "end": "2027-02-12",
  "adults": 2,
  "children": 0,
  "rooms": 1,
  "promo": "NEST10",
  "points": 0
}
```

POST the same fields to /holds with expected set to the latest total. Keep the returned reservation ID. POST name, phone, billing and method (success or failure) to /trips/:id/pay. Payment attempts are simulations. Accept only CONFIRMED as a successful booking state. Expired holds require a new search.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /trips, /trips/:id | Own reservations or details, refund and invoice entries |
| POST | /trips/:id/change | New start, end, adults, children, rooms. Preview first, then include apply=true and expected equal to the new total |
| POST | /trips/:id/cancel | Empty object. Release inventory and calculate any refund |
| POST | /likes/:property | Toggle favorite |
| GET, POST | /saved | List, save search fields, or remove by sending a remove ID |
| POST | /reviews/:reservation | cleanliness, service and value_rating from 1 to 5 plus comment. Create or edit after checkout |
| POST | /reviews/:reservation/action | action=report, host reply with response, or administrator visible=0 or 1 |
| GET, POST | /threads | List accessible conversations or create with subject, body and optional property ID. Omitting property creates a support ticket |
| GET, POST | /threads/:id | Read thread, send body or set OPEN or CLOSED status as staff |
| GET, POST | /account | Read session metadata, invitations, notifications and points. POST action=name with name, logoutAll or delete with password |
| GET | /account/export | Download your own profile, trips, wishlist and reviews as JSON |
| POST | /account/sessions/others | Revoke all of your sessions except this one |
| POST | /owner | Enable hosting on a customer account |
| POST | /invites | owner ID and boolean accept |

Socket.IO sends an inbox event after committed thread changes. Refetch the authorized conversation over HTTP. Invoices and vouchers are generated in the browser from persisted trip records.

## Management

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /manage | Role-scoped dashboard. Administrators see payment, refund, user and audit records |
| POST | /manage/properties | name, city, kind, description, address, lat, lng, accessible, policy, arrival, departure, amenities. Include id for edits or archive=true with an existing listing |
| POST | /manage/images/:property | Supply an image file in image or a remove image ID |
| POST | /manage/rooms/:property | name, capacity, rate, extra, units. Optional room ID to edit the category with unchanged unit count |
| POST | /manage/calendar/:room | start, end and either rate or unit ID. Business can use unit=all. clear=true removes overrides or blocks |
| POST | /manage/trips/:id | state=CHECKED_IN or CHECKED_OUT. Administrators can set REFUNDED for outstanding captured amounts |
| POST | /manage/promos | code, percent, until, property. Only admins can omit property. Send code and toggle=true to toggle |
| POST | /manage/plan | plan set to Starter, Professional or Business |
| POST | /manage/team | Verified customer email or email and remove=true |
| POST | /admin/properties/:id | status=APPROVED or SUSPENDED |
| POST | /admin/users/:id | Toggle access and invalidate sessions |


## Property review

Submit local_id and couples as Unknown, Accepted or Not accepted. Use view_name for a room view and reference for the private evidence file identifier. Approval of non-demo properties in production requires reviewed=true, an evidence reference and a property image, along with existing room checks. The public response contains dated terms only after review. Search accepts localId=Accepted, couples=Accepted and view. Unknown entries do not qualify. The production server refuses quotes against expired property reviews. Production staff must verify email and enable an authenticator.
