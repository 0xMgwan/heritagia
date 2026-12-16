// Heritagia API: one Node request handler for /api/*. Vercel runs it as a Function (api/index.js);
// server/local.js wraps it with a static file server for local dev and self-hosting.
import crypto from 'node:crypto'
import fs from 'node:fs'
import { sql, ready, SUPPORT_PHONE } from './db.js'
import { quote, DISCOUNTS, MAX_ONLINE_NIGHTS } from '../public/pricing.js'
import { ApiError, startPayment, refreshBookingPayments, refreshAllPending, verifyNtzsWebhook, onNtzsWebhook, paymentsInfo, normalizePhone, advanceTestMode } from './payments.js'
import { toSwahili } from './i18n.js'
import { accessReleased, accessFor, sendAccessDetails, sendOfferReceived, sendOfferDecision, REQUIRE_KYC_APPROVAL } from './notify.js'

const PROD = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production'
const ADMIN_KEY = process.env.ADMIN_KEY || (PROD ? '' : 'dev-admin')
const CRON_SECRET = process.env.CRON_SECRET || ''
const HOLD_MS = 30 * 60_000
const OFFER_MIN_PCT = 50            // offers below half the listed price are refused outright
const OFFER_VALID_MS = 48 * 3600_000 // an accepted offer must be booked within 48 hours
const ID_KEEP_DAYS = 90             // ID photos are deleted this long after check-out (privacy notice)

// ---------------------------------------------------------------- helpers
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'))
const nightsBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400_000)
/** Today in East Africa Time (UTC+3), as YYYY-MM-DD. */
const todayEAT = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const one = async q => (await q)[0]

const expireHolds = () => sql`UPDATE bookings SET status = 'expired' WHERE status = 'awaiting_payment' AND hold_until < ${Date.now()}
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.booking_ref = bookings.ref AND p.status = 'pending')`

/** Bookings that block dates: paid, or unpaid but still inside their hold window. */
const blockingRanges = (propertyId, exceptRef = '') => sql`SELECT check_in, check_out FROM bookings WHERE property_id = ${propertyId} AND ref != ${exceptRef}
  AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ${Date.now()})) AND check_out >= ${todayEAT()} ORDER BY check_in`

const langOf = body => body?.lang === 'sw' ? 'sw' : 'en'

const AMENITY_LABELS = {
  ac: 'Air conditioning', heater: 'Heater', wifi: 'Fast Wi-Fi', parking: 'Private parking', security: '24/7 security', hot_water: 'Hot water',
  workspace: 'Work desk', linen: 'Fresh linen & towels', kitchen: 'Full kitchen', sitting_room: 'Sitting room', tv: 'Smart TV',
}
const publicProperty = p => ({
  id: p.id, name: p.name, area: p.area, city: p.city, tagline: p.tagline, description: p.description,
  taglineSw: p.tagline_sw || '', descriptionSw: p.description_sw || '',
  bedrooms: p.bedrooms, bathrooms: p.bathrooms, maxGuests: p.max_guests, priceTzs: p.price_tzs, priceUsd: p.price_usd,
  color: p.color, checkinTime: p.checkin_time, checkoutTime: p.checkout_time, photos: p.photos, listed: !!p.listed,
  map: p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null,
  amenities: p.amenities.map(k => ({ key: k, label: AMENITY_LABELS[k] || k })),
})

