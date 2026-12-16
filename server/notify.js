// Guest messages. Sends email through Resend (https://resend.com) when RESEND_API_KEY + EMAIL_FROM are set;
// otherwise every message is kept in the outbox table (visible in /admin) so nothing is lost in dev.
import { sql, SUPPORT_PHONE } from './db.js'

const RESEND_KEY = process.env.RESEND_API_KEY || ''
const FROM = process.env.EMAIL_FROM || ''
const SITE = (process.env.SITE_URL || 'http://localhost:8080').replace(/\/$/, '')
const HOST_EMAIL = process.env.HOST_EMAIL || ''
export const HOUSE_RULES = ['No smoking anywhere in the apartment', 'No parties or events', 'Only registered guests may stay overnight']
export const REQUIRE_KYC_APPROVAL = process.env.REQUIRE_KYC_APPROVAL === 'true'

/** Access details are released only once the stay is paid (and, if configured, the ID is approved). */
export function accessReleased(b, kycStatus) {
  if (b.status !== 'paid') return false
  return REQUIRE_KYC_APPROVAL ? kycStatus === 'approved' : kycStatus !== 'rejected'
}

export async function accessFor(b) {
  const [p] = await sql`SELECT * FROM properties WHERE id = ${b.property_id}`
  return {
    address: p.address, mapsUrl: p.maps_url, doorCode: b.door_code || p.door_code,
    wifiSsid: p.wifi_ssid, wifiPassword: p.wifi_password,
    checkinTime: p.checkin_time, checkoutTime: p.checkout_time, notes: p.checkin_notes,
    hostName: p.host_name, hostPhone: p.host_phone,
  }
}

const fmtDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const tzs = n => 'TZS ' + n.toLocaleString('en-US')
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

async function send(ref, to, subject, text, html) {
  let status = 'logged', error = null
  if (RESEND_KEY && FROM) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${RESEND_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(8_000),
      })
      if (r.ok) status = 'sent'
      else { status = 'failed'; error = `HTTP ${r.status} ${await r.text().catch(() => '')}`.slice(0, 500) }
    } catch (e) { status = 'failed'; error = String(e.message).slice(0, 500) }
  }
  await sql`INSERT INTO outbox (booking_ref, channel, recipient, subject, body, status, error, created_at)
    VALUES (${ref}, 'email', ${to}, ${subject}, ${text}, ${status}, ${error}, ${Date.now()})`
  if (status !== 'sent') console.log(`[email:${status}] to=${to} subject="${subject}"${error ? ' error=' + error : ''}`)
}

async function load(ref) {
  const [b] = await sql`SELECT * FROM bookings WHERE ref = ${ref}`
  const [p] = await sql`SELECT name, area, city FROM properties WHERE id = ${b.property_id}`
  const [k] = await sql`SELECT status FROM kyc WHERE booking_ref = ${ref}`
  return { b, p, kyc: k?.status ?? 'pending', link: `${SITE}/#/booking/${b.ref}?t=${b.token}` }
}

export async function sendAccessDetails(ref) {
  const { b, p, link } = await load(ref)
  const a = await accessFor(b)
  const rows = [
    ['Stay', `${p.name}, ${p.area}`], ['Check-in', `${fmtDate(b.check_in)} from ${a.checkinTime}`], ['Check-out', `${fmtDate(b.check_out)} by ${a.checkoutTime}`],
    ['Address', a.address], ['Door code', a.doorCode], ['Wi-Fi network', a.wifiSsid], ['Wi-Fi password', a.wifiPassword], ['Support (call or WhatsApp)', SUPPORT_PHONE],
  ]
  const text = `Karibu ${b.full_name}!\n\nYour stay is confirmed and paid (${tzs(b.amount_tzs)}). Booking ${b.ref}.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') + (a.mapsUrl ? `\nMap: ${a.mapsUrl}` : '') +
    `\n\n${a.notes}\n\nHouse rules:\n${HOUSE_RULES.map(r => '- ' + r).join('\n')}\n\nView your booking any time: ${link}\nAnything at all, call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:3px solid #141414;border-radius:18px;overflow:hidden">
    <div style="background:#f5b800;padding:18px 22px;border-bottom:3px solid #141414"><b style="font-size:22px;letter-spacing:1px">HERITAGIA</b><br>Booking ${esc(b.ref)} · paid</div>
    <div style="padding:20px 22px;background:#fffdf8"><p>Karibu ${esc(b.full_name)}! Your stay is confirmed.</p>
    <table style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#5c574e">${esc(k)}</td><td style="padding:6px 0;font-weight:bold;text-align:right">${esc(v)}</td></tr>`).join('')}</table>
    <p>${esc(a.notes)}</p><p style="font-size:14px"><b>House rules:</b> ${HOUSE_RULES.map(esc).join(' · ')}</p>
    <p style="font-size:14px">Anything at all, call or WhatsApp <b>${esc(SUPPORT_PHONE)}</b>.</p><p><a href="${esc(link)}" style="display:inline-block;background:#141414;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:bold">View your booking</a></p></div></div>`
  await send(ref, b.email, `Your Heritagia stay is confirmed — ${b.ref}`, text, html)
}

async function sendPaidAwaitingReview(ref) {
  const { b, p, link } = await load(ref)
  const text = `Hi ${b.full_name},\n\nWe've received your payment of ${tzs(b.amount_tzs)} for ${p.name} (${fmtDate(b.check_in)} – ${fmtDate(b.check_out)}). ` +
    `We're verifying your ID now; your door code and Wi-Fi details will follow as soon as that's done.\n\nBooking: ${link}\nQuestions? Call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`
  await send(ref, b.email, `Payment received — ${b.ref}`, text, null)
}

/** Tell the host a stay was just paid (set HOST_EMAIL). */
async function sendHostAlert(ref) {
  if (!HOST_EMAIL) return
  const { b, p } = await load(ref)
  const text = `New paid booking ${b.ref}\n\n${p.name} (${p.area})\n${fmtDate(b.check_in)} → ${fmtDate(b.check_out)} · ${b.nights} night(s) · ${b.guests} guest(s)\n` +
    `Paid: ${tzs(b.amount_tzs)}${b.discount_pct ? ` (${b.discount_pct}% long-stay discount)` : ''}\n\nGuest: ${b.full_name}\n${b.email} · +${b.phone} · ${b.nationality}` +
    `${b.arrival_note ? `\nArrival: ${b.arrival_note}` : ''}\n\nReview their ID in /admin.`
  await send(ref, HOST_EMAIL, `New booking ${b.ref} — ${p.area}, ${fmtDate(b.check_in)}`, text, null)
}

export async function onBookingPaid(ref) {
  await sendHostAlert(ref).catch(e => console.error('[host-alert]', e))
  const { b, kyc } = await load(ref)
  if (accessReleased(b, kyc)) await sendAccessDetails(ref)
  else await sendPaidAwaitingReview(ref)
}
