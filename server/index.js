// Heritagia — zero-dependency server (Node >= 22.13): static site + JSON API + SQLite.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { db, tx, KYC_DIR } from './db.js'
import { ApiError, startPayment, refreshBookingPayments, verifyNtzsWebhook, onNtzsWebhook, paymentsInfo, normalizePhone, advanceTestMode } from './payments.js'
import { accessReleased, accessFor, sendAccessDetails, REQUIRE_KYC_APPROVAL } from './notify.js'

const PORT = Number(process.env.PORT || 8080)
const PROD = process.env.NODE_ENV === 'production'
const ADMIN_KEY = process.env.ADMIN_KEY || (PROD ? '' : 'dev-admin')
const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')
const HOLD_MS = 30 * 60_000
const MAX_NIGHTS = 60

if (PROD && !ADMIN_KEY) console.warn('[warn] ADMIN_KEY is not set: /admin is disabled')

// ---------------------------------------------------------------- helpers
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'))
const dayMs = 86400_000
const nightsBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / dayMs)
/** Today in East Africa Time (UTC+3), as YYYY-MM-DD. */
const todayEAT = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)

function expireHolds() {
  db.prepare(`UPDATE bookings SET status = 'expired' WHERE status = 'awaiting_payment' AND hold_until < ?
    AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.booking_ref = bookings.ref AND p.status = 'pending')`).run(Date.now())
}

/** Bookings that block dates: paid, or unpaid but still inside their hold window. */
function blockingRanges(propertyId, exceptRef = '') {
  return db.prepare(`SELECT check_in, check_out FROM bookings WHERE property_id = ? AND ref != ?
    AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ?)) AND check_out >= ? ORDER BY check_in`)
    .all(propertyId, exceptRef, Date.now(), todayEAT())
}

const AMENITY_LABELS = {
  ac: 'Air conditioning', heater: 'Heater', wifi: 'Fast Wi-Fi', parking: 'Private parking', security: '24/7 security', hot_water: 'Hot water',
  workspace: 'Work desk', linen: 'Fresh linen & towels', kitchen: 'Full kitchen', sitting_room: 'Sitting room', tv: 'Smart TV',
}
const publicProperty = p => ({
  id: p.id, name: p.name, area: p.area, city: p.city, tagline: p.tagline, description: p.description,
  bedrooms: p.bedrooms, bathrooms: p.bathrooms, maxGuests: p.max_guests, priceTzs: p.price_tzs, priceUsd: p.price_usd,
  color: p.color, checkinTime: p.checkin_time, checkoutTime: p.checkout_time,
  amenities: JSON.parse(p.amenities).map(k => ({ key: k, label: AMENITY_LABELS[k] || k })),
})

function bookingView(b) {
  const p = db.prepare('SELECT * FROM properties WHERE id = ?').get(b.property_id)
  const k = db.prepare('SELECT status FROM kyc WHERE booking_ref = ?').get(b.ref)
  const pay = db.prepare('SELECT status, instructions, provider, provider_status, phone, created_at FROM payments WHERE booking_ref = ? ORDER BY created_at DESC LIMIT 1').get(b.ref)
  const kycStatus = k?.status ?? 'missing'
  const released = accessReleased(b, kycStatus)
  return {
    ref: b.ref, status: b.status, property: publicProperty(p),
    checkIn: b.check_in, checkOut: b.check_out, nights: b.nights, guests: b.guests, amountTzs: b.amount_tzs,
    fullName: b.full_name, email: b.email, phone: b.phone, holdUntil: b.hold_until, paidAt: b.paid_at,
    kycStatus, requireKycApproval: REQUIRE_KYC_APPROVAL,
    payment: pay ? { status: pay.status, instructions: pay.instructions, provider: pay.provider, phone: pay.phone, createdAt: pay.created_at } : null,
    access: released ? accessFor(b) : null,
  }
}

function loadBooking(ref, token) {
  const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(str(ref, 20).toUpperCase())
  if (!b || !token || b.token.length !== String(token).length || !crypto.timingSafeEqual(Buffer.from(b.token), Buffer.from(String(token))))
    throw new ApiError(404, 'Booking not found.')
  return b
}

const newRef = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (;;) {
    const r = 'HRT-' + Array.from(crypto.randomBytes(6), x => A[x % A.length]).join('')
    if (!db.prepare('SELECT 1 FROM bookings WHERE ref = ?').get(r)) return r
  }
}

