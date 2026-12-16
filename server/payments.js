// Payments through nTZS mobile-money collections (platform wallet).
//   POST /api/v1/deposits        -> starts a USSD push on the guest's phone
//   GET  /api/v1/deposits/{id}   -> status (polling fallback)
//   webhook deposit.completed    -> signed with HMAC-SHA256 over `${timestamp}.${rawBody}`
// With no NTZS_API_KEY a demo provider auto-confirms (never in production unless ALLOW_DEMO_PAYMENTS=true).
import crypto from 'node:crypto'
import { sql } from './db.js'
import { onBookingPaid } from './notify.js'

export class ApiError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code }
}

const NTZS_BASE = (process.env.NTZS_BASE_URL || 'https://www.ntzs.co.tz').replace(/\/$/, '')
const NTZS_KEY = process.env.NTZS_API_KEY || ''
const NTZS_WEBHOOK_SECRET = process.env.NTZS_WEBHOOK_SECRET || ''
const PROD = process.env.NODE_ENV === 'production'

// Statuses after the mobile-money payment has been received. `minted` is nTZS's terminal success;
// everything from fiat_confirmed on means the guest's money has arrived, so the stay is paid.
const PAID = new Set(['fiat_confirmed', 'bank_approved', 'platform_approved', 'mint_pending', 'mint_requires_safe', 'mint_processing', 'minted', 'mint_failed'])
const FAILED = new Set(['kyc_rejected', 'rejected', 'cancelled'])
const mapStatus = s => PAID.has(s) ? 'paid' : FAILED.has(s) ? 'failed' : 'pending'

async function ntzsFetch(p, init = {}) {
  const res = await fetch(NTZS_BASE + p, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${NTZS_KEY}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(20_000),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const code = body.code || body.error || `http_${res.status}`
    console.warn('[ntzs]', res.status, code, body.message || '')
    const msg = {
      invalid_phone: 'That phone number was not accepted. Use a Tanzanian mobile money number.',
      kyb_required: 'Online payments are temporarily limited. Please contact us to complete your booking.',
      rate_limited: 'Too many attempts. Please wait a moment and try again.',
      initiation_failed: 'Your mobile money provider declined the request. Check the number and balance, then try again.',
    }[code] || 'We could not start the payment. Please try again.'
    throw new ApiError(res.status >= 500 ? 502 : 400, msg, code)
  }
  return body
}

const ntzs = {
  id: 'ntzs',
  livemode: NTZS_KEY.startsWith('ntzs_live_'),
  async create({ amountTzs, phone, bookingRef, name }) {
    const body = await ntzsFetch('/api/v1/deposits', {
      method: 'POST',
      body: JSON.stringify({
        amountTzs, paymentMethod: 'mobile_money', phoneNumber: phone,
        endUser: { reference: bookingRef, name: name.slice(0, 120), phone },
      }),
    })
    const ins = typeof body.instructions === 'string' ? body.instructions : body.instructions?.note
    return { ref: String(body.id), status: body.status, instructions: ins || 'Check your phone for the mobile money prompt and enter your PIN.' }
  },
  async check(ref) {
    const body = await ntzsFetch(`/api/v1/deposits/${encodeURIComponent(ref)}`)
    return { status: mapStatus(body.status), raw: body.status }
  },
}

const demo = {
  id: 'demo', livemode: false,
  async create() { return { ref: `demo_${Date.now().toString(36)}`, status: 'submitted', instructions: 'Demo mode: no real money moves. This payment confirms itself in a few seconds.' } },
  async check(ref) { const done = Date.now() - parseInt(ref.slice(5), 36) > 7000; return { status: done ? 'paid' : 'pending', raw: done ? 'minted' : 'submitted' } },
}

const demoAllowed = process.env.ALLOW_DEMO_PAYMENTS ? process.env.ALLOW_DEMO_PAYMENTS === 'true' : !PROD
export const provider = NTZS_KEY ? ntzs : demoAllowed ? demo : null
const providers = { ntzs, demo }
export const paymentsInfo = () => ({ enabled: !!provider, provider: provider?.id ?? null, livemode: provider?.livemode ?? false })

export function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '')
  const n = d.startsWith('255') ? d : d.startsWith('0') ? '255' + d.slice(1) : d.length === 9 ? '255' + d : d
  if (!/^255[67]\d{8}$/.test(n)) throw new ApiError(400, 'Enter a Tanzanian mobile money number, e.g. 0712 345 678.', 'invalid_phone')
  return n
}