async function bookingView(ref) {
  const b = await one(sql`SELECT * FROM bookings WHERE ref = ${ref}`)
  const p = await one(sql`SELECT * FROM properties WHERE id = ${b.property_id}`)
  const k = await one(sql`SELECT status FROM kyc WHERE booking_ref = ${b.ref}`)
  const pay = await one(sql`SELECT status, instructions, provider, phone, created_at FROM payments WHERE booking_ref = ${b.ref} ORDER BY created_at DESC LIMIT 1`)
  const kycStatus = k?.status ?? 'missing'
  return {
    ref: b.ref, status: b.status, property: publicProperty(p),
    checkIn: b.check_in, checkOut: b.check_out, nights: b.nights, guests: b.guests, amountTzs: b.amount_tzs,
    nightlyTzs: b.nightly_tzs ?? Math.round(b.amount_tzs / b.nights), discountPct: b.discount_pct, fullTzs: p.price_tzs * b.nights, offer: !!b.offer_id,
    fullName: b.full_name, email: b.email, phone: b.phone, holdUntil: b.hold_until, paidAt: b.paid_at,
    kycStatus, requireKycApproval: REQUIRE_KYC_APPROVAL,
    payment: pay ? { status: pay.status, instructions: pay.instructions, provider: pay.provider, phone: pay.phone, createdAt: pay.created_at } : null,
    access: accessReleased(b, kycStatus) ? await accessFor(b) : null,
  }
}

const safeEqual = (a, b) => { a = String(a ?? ''); b = String(b ?? ''); return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)) }

async function loadBooking(ref, token) {
  const b = await one(sql`SELECT * FROM bookings WHERE ref = ${str(ref, 20).toUpperCase()}`)
  if (!b || !safeEqual(b.token, token)) throw new ApiError(404, 'Booking not found.')
  return b
}

const newRef = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return 'HRT-' + Array.from(crypto.randomBytes(6), x => A[x % A.length]).join('')
}

/** Decode a client-resized JPEG/PNG/WebP data URL, or (for the ID document only) a PDF; max 2 MB. */
function decodeImage(dataUrl, { pdf = false } = {}) {
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
  const isPdf = m?.[1] === 'application/pdf'
  if (!m || (isPdf && !pdf)) throw new ApiError(400, pdf ? 'Please attach your ID as a photo (JPG or PNG) or a PDF.' : 'Please attach a photo (JPG or PNG).')
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length > 2 * 1024 * 1024) throw new ApiError(400, isPdf ? 'That PDF is too large (max 2 MB).' : 'That photo is too large (max 2 MB).')
  if (isPdf && buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ApiError(400, 'That file isn’t a valid PDF.')
  return { buf, type: m[1] }
}

// ---------------------------------------------------------------- routes
const routes = []
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler })

route('GET', '/api/config', () => ({ payments: paymentsInfo(), requireKycApproval: REQUIRE_KYC_APPROVAL, today: todayEAT(), support: SUPPORT_PHONE, discounts: DISCOUNTS, maxNights: MAX_ONLINE_NIGHTS }))

route('GET', '/api/properties', async () =>
  (await sql`SELECT * FROM properties WHERE active = 1 AND listed = 1 ORDER BY sort`).map(publicProperty))

route('GET', '/api/properties/:id', async ({ params }) => {
  const p = await one(sql`SELECT * FROM properties WHERE id = ${params.id} AND active = 1`)
  if (!p) throw new ApiError(404, 'Stay not found.')
  await expireHolds()
  return { ...publicProperty(p), booked: (await blockingRanges(p.id)).map(r => ({ from: r.check_in, to: r.check_out })) }
})