/** Save a client-resized JPEG/PNG/WebP data URL (max ~3 MB) under data/kyc. */
function saveImage(dataUrl, name) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
  if (!m) throw new ApiError(400, 'Please attach a photo (JPG or PNG).')
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length > 3 * 1024 * 1024) throw new ApiError(400, 'That photo is too large (max 3 MB).')
  const file = `${name}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`
  fs.writeFileSync(path.join(KYC_DIR, file), buf, { mode: 0o600 })
  return file
}

// ---------------------------------------------------------------- API
const routes = []
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler })

route('GET', '/api/config', () => ({ payments: paymentsInfo(), requireKycApproval: REQUIRE_KYC_APPROVAL, today: todayEAT() }))

route('GET', '/api/properties', () =>
  db.prepare('SELECT * FROM properties WHERE active = 1 ORDER BY sort').all().map(publicProperty))

route('GET', '/api/properties/:id', ({ params }) => {
  const p = db.prepare('SELECT * FROM properties WHERE id = ? AND active = 1').get(params.id)
  if (!p) throw new ApiError(404, 'Stay not found.')
  expireHolds()
  return { ...publicProperty(p), booked: blockingRanges(p.id).map(r => ({ from: r.check_in, to: r.check_out })) }
})

route('POST', '/api/bookings', ({ body }) => {
  expireHolds()
  const p = db.prepare('SELECT * FROM properties WHERE id = ? AND active = 1').get(str(body.propertyId, 40))
  if (!p) throw new ApiError(400, 'Choose a stay.')
  const { checkIn, checkOut } = body
  if (!isDate(checkIn) || !isDate(checkOut)) throw new ApiError(400, 'Choose your check-in and check-out dates.')
  if (checkIn < todayEAT()) throw new ApiError(400, 'Check-in cannot be in the past.')
  const nights = nightsBetween(checkIn, checkOut)
  if (nights < 1) throw new ApiError(400, 'Check-out must be after check-in.')
  if (nights > MAX_NIGHTS) throw new ApiError(400, `Online bookings are up to ${MAX_NIGHTS} nights. Contact us for longer stays.`)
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

  const ref = newRef(), token = crypto.randomBytes(18).toString('base64url'), now = Date.now()
  const idFront = saveImage(k.idFront, `${ref}-id-${crypto.randomBytes(4).toString('hex')}`)
  const selfie = saveImage(k.selfie, `${ref}-selfie-${crypto.randomBytes(4).toString('hex')}`)

  tx(() => {
    const clash = db.prepare(`SELECT 1 FROM bookings WHERE property_id = ? AND check_in < ? AND check_out > ?
      AND (status = 'paid' OR (status = 'awaiting_payment' AND hold_until > ?)) LIMIT 1`).get(p.id, checkOut, checkIn, now)
    if (clash) throw new ApiError(409, 'Sorry — those dates were just taken. Please pick different dates.', 'dates_taken')
    db.prepare(`INSERT INTO bookings (ref, token, property_id, check_in, check_out, nights, guests, amount_tzs, full_name, email, phone, nationality, arrival_note, status, hold_until, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, 'awaiting_payment', ?, ?)`)
      .run(ref, token, p.id, checkIn, checkOut, nights, guests, nights * p.price_tzs, fullName, email, phone, nationality, str(body.arrivalNote, 500), now + HOLD_MS, now)
    db.prepare(`INSERT INTO kyc (booking_ref, id_type, id_number, date_of_birth, id_front, selfie, created_at) VALUES (?,?,?,?,?,?,?)`)
      .run(ref, idType, idNumber, dob, idFront, selfie, now)
  })
  return { ref, token, booking: bookingView(db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref)) }
})

route('GET', '/api/bookings/:ref', async ({ params, query }) => {
  const b = loadBooking(params.ref, query.get('t'))
  if (b.status !== 'paid') await refreshBookingPayments(b.ref)
  expireHolds()
  return bookingView(db.prepare('SELECT * FROM bookings WHERE ref = ?').get(b.ref))
})

route('POST', '/api/bookings/:ref/pay', async ({ params, body }) => {
  expireHolds()
  const b = loadBooking(params.ref, body.token)
  if (b.status === 'paid') throw new ApiError(400, 'This booking is already paid.')
  if (b.status === 'cancelled') throw new ApiError(400, 'This booking was cancelled.')
  if (b.status === 'expired') {
    // dates may still be free: re-hold them if so
    const clash = blockingRanges(b.property_id, b.ref).some(r => r.check_in < b.check_out && r.check_out > b.check_in)
    if (clash) throw new ApiError(409, 'Your hold expired and those dates were taken. Please start a new booking.', 'dates_taken')
    db.prepare(`UPDATE bookings SET status = 'awaiting_payment', hold_until = ? WHERE ref = ?`).run(Date.now() + HOLD_MS, b.ref)
  }
  await startPayment(db.prepare('SELECT * FROM bookings WHERE ref = ?').get(b.ref), body.phone || b.phone)
  return bookingView(db.prepare('SELECT * FROM bookings WHERE ref = ?').get(b.ref))
})