/** Move a payment to paid/failed exactly once. The first transition to paid confirms the booking. */
export async function applyStatus(paymentId, status, raw) {
  if (status === 'pending') {
    if (raw) await sql`UPDATE payments SET provider_status = ${raw} WHERE id = ${paymentId} AND status = 'pending'`
    return
  }
  const paidRef = await sql.begin(async tx => {
    const now = Date.now()
    const [r] = await tx`UPDATE payments SET status = ${status}, provider_status = COALESCE(${raw ?? null}, provider_status), paid_at = ${status === 'paid' ? now : null}
      WHERE id = ${paymentId} AND status = 'pending' RETURNING booking_ref`
    if (!r || status !== 'paid') return null
    // Money arrived: confirm the booking even if the hold lapsed (a guest who paid is never dropped).
    const [b] = await tx`UPDATE bookings SET status = 'paid', paid_at = ${now} WHERE ref = ${r.booking_ref} AND status IN ('awaiting_payment','expired') RETURNING ref`
    return b?.ref ?? null
  })
  // awaited: on Vercel the function may stop as soon as the response is sent
  if (paidRef) await onBookingPaid(paidRef).catch(e => console.error('[notify]', e))
}

export async function startPayment(booking, phoneRaw) {
  if (!provider) throw new ApiError(503, 'Online payments are not switched on yet.', 'payments_off')
  const phone = normalizePhone(phoneRaw)
  const [open] = await sql`SELECT id FROM payments WHERE booking_ref = ${booking.ref} AND status = 'pending' AND created_at > ${Date.now() - 90_000}`
  if (open) throw new ApiError(409, 'A payment request was just sent to your phone. Approve it, or wait a minute before trying again.', 'payment_in_flight')
  const r = await provider.create({ amountTzs: booking.amount_tzs, phone, bookingRef: booking.ref, name: booking.full_name })
  const id = 'pay_' + crypto.randomBytes(9).toString('base64url')
  await sql`INSERT INTO payments (id, booking_ref, provider, provider_ref, amount_tzs, phone, status, provider_status, instructions, created_at)
    VALUES (${id}, ${booking.ref}, ${provider.id}, ${r.ref}, ${booking.amount_tzs}, ${phone}, 'pending', ${r.status ?? null}, ${r.instructions}, ${Date.now()})`
  // keep the dates held while the guest approves on their phone
  await sql`UPDATE bookings SET hold_until = GREATEST(hold_until, ${Date.now() + 20 * 60_000}) WHERE ref = ${booking.ref}`
  return { id, status: 'pending', instructions: r.instructions, provider: provider.id, livemode: provider.livemode }
}

/** Poll the provider for any pending payment on this booking. */
export async function refreshBookingPayments(ref) {
  const pending = await sql`SELECT * FROM payments WHERE booking_ref = ${ref} AND status = 'pending'`
  for (const p of pending) {
    if (Date.now() - p.created_at > 45 * 60_000) { await applyStatus(p.id, 'failed', 'timeout'); continue }
    const r = await providers[p.provider].check(p.provider_ref).catch(e => { console.warn('[poll]', e.message); return null })
    if (r) await applyStatus(p.id, r.status, r.raw)
  }
}

/** Poll every in-flight payment (cron / local sweep). */
export async function refreshAllPending() {
  const refs = await sql`SELECT DISTINCT booking_ref FROM payments WHERE status = 'pending'`
  for (const { booking_ref } of refs) await refreshBookingPayments(booking_ref)
}

/** HMAC-SHA256 over `${timestamp}.${rawBody}`, hex. Rejects deliveries older than 5 minutes. */
export function verifyNtzsWebhook(rawBody, signature, timestamp) {
  if (!NTZS_WEBHOOK_SECRET || !signature || !timestamp) return false
  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  const ms = ts < 1e12 ? ts * 1000 : ts
  if (Math.abs(Date.now() - ms) > 5 * 60_000) return false
  const expected = crypto.createHmac('sha256', NTZS_WEBHOOK_SECRET).update(`${timestamp}.${rawBody}`).digest('hex')
  const a = Buffer.from(expected), b = Buffer.from(String(signature).replace(/^sha256=/, ''))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function onNtzsWebhook(evt) {
  if (evt?.event !== 'deposit.completed') return
  const depositId = evt.data?.depositId
  const [pay] = depositId ? await sql`SELECT id FROM payments WHERE provider = 'ntzs' AND provider_ref = ${String(depositId)}` : []
  if (pay) await applyStatus(pay.id, 'paid', 'minted')
  else console.warn('[webhook] unknown deposit', depositId)
}

/** Test keys only: ask nTZS to settle pending sandbox transactions now. */
export async function advanceTestMode() {
  if (provider?.id !== 'ntzs' || provider.livemode) throw new ApiError(400, 'Only available with an ntzs_test_ key.')
  return ntzsFetch('/api/v1/testmode/advance', { method: 'POST', body: '{}' })
}
