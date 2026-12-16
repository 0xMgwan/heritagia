# Heritagia

Short-stay rentals in Kawe (Dar es Salaam) and Dodoma. Guests pick dates, enter their details, verify their ID (KYC), and pay by mobile money through **nTZS**. Door code, Wi-Fi and directions are released only once the payment clears.

The visual language follows Ubongo / Bongo Life: paper & ink, hard shadows, condensed caps, tickets and stamps, custom icons, no emoji.

## Run locally
Needs **Node 20+**.
```bash
npm install
cp .env.example .env   # optional
npm run dev            # http://localhost:8080 · admin: /admin (key: dev-admin)
```
No database setup is needed: `npm run dev` starts PGlite (Postgres in WASM) with data in `./data/pg`. Set `DATABASE_URL` to use a real Postgres or Neon instead.

With no nTZS key, payments run in **demo mode** and confirm themselves after about 7 seconds. Emails go to the admin **Emails** tab until you set up Resend.

## How a booking flows
1. **Stay page**: a live calendar where booked nights are struck through. The guest picks dates and number of guests.
2. **Details**: name, email, mobile money number and nationality.
3. **KYC**: ID type (NIDA, passport, licence or voter ID), ID number, date of birth (18+), an ID photo and a selfie. Photos are resized in the browser and stored in Postgres; only `/admin` can view them.
4. **Review & pay**: the booking is created and the dates are **held for 30 minutes**. Then `POST /api/v1/deposits` sends a USSD push to the guest's phone.
5. **Confirmation**: the booking page polls every 3 seconds, and the signed `deposit.completed` webhook is the fast path. Once paid, the page shows the door code, Wi-Fi and directions, and the same details are emailed.

Set `REQUIRE_KYC_APPROVAL=true` to hold the access details back until you approve the ID in `/admin`.

## nTZS setup
1. In the nTZS partner dashboard, create an `ntzs_test_` key and put it in `NTZS_API_KEY`.
2. Set the webhook URL to `https://<your-domain>/api/webhooks/ntzs` and copy the secret into `NTZS_WEBHOOK_SECRET`.
3. Test a booking. **/admin → Settle test payments now** calls `/api/v1/testmode/advance`.
4. Switch to the `ntzs_live_` key.

Collections go into the platform wallet with `endUser.reference = <booking ref>`. A booking counts as paid from `fiat_confirmed` onward (the same rule as Ubongo). A payment that arrives after the hold expired still confirms the booking.

## Test with real money (TZS 1,000)

There's a hidden **Heritagia Test Stay** priced at TZS 1,000 a night. It isn't listed on the site, so guests won't see it.
Open `https://<your-domain>/#/stay/test`, book one night, and pay with your own phone. The real nTZS payment, the webhook,
the access email and the admin dashboard all run exactly as for Kawe or Dodoma. Hide or show it in Admin → Stays
(`Shown on site`), or set `Bookable` to 0 once you're done testing.

## Pricing, photos and rules

- **Long-stay discounts** live in `public/pricing.js` (3+ nights 5%, 7+ nights 10%, 14+ nights 15%; more than 29 nights → "WhatsApp for a monthly rate").
  The server and the homepage calculator use the same file, so the price a guest sees is the price they pay.
- **Photos** go in `public/img/<stay>/` and are listed in `server/db.js` (`photos`). Kawe has two; Dodoma falls back to its illustration until photos are added.
- **House rules** (no smoking, no parties, registered guests only) must be ticked before paying and are repeated in the access email.
- **Support number**: `SUPPORT_PHONE` (default +255 693 758 590) appears in the footer, the floating WhatsApp button, the stay page, the confirmation and the emails.

## Offers ("Make an offer")

On a stay page, after picking dates, a guest can propose a lower nightly price (from 50% of the listed price, at most 3 offers a day).
It lands in **Admin → Offers** (and in `HOST_EMAIL`, if set). Accept, counter or decline; the guest is emailed a link to book at
the agreed price, valid for 48 hours. Dates are only held once they book and pay, and each offer can be used for one booking.

## Policies

Cancellation, privacy and damage pages live at `#/policies/cancellation`, `#/policies/privacy` and `#/policies/damage`.
Edit the wording and numbers in `public/policies.js`. Guests agree to them at checkout. The daily cron deletes ID photos 90 days
after check-out (7 days for unpaid bookings), as the privacy notice promises.

## English and Kiswahili

The site, policies, downloadable confirmation, error messages and guest emails come in both languages. Phones set to Swahili start in Kiswahili; the **SW / EN** button in the header (and the footer links) switches, and the choice is remembered. Each booking and offer stores the guest's language, so their emails follow it. Host emails and `/admin` stay in English.

- Site text sits side by side in the code as `L('English', 'Kiswahili')` (`public/app.js`, `public/i18n.js`); policies are in `public/policies.js` (`POLICIES_SW`); server error messages in `server/i18n.js`.
- Each stay's tagline, description and check-in instructions have Kiswahili fields in `/admin → Stays & access`. Leave one blank to show the English.

## Map pin

Each stay can show a public map of the building (Admin → Stays → latitude/longitude; blank = no map). The private Google Maps
link is sent with the access details after payment.

## Link previews (WhatsApp, Facebook, X)

Share the landing page (`/`) or a stay as `/stay/kawe`, `/stay/dodoma`. Those links carry a 1200×630 preview image from
`public/og/`, then open the stay. To redesign or update the images (e.g. when Dodoma photos arrive), edit
`scripts/og/template.html` / `scripts/make-og.mjs` and run `node scripts/make-og.mjs` (needs Google Chrome).

## Admin (`/admin`)
- Revenue, paid bookings, nights sold, and IDs waiting for review.
- Bookings: view ID and selfie, approve or reject KYC, resend access details, set a per-booking door code, cancel (which frees the dates).
- Stays & access: prices, descriptions, and the private details (address, door code, Wi-Fi, check-in notes, host phone).
- Emails: everything sent or logged.

## Deploy on Vercel
1. Import `0xMgwan/heritagia` in Vercel. `vercel.json` handles the rest: static site from `public/`, the API as one Function (`api/index.js`), and a daily cron.
2. **Storage → Create → Neon Postgres**, region **AWS Europe (Frankfurt)** to match the app (`fra1` in `vercel.json`), and connect it to the project (this sets `DATABASE_URL`). Tables and the two stays are created on the first request.
3. Add the environment variables from `.env.example`: `ADMIN_KEY`, `SITE_URL`, `CRON_SECRET`, `NTZS_API_KEY`, `NTZS_WEBHOOK_SECRET`, and optionally `RESEND_API_KEY`, `EMAIL_FROM`, `REQUIRE_KYC_APPROVAL`.
4. In the nTZS dashboard set the webhook to `https://<domain>/api/webhooks/ntzs`.

Without `NTZS_API_KEY`, payments are **off** in production (set `ALLOW_DEMO_PAYMENTS=true` to try the flow with demo payments).

It also runs on any Node host: `npm start` serves the site and the API from `server/local.js`.

## Files
- `server/app.js`: API routes (one request handler, used by Vercel and locally)
- `server/local.js`: local / self-hosted server (static files + API)
- `api/index.js`: Vercel Function entry
- `server/db.js`: Postgres connection, schema and seed data
- `scripts/dev.mjs`, `scripts/dev-db.mjs`: local dev with PGlite
- `server/payments.js`: nTZS and demo payments, webhook verification
- `server/notify.js`: emails (Resend) and access-detail release rules
- `public/`: the site (`app.js`, `art.js` for illustrations and icons, `styles.css`) and the admin pages (`admin.html`, `admin.js`)