route('POST', '/api/bookings/find', ({ body }) => {
  const b = db.prepare('SELECT ref, token FROM bookings WHERE ref = ? AND lower(email) = ?').get(str(body.ref, 20).toUpperCase(), str(body.email, 160).toLowerCase())
  if (!b) throw new ApiError(404, 'No booking matches that reference and email.')
  return { ref: b.ref, token: b.token }
})

// ---- admin (header x-admin-key)
const admin = h => ctx => {
  const k = ctx.req.headers['x-admin-key'] || ''
  if (!ADMIN_KEY || k.length !== ADMIN_KEY.length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(ADMIN_KEY))) throw new ApiError(401, 'Wrong admin key.')
  return h(ctx)
}

route('GET', '/api/admin/overview', admin(() => {
  expireHolds()
  const bookings = db.prepare(`SELECT b.*, p.name property_name, k.status kyc_status, k.id_type, k.id_number, k.date_of_birth,
      (SELECT status FROM payments WHERE booking_ref = b.ref ORDER BY created_at DESC LIMIT 1) pay_status,
      (SELECT provider_status FROM payments WHERE booking_ref = b.ref ORDER BY created_at DESC LIMIT 1) pay_raw
    FROM bookings b JOIN properties p ON p.id = b.property_id LEFT JOIN kyc k ON k.booking_ref = b.ref
    ORDER BY b.created_at DESC LIMIT 300`).all().map(({ token, ...r }) => r)
  const stats = db.prepare(`SELECT COUNT(*) FILTER (WHERE status='paid') paid, COALESCE(SUM(amount_tzs) FILTER (WHERE status='paid'),0) revenue,
    COUNT(*) FILTER (WHERE status='awaiting_payment') awaiting, COALESCE(SUM(nights) FILTER (WHERE status='paid'),0) nights FROM bookings`).get()
  const pendingKyc = db.prepare(`SELECT COUNT(*) n FROM kyc k JOIN bookings b ON b.ref = k.booking_ref WHERE k.status = 'pending' AND b.status = 'paid'`).get().n
  return {
    stats: { ...stats, pendingKyc }, bookings,
    properties: db.prepare('SELECT * FROM properties ORDER BY sort').all(),
    outbox: db.prepare('SELECT * FROM outbox ORDER BY id DESC LIMIT 50').all(),
    payments: paymentsInfo(), requireKycApproval: REQUIRE_KYC_APPROVAL,
  }
}))

route('GET', '/api/admin/kyc/:ref/:which', admin(({ params, res }) => {
  const k = db.prepare('SELECT * FROM kyc WHERE booking_ref = ?').get(params.ref)
  const file = k && (params.which === 'id' ? k.id_front : params.which === 'selfie' ? k.selfie : null)
  if (!file) throw new ApiError(404, 'Not found')
  const ext = path.extname(file).slice(1)
  res.writeHead(200, { 'content-type': `image/${ext === 'jpg' ? 'jpeg' : ext}`, 'cache-control': 'private, no-store' })
  res.end(fs.readFileSync(path.join(KYC_DIR, path.basename(file))))
  return undefined
}))

