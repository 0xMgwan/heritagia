# Heritagia

Short-stay rentals in Kawe (Dar es Salaam) and Dodoma. Guests pick dates, enter their details, verify their ID (KYC), and pay by mobile money through **nTZS**. Door code, Wi-Fi and directions are released only once the payment clears.

The visual language follows Ubongo / Bongo Life: paper & ink, hard shadows, condensed caps, tickets and stamps, custom icons, no emoji.

## Run locally
Needs **Node 22.13+** (uses the built-in `node:sqlite`). There are **no dependencies**, so there's nothing to `npm install`.
```bash
cp .env.example .env   # optional
npm run dev            # http://localhost:8080 · admin: /admin (key: dev-admin)
```
With no nTZS key, payments run in **demo mode** and confirm themselves after about 7 seconds. Emails go to the admin **Emails** tab until you set up Resend.

## How a booking flows
1. **Stay page**: a live calendar where booked nights are struck through. The guest picks dates and number of guests.
2. **Details**: name, email, mobile money number and nationality.
3. **KYC**: ID type (NIDA, passport, licence or voter ID), ID number, date of birth (18+), an ID photo and a selfie. Photos are resized in the browser and stored in `data/kyc/`, never publicly served.
4. **Review & pay**: the booking is created and the dates are **held for 30 minutes**. Then `POST /api/v1/deposits` sends a USSD push to the guest's phone.
5. **Confirmation**: the booking page polls every 3 seconds, and the signed `deposit.completed` webhook is the fast path. Once paid, the page shows the door code, Wi-Fi and directions, and the same details are emailed.

Set `REQUIRE_KYC_APPROVAL=true` to hold the access details back until you approve the ID in `/admin`.

## nTZS setup
1. In the nTZS partner dashboard, create an `ntzs_test_` key and put it in `NTZS_API_KEY`.
2. Set the webhook URL to `https://<your-domain>/api/webhooks/ntzs` and copy the secret into `NTZS_WEBHOOK_SECRET`.
3. Test a booking. **/admin → Settle test payments now** calls `/api/v1/testmode/advance`.
4. Switch to the `ntzs_live_` key.

Collections go into the platform wallet with `endUser.reference = <booking ref>`. A booking counts as paid from `fiat_confirmed` onward (the same rule as Ubongo). A payment that arrives after the hold expired still confirms the booking.

## Admin (`/admin`)
- Revenue, paid bookings, nights sold, and IDs waiting for review.
- Bookings: view ID and selfie, approve or reject KYC, resend access details, set a per-booking door code, cancel (which frees the dates).
- Stays & access: prices, descriptions, and the private details (address, door code, Wi-Fi, check-in notes, host phone).
- Emails: everything sent or logged.

## Deploy
SQLite is a file, so the app needs a **persistent disk**: Railway, Render or Fly.io with a volume, or any VPS. Serverless hosts like Vercel are not suitable.
```bash
NODE_ENV=production ADMIN_KEY=... SITE_URL=https://heritagia.co.tz DATA_DIR=/data npm start
```
Back up `DATA_DIR`, which holds both the database and the KYC photos.

## Files
- `server/index.js`: HTTP server, API routes, static files
- `server/db.js`: schema and seed data
- `server/payments.js`: nTZS and demo payments, webhook verification
- `server/notify.js`: emails (Resend) and access-detail release rules
- `public/`: the site (`app.js`, `art.js` for illustrations and icons, `styles.css`) and the admin pages (`admin.html`, `admin.js`)