route('POST', '/api/bookings', async ({ body }) => {
  await expireHolds()
  const p = await one(sql`SELECT * FROM properties WHERE id = ${str(body.propertyId, 40)} AND active = 1`)
  if (!p) throw new ApiError(400, 'Choose a stay.')
  const { checkIn, checkOut } = body
  if (!isDate(checkIn) || !isDate(checkOut)) throw new ApiError(400, 'Choose your check-in and check-out dates.')
  if (checkIn < todayEAT()) throw new ApiError(400, 'Check-in cannot be in the past.')
  const nights = nightsBetween(checkIn, checkOut)
  if (nights < 1) throw new ApiError(400, 'Check-out must be after check-in.')
  if (nights > MAX_ONLINE_NIGHTS) throw new ApiError(400, `Online bookings are up to ${MAX_ONLINE_NIGHTS} nights. For a monthly rate, WhatsApp us on ${SUPPORT_PHONE}.`, 'too_long')
  const guests = Math.trunc(Number(body.guests))
  if (!(guests >= 1 && guests <= p.max_guests)) throw new ApiError(400, `This stay sleeps up to ${p.max_guests}.`)

  const fullName = str(body.fullName, 120), email = str(body.email, 160).toLowerCase(), nationality = str(body.nationality, 60)
  if (fullName.length < 3) throw new ApiError(400, 'Enter your full name as it appears on your ID.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ApiError(400, 'Enter a valid email address — your access details are sent there.')
  const phone = normalizePhone(body.phone)
  if (!nationality) throw new ApiError(400, 'Select your nationality.')

  const k = body.kyc || {}
  const idType = str(k.idType, 30), idNumber = str(k.idNumber, 40).toUpperCase(), dob = k.dateOfBirth
  if (!['nida', 'passport', 'driving_licence', 'voter_id'].includes(idType)) throw new ApiError(400, 'Select an ID type.')
  if (idNumber.length < 5) throw new ApiError(400, 'Enter your ID number.')
  if (!isDate(dob) || nightsBetween(dob, todayEAT()) < 18 * 365.25) throw new ApiError(400, 'The lead guest must be 18 or older.')
  if (!k.consent) throw new ApiError(400, 'Please confirm the ID consent.')
  if (!body.rulesAccepted) throw new ApiError(400, 'Please agree to the house rules: no smoking and no parties.')
  const idFront = decodeImage(k.idFront, { pdf: true }), selfie = decodeImage(k.selfie)

  const ref = newRef(), token = crypto.randomBytes(18).toString('base64url'), now = Date.now()
  let q = quote(p.price_tzs, nights), offerId = null
  if (body.offer) {
    // booking at a price the host agreed to: same stay, same dates, still valid
    const o = await loadOffer(body.offer.id, body.offer.token)
    if (!['accepted', 'countered'].includes(o.status)) throw new ApiError(400, 'That offer is not open for booking.')
    if (o.expires_at < now) throw new ApiError(400, `That offer has expired. WhatsApp us on ${SUPPORT_PHONE} and we'll take a look.`, 'offer_expired')
    if (o.property_id !== p.id || o.check_in !== checkIn || o.check_out !== checkOut) throw new ApiError(400, 'The offer is for different dates. Open the link in your offer email.')
    q = { total: o.final_nightly * nights, nightly: o.final_nightly, pct: 0 }
    offerId = o.id
  }
  await sql.begin(async tx => {
    // one booking at a time per stay, so two guests can't take the same nights
    await tx`SELECT pg_advisory_xact_lock(hashtext(${p.id}))`
    if (offerId) {
      const [used] = await tx`SELECT 1 FROM bookings WHERE offer_id = ${offerId} AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ${now})) LIMIT 1`
      if (used) throw new ApiError(409, 'This offer already has a booking in progress. Check your email for the booking link.', 'offer_used')
    }
    const [clash] = await tx`SELECT 1 FROM bookings WHERE property_id = ${p.id} AND check_in < ${checkOut} AND check_out > ${checkIn}
      AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ${now})) LIMIT 1`
    if (clash) throw new ApiError(409, 'Sorry — those dates were just taken. Please pick different dates.', 'dates_taken')
    await tx`INSERT INTO bookings (ref, token, property_id, check_in, check_out, nights, guests, amount_tzs, nightly_tzs, discount_pct, offer_id, full_name, email, phone, nationality, arrival_note, lang, status, hold_until, created_at)
      VALUES (${ref}, ${token}, ${p.id}, ${checkIn}, ${checkOut}, ${nights}, ${guests}, ${q.total}, ${q.nightly}, ${q.pct}, ${offerId}, ${fullName}, ${email}, ${phone}, ${nationality},
        ${str(body.arrivalNote, 500)}, ${langOf(body)}, 'awaiting_payment', ${now + HOLD_MS}, ${now})`
    await tx`INSERT INTO kyc (booking_ref, id_type, id_number, date_of_birth, id_front, id_front_type, selfie, selfie_type, created_at)
      VALUES (${ref}, ${idType}, ${idNumber}, ${dob}, ${idFront.buf}, ${idFront.type}, ${selfie.buf}, ${selfie.type}, ${now})`
  })
  return { ref, token, booking: await bookingView(ref) }
})

// ---- offers: the guest names a nightly price, the host answers in /admin
async function loadOffer(id, token) {
  const o = await one(sql`SELECT * FROM offers WHERE id = ${str(id, 20).toUpperCase()}`)
  if (!o || !safeEqual(o.token, token)) throw new ApiError(404, 'Offer not found.')
  return o
}
const offerView = async o => {
  const p = await one(sql`SELECT * FROM properties WHERE id = ${o.property_id}`)
  const expired = ['accepted', 'countered'].includes(o.status) && o.expires_at < Date.now()
  return {
    id: o.id, status: expired ? 'expired' : o.status, property: publicProperty(p), checkIn: o.check_in, checkOut: o.check_out, nights: o.nights, guests: o.guests,
    listNightly: o.list_nightly, offerNightly: o.offer_nightly, finalNightly: o.final_nightly, expiresAt: o.expires_at, adminNote: o.admin_note,
    fullName: o.full_name, createdAt: o.created_at, bookingRef: o.booking_ref,
  }
}

route('POST', '/api/offers', async ({ body }) => {
  await expireHolds()
  const p = await one(sql`SELECT * FROM properties WHERE id = ${str(body.propertyId, 40)} AND active = 1`)
  if (!p) throw new ApiError(400, 'Choose a stay.')
  const { checkIn, checkOut } = body
  if (!isDate(checkIn) || !isDate(checkOut) || checkIn < todayEAT()) throw new ApiError(400, 'Choose your dates first.')
  const nights = nightsBetween(checkIn, checkOut)
  if (nights < 1 || nights > MAX_ONLINE_NIGHTS) throw new ApiError(400, `Offers are for 1 to ${MAX_ONLINE_NIGHTS} nights. For longer stays, WhatsApp us on ${SUPPORT_PHONE}.`)
  const guests = Math.trunc(Number(body.guests))
  if (!(guests >= 1 && guests <= p.max_guests)) throw new ApiError(400, `This stay sleeps up to ${p.max_guests}.`)
  const list = quote(p.price_tzs, nights).nightly
  const offer = Math.round(Number(body.nightlyTzs) / 100) * 100
  if (!(offer > 0)) throw new ApiError(400, 'Enter the price per night you would like to pay.')
  if (offer >= list) throw new ApiError(400, `That's not below our price of ${list.toLocaleString('en-US')} a night, so you can just book directly.`)
  const floor = Math.ceil(p.price_tzs * OFFER_MIN_PCT / 100 / 1000) * 1000
  if (offer < floor) throw new ApiError(400, `The lowest offer we can consider for this stay is TZS ${floor.toLocaleString('en-US')} a night.`)
  const fullName = str(body.fullName, 120), email = str(body.email, 160).toLowerCase()
  if (fullName.length < 3) throw new ApiError(400, 'Enter your name.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ApiError(400, 'Enter a valid email address so we can reply.')
  const phone = normalizePhone(body.phone)
  const [clash] = await sql`SELECT 1 FROM bookings WHERE property_id = ${p.id} AND check_in < ${checkOut} AND check_out > ${checkIn}
    AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ${Date.now()})) LIMIT 1`
  if (clash) throw new ApiError(409, 'Those dates are already booked. Please pick different dates.', 'dates_taken')
  const recent = await one(sql`SELECT COUNT(*)::int n FROM offers WHERE (email = ${email} OR phone = ${phone}) AND created_at > ${Date.now() - 86400_000}`)
  if (recent.n >= 3) throw new ApiError(429, `You've sent a few offers today. We'll reply to those first, or WhatsApp us on ${SUPPORT_PHONE}.`)

  const id = 'OFR-' + newRef().slice(4), token = crypto.randomBytes(18).toString('base64url')
  await sql`INSERT INTO offers (id, token, property_id, check_in, check_out, nights, guests, list_nightly, offer_nightly, full_name, email, phone, note, lang, created_at)
    VALUES (${id}, ${token}, ${p.id}, ${checkIn}, ${checkOut}, ${nights}, ${guests}, ${list}, ${offer}, ${fullName}, ${email}, ${phone}, ${str(body.note, 500)}, ${langOf(body)}, ${Date.now()})`
  const o = await one(sql`SELECT * FROM offers WHERE id = ${id}`)
  await sendOfferReceived(o).catch(e => console.error('[offer-email]', e))
  return { id, token, offer: await offerView(o) }
})

route('GET', '/api/offers/:id', async ({ params, query }) => offerView(await loadOffer(params.id, query.get('t'))))

route('GET', '/api/bookings/:ref', async ({ params, query }) => {
  const b = await loadBooking(params.ref, query.get('t'))
  if (b.status !== 'paid') await refreshBookingPayments(b.ref)
  await expireHolds()
  return bookingView(b.ref)
})

route('POST', '/api/bookings/:ref/pay', async ({ params, body }) => {
  await expireHolds()
  const b = await loadBooking(params.ref, body.token)
  if (b.status === 'paid') throw new ApiError(400, 'This booking is already paid.')
  if (b.status === 'cancelled') throw new ApiError(400, 'This booking was cancelled.')
  if (b.status === 'expired') {
    // dates may still be free: re-hold them if so
    await sql.begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${b.property_id}))`
      const [clash] = await tx`SELECT 1 FROM bookings WHERE property_id = ${b.property_id} AND ref != ${b.ref} AND check_in < ${b.check_out} AND check_out > ${b.check_in}
        AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ${Date.now()})) LIMIT 1`
      if (clash) throw new ApiError(409, 'Your hold expired and those dates were taken. Please start a new booking.', 'dates_taken')
      await tx`UPDATE bookings SET status = 'awaiting_payment', hold_until = ${Date.now() + HOLD_MS} WHERE ref = ${b.ref}`
    })
  }
  await startPayment(await one(sql`SELECT * FROM bookings WHERE ref = ${b.ref}`), body.phone || b.phone)
  return bookingView(b.ref)
})

route('POST', '/api/bookings/find', async ({ body }) => {
  const b = await one(sql`SELECT ref, token FROM bookings WHERE ref = ${str(body.ref, 20).toUpperCase()} AND lower(email) = ${str(body.email, 160).toLowerCase()}`)
  if (!b) throw new ApiError(404, 'No booking matches that reference and email.')
  return { ref: b.ref, token: b.token }
})

/** Delete ID photos we no longer need: 90 days after check-out, or 7 days after an unpaid booking lapsed. */
async function purgeIdPhotos() {
  const cutoff = new Date(Date.parse(todayEAT() + 'T00:00:00Z') - ID_KEEP_DAYS * 86400_000).toISOString().slice(0, 10)
  const rows = await sql`UPDATE kyc SET id_front = NULL, selfie = NULL, purged_at = ${Date.now()} FROM bookings b
    WHERE b.ref = kyc.booking_ref AND kyc.purged_at IS NULL
      AND ((b.status = 'paid' AND b.check_out < ${cutoff}) OR (b.status IN ('expired', 'cancelled') AND b.created_at < ${Date.now() - 7 * 86400_000}))
    RETURNING kyc.booking_ref`
  return rows.length
}

// Vercel Cron (see vercel.json) — also safe to call by hand with the secret.
route('GET', '/api/cron/sweep', async ({ req }) => {
  if (!CRON_SECRET || !safeEqual(req.headers.authorization, `Bearer ${CRON_SECRET}`)) throw new ApiError(401, 'Unauthorized')
  await refreshAllPending(); await expireHolds()
  return { ok: true, idPhotosDeleted: await purgeIdPhotos() }
})

// ---- admin (header x-admin-key)
const admin = h => ctx => {
  if (!ADMIN_KEY || !safeEqual(ctx.req.headers['x-admin-key'], ADMIN_KEY)) throw new ApiError(401, 'Wrong admin key.')
  return h(ctx)
}

route('GET', '/api/admin/overview', admin(async () => {
  await expireHolds()
  const bookings = (await sql`SELECT b.*, p.name property_name, k.status kyc_status, k.id_type, k.id_number, k.date_of_birth,
      (SELECT status FROM payments WHERE booking_ref = b.ref ORDER BY created_at DESC LIMIT 1) pay_status,
      (SELECT provider_status FROM payments WHERE booking_ref = b.ref ORDER BY created_at DESC LIMIT 1) pay_raw
    FROM bookings b JOIN properties p ON p.id = b.property_id LEFT JOIN kyc k ON k.booking_ref = b.ref
    ORDER BY b.created_at DESC LIMIT 300`).map(({ token, ...r }) => r)
  const stats = await one(sql`SELECT COUNT(*) FILTER (WHERE status='paid')::int paid, COALESCE(SUM(amount_tzs) FILTER (WHERE status='paid'),0)::bigint revenue,
    COUNT(*) FILTER (WHERE status='awaiting_payment')::int awaiting, COALESCE(SUM(nights) FILTER (WHERE status='paid'),0)::int nights FROM bookings`)
  const pk = await one(sql`SELECT COUNT(*)::int n FROM kyc k JOIN bookings b ON b.ref = k.booking_ref WHERE k.status = 'pending' AND b.status = 'paid'`)
  return {
    stats: { ...stats, pendingKyc: pk.n, pendingOffers: (await one(sql`SELECT COUNT(*)::int n FROM offers WHERE status = 'pending'`)).n }, bookings,
    properties: await sql`SELECT * FROM properties ORDER BY sort`,
    outbox: await sql`SELECT * FROM outbox ORDER BY id DESC LIMIT 50`,
    offers: (await sql`SELECT o.*, p.name property_name, p.area, p.price_tzs FROM offers o JOIN properties p ON p.id = o.property_id ORDER BY o.created_at DESC LIMIT 200`)
      .map(({ token, ...o }) => ({ ...o, expired: ['accepted', 'countered'].includes(o.status) && o.expires_at < Date.now() })),
    payments: paymentsInfo(), requireKycApproval: REQUIRE_KYC_APPROVAL,
  }
}))

route('GET', '/api/admin/kyc/:ref/:which', admin(async ({ params, res }) => {
  const k = await one(sql`SELECT id_front, id_front_type, selfie, selfie_type FROM kyc WHERE booking_ref = ${params.ref}`)
  const img = k && (params.which === 'id' ? [k.id_front, k.id_front_type] : params.which === 'selfie' ? [k.selfie, k.selfie_type] : null)
  if (!img || !img[0]) throw new ApiError(404, 'Not found (ID photos are deleted 90 days after the stay)')
  res.writeHead(200, { 'content-type': img[1], 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', ...(img[1] === 'application/pdf' ? { 'content-disposition': `inline; filename="ID-${params.ref}.pdf"` } : {}) })
  res.end(img[0])
}))

route('POST', '/api/admin/bookings/:ref/kyc', admin(async ({ params, body }) => {
  const status = body.status
  if (!['approved', 'rejected', 'pending'].includes(status)) throw new ApiError(400, 'Bad status')
  const before = await one(sql`SELECT status FROM kyc WHERE booking_ref = ${params.ref}`)
  if (!before) throw new ApiError(404, 'No KYC for that booking')
  await sql`UPDATE kyc SET status = ${status}, reviewed_at = ${Date.now()} WHERE booking_ref = ${params.ref}`
  const b = await one(sql`SELECT * FROM bookings WHERE ref = ${params.ref}`)
  // a paid guest whose details were held back for review gets them now
  if (REQUIRE_KYC_APPROVAL && status === 'approved' && before.status !== 'approved' && b.status === 'paid') await sendAccessDetails(b.ref)
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/cancel', admin(async ({ params }) => {
  const r = await one(sql`UPDATE bookings SET status = 'cancelled' WHERE ref = ${params.ref} AND status != 'cancelled' RETURNING ref`)
  if (!r) throw new ApiError(404, 'Booking not found or already cancelled')
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/resend', admin(async ({ params }) => {
  const b = await one(sql`SELECT * FROM bookings WHERE ref = ${params.ref}`)
  if (!b || b.status !== 'paid') throw new ApiError(400, 'Only paid bookings can be resent.')
  await sendAccessDetails(b.ref)
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/door-code', admin(async ({ params, body }) => {
  await sql`UPDATE bookings SET door_code = ${str(body.doorCode, 20) || null} WHERE ref = ${params.ref}`
  return { ok: true }
}))

const EDITABLE = ['listed', 'name', 'area', 'city', 'tagline', 'description', 'tagline_sw', 'description_sw', 'checkin_notes_sw', 'bedrooms', 'bathrooms', 'max_guests', 'price_tzs', 'price_usd', 'active',
  'lat', 'lng', 'address', 'maps_url', 'door_code', 'wifi_ssid', 'wifi_password', 'checkin_time', 'checkout_time', 'checkin_notes', 'host_name', 'host_phone']
const NUMERIC = new Set(['listed', 'bedrooms', 'bathrooms', 'max_guests', 'price_tzs', 'price_usd', 'active'])
route('PUT', '/api/admin/properties/:id', admin(async ({ params, body }) => {
  const patch = {}
  for (const k of EDITABLE) if (k in body) {
    if (k === 'lat' || k === 'lng') { // blank clears the map pin
      const v = String(body[k] ?? '').trim() === '' ? null : Number(body[k])
      if (v !== null && !(Math.abs(v) <= 180)) throw new ApiError(400, `Bad value for ${k}`)
      patch[k] = v; continue
    }
    const v = NUMERIC.has(k) ? Math.trunc(Number(body[k])) : str(body[k], 2000)
    if (NUMERIC.has(k) && !(v >= 0)) throw new ApiError(400, `Bad value for ${k}`)
    patch[k] = v
  }
  if (!Object.keys(patch).length) throw new ApiError(400, 'Nothing to update')
  const r = await one(sql`UPDATE properties SET ${sql(patch)} WHERE id = ${params.id} RETURNING id`)
  if (!r) throw new ApiError(404, 'Property not found')
  return { ok: true }
}))

route('POST', '/api/admin/offers/:id', admin(async ({ params, body }) => {
  const o = await one(sql`SELECT * FROM offers WHERE id = ${params.id}`)
  if (!o) throw new ApiError(404, 'Offer not found')
  if (o.status === 'booked') throw new ApiError(400, 'This offer was already booked and paid.')
  const action = body.action, note = str(body.note, 500), now = Date.now()
  let status, final = null
  if (action === 'accept') { status = 'accepted'; final = o.offer_nightly }
  else if (action === 'counter') {
    final = Math.round(Number(body.nightlyTzs) / 100) * 100; status = 'countered'
    if (!(final > 0)) throw new ApiError(400, 'Enter your counter price per night.')
  } else if (action === 'decline') status = 'declined'
  else throw new ApiError(400, 'Unknown action')
  await sql`UPDATE offers SET status = ${status}, final_nightly = ${final}, admin_note = ${note}, decided_at = ${now},
    expires_at = ${status === 'declined' ? null : now + OFFER_VALID_MS} WHERE id = ${o.id}`
  await sendOfferDecision(await one(sql`SELECT * FROM offers WHERE id = ${o.id}`))
  return { ok: true }
}))

route('POST', '/api/admin/testmode/advance', admin(() => advanceTestMode()))

// ---------------------------------------------------------------- plumbing
const SECURITY_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY' }

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = []
    req.on('data', c => { size += c.length; if (size > limit) { reject(new ApiError(413, 'Request too large')); req.destroy() } else chunks.push(c) })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS })
  res.end(JSON.stringify(data))
}

// ---------------------------------------------------------------- share pages
// /stay/<id> is the shareable link for a stay: the page with that stay's title, description and
// preview image (WhatsApp, Facebook and X don't see #/ routes), which then opens #/stay/<id>.
let indexHtml = null
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
async function sharePage(req, res, id) {
  indexHtml ??= fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  const base = (process.env.SITE_URL || `https://${req.headers['x-forwarded-host'] || req.headers.host}`).replace(/\/$/, '')
  const p = await one(sql`SELECT * FROM properties WHERE id = ${id} AND active = 1`)
  if (!p) { res.writeHead(302, { location: '/' }); return res.end() }
  const og = fs.existsSync(new URL(`../public/og/${p.id}.jpg`, import.meta.url)) ? `${base}/og/${p.id}.jpg` : `${base}/og/home.jpg`
  const title = `${p.name.includes(p.area) ? p.name : `${p.name}, ${p.area}`} — TZS ${Number(p.price_tzs).toLocaleString('en-US')} a night | Heritagia`
  const desc = `${p.bedrooms}-bedroom serviced apartment in ${p.area}, ${p.city}. ${p.tagline} Book online, pay by mobile money, get your door code instantly.`
  const tags = [['og:type', 'website'], ['og:site_name', 'Heritagia'], ['og:title', title], ['og:description', desc], ['og:url', `${base}/stay/${p.id}`],
    ['og:image', og], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:alt', `${p.name} in ${p.area}`]]
    .map(([k, v]) => `<meta property="${k}" content="${attr(v)}" />`).join('\n  ') + '\n  <meta name="twitter:card" content="summary_large_image" />'
  const html = indexHtml.replace(/<!--og-->[\s\S]*?<!--\/og-->/, tags)
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${attr(desc)}"`)
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' })
  res.end(html)
}

/** Handles /api/* requests (and /stay/<id> share pages). */
export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x')
  try {
    await ready()
    const share = /^\/stay\/([\w-]+)\/?$/.exec(url.pathname)
    if (share && req.method === 'GET') return await sharePage(req, res, share[1])
    if (url.pathname === '/api/webhooks/ntzs' && req.method === 'POST') {
      const raw = await readBody(req, 100_000)
      if (!verifyNtzsWebhook(raw, req.headers['x-webhook-signature'], req.headers['x-webhook-timestamp'])) return sendJson(res, 400, { error: 'invalid signature' })
      await onNtzsWebhook(JSON.parse(raw))
      return sendJson(res, 200, { received: true })
    }
    for (const r of routes) {
      const m = r.method === req.method && r.re.exec(url.pathname)
      if (!m) continue
      let body = {}
      if (req.method === 'POST' || req.method === 'PUT') {
        const raw = await readBody(req, 4 * 1024 * 1024) // Vercel caps request bodies at 4.5 MB
        try { body = raw ? JSON.parse(raw) : {} } catch { throw new ApiError(400, 'Invalid JSON') }
      }
      const out = await r.handler({ req, res, params: m.groups || {}, query: url.searchParams, body })
      if (out !== undefined && !res.headersSent) sendJson(res, 200, out)
      return
    }
    sendJson(res, 404, { error: 'Not found' })
  } catch (e) {
    const sw = req.headers['x-lang'] === 'sw'
    if (e instanceof ApiError) return sendJson(res, e.status, { error: sw ? toSwahili(e.message) : e.message, code: e.code })
    console.error(e)
    if (!res.headersSent) sendJson(res, 500, { error: sw ? 'Hitilafu imetokea. Tafadhali jaribu tena.' : 'Something went wrong. Please try again.' })
  }
}