route('POST', '/api/admin/bookings/:ref/kyc', admin(async ({ params, body }) => {
  const status = body.status
  if (!['approved', 'rejected', 'pending'].includes(status)) throw new ApiError(400, 'Bad status')
  const before = db.prepare('SELECT status FROM kyc WHERE booking_ref = ?').get(params.ref)
  if (!before) throw new ApiError(404, 'No KYC for that booking')
  db.prepare('UPDATE kyc SET status = ?, reviewed_at = ? WHERE booking_ref = ?').run(status, Date.now(), params.ref)
  const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(params.ref)
  // a paid guest whose details were held back for review gets them now
  if (REQUIRE_KYC_APPROVAL && status === 'approved' && before.status !== 'approved' && b.status === 'paid') await sendAccessDetails(b.ref)
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/cancel', admin(({ params }) => {
  const r = db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE ref = ? AND status != 'cancelled' RETURNING ref`).get(params.ref)
  if (!r) throw new ApiError(404, 'Booking not found or already cancelled')
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/resend', admin(async ({ params }) => {
  const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(params.ref)
  if (!b || b.status !== 'paid') throw new ApiError(400, 'Only paid bookings can be resent.')
  await sendAccessDetails(b.ref)
  return { ok: true }
}))

route('POST', '/api/admin/bookings/:ref/door-code', admin(({ params, body }) => {
  const code = str(body.doorCode, 20) || null
  db.prepare('UPDATE bookings SET door_code = ? WHERE ref = ?').run(code, params.ref)
  return { ok: true }
}))

const EDITABLE = ['name', 'area', 'city', 'tagline', 'description', 'bedrooms', 'bathrooms', 'max_guests', 'price_tzs', 'price_usd', 'active',
  'address', 'maps_url', 'door_code', 'wifi_ssid', 'wifi_password', 'checkin_time', 'checkout_time', 'checkin_notes', 'host_name', 'host_phone']
const NUMERIC = new Set(['bedrooms', 'bathrooms', 'max_guests', 'price_tzs', 'price_usd', 'active'])
route('PUT', '/api/admin/properties/:id', admin(({ params, body }) => {
  const sets = [], vals = []
  for (const k of EDITABLE) if (k in body) {
    const v = NUMERIC.has(k) ? Math.trunc(Number(body[k])) : str(body[k], 2000)
    if (NUMERIC.has(k) && !(v >= 0)) throw new ApiError(400, `Bad value for ${k}`)
    sets.push(`${k} = ?`); vals.push(v)
  }
  if (!sets.length) throw new ApiError(400, 'Nothing to update')
  const r = db.prepare(`UPDATE properties SET ${sets.join(', ')} WHERE id = ? RETURNING id`).get(...vals, params.id)
  if (!r) throw new ApiError(404, 'Property not found')
  return { ok: true }
}))

route('POST', '/api/admin/testmode/advance', admin(() => advanceTestMode()))

// ---------------------------------------------------------------- HTTP plumbing
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }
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

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname)
  if (rel === '/' ) rel = '/index.html'
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html'
  const file = path.join(PUBLIC_DIR, path.normalize(rel))
  if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    // SPA fallback
    const idx = path.join(PUBLIC_DIR, 'index.html')
    res.writeHead(200, { 'content-type': MIME['.html'], ...SECURITY_HEADERS }); return fs.createReadStream(idx).pipe(res)
  }
  const ext = path.extname(file)
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.svg' ? 'public, max-age=86400' : 'no-cache', ...SECURITY_HEADERS })
  fs.createReadStream(file).pipe(res)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  try {
    if (url.pathname === '/api/webhooks/ntzs' && req.method === 'POST') {
      const raw = await readBody(req, 100_000)
      if (!verifyNtzsWebhook(raw, req.headers['x-webhook-signature'], req.headers['x-webhook-timestamp'])) return sendJson(res, 400, { error: 'invalid signature' })
      onNtzsWebhook(JSON.parse(raw))
      return sendJson(res, 200, { received: true })
    }
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' })
      return serveStatic(req, res, url.pathname)
    }
    for (const r of routes) {
      const m = r.method === req.method && r.re.exec(url.pathname)
      if (!m) continue
      let body = {}
      if (req.method === 'POST' || req.method === 'PUT') {
        const raw = await readBody(req, 10 * 1024 * 1024)
        try { body = raw ? JSON.parse(raw) : {} } catch { throw new ApiError(400, 'Invalid JSON') }
      }
      const out = await r.handler({ req, res, params: m.groups || {}, query: url.searchParams, body })
      if (out !== undefined) sendJson(res, 200, out)
      return
    }
    sendJson(res, 404, { error: 'Not found' })
  } catch (e) {
    if (e instanceof ApiError) return sendJson(res, e.status, { error: e.message, code: e.code })
    console.error(e)
    if (!res.headersSent) sendJson(res, 500, { error: 'Something went wrong. Please try again.' })
  }
})

// Background: release lapsed holds and poll in-flight payments once a minute (webhook is the fast path).
setInterval(async () => {
  try {
    const refs = db.prepare(`SELECT DISTINCT booking_ref FROM payments WHERE status = 'pending'`).all()
    for (const { booking_ref } of refs) await refreshBookingPayments(booking_ref)
    expireHolds()
  } catch (e) { console.error('[sweep]', e) }
}, 60_000).unref()

server.listen(PORT, () => {
  const p = paymentsInfo()
  console.log(`Heritagia on http://localhost:${PORT}  ·  admin: /admin  ·  payments: ${p.provider ?? 'OFF'}${p.provider === 'ntzs' ? (p.livemode ? ' (LIVE)' : ' (test)') : ''}`)
})
