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
    `\n\n${a.notes}\n\nHouse rules:\n${HOUSE_RULES.map(r => '- ' + r).join('\n')}\n\nCancellation policy: ${SITE}/#/policies/cancellation\nDamage terms: ${SITE}/#/policies/damage\n\nView your booking any time: ${link}\nAnything at all, call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`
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
    `Paid: ${tzs(b.amount_tzs)}${b.offer_id ? ` (agreed offer ${b.offer_id})` : b.discount_pct ? ` (${b.discount_pct}% long-stay discount)` : ''}\n\nGuest: ${b.full_name}\n${b.email} · +${b.phone} · ${b.nationality}` +
    `${b.arrival_note ? `\nArrival: ${b.arrival_note}` : ''}\n\nReview their ID in /admin.`
  await send(ref, HOST_EMAIL, `New booking ${b.ref} — ${p.area}, ${fmtDate(b.check_in)}`, text, null)
}

export async function onBookingPaid(ref) {
  await sql`UPDATE offers SET status = 'booked', booking_ref = ${ref} WHERE id = (SELECT offer_id FROM bookings WHERE ref = ${ref})`
  await sendHostAlert(ref).catch(e => console.error('[host-alert]', e))
  const { b, kyc } = await load(ref)
  if (accessReleased(b, kyc)) await sendAccessDetails(ref)
  else await sendPaidAwaitingReview(ref)
}

// ---------------------------------------------------------------- offers
const offerLink = o => `${SITE}/#/offer/${o.id}?t=${o.token}`
const offerStay = async o => (await sql`SELECT name, area FROM properties WHERE id = ${o.property_id}`)[0]

/** Guest gets a receipt; the host gets the offer to answer. */
export async function sendOfferReceived(o) {
  const p = await offerStay(o)
  const stay = `${p.name}, ${fmtDate(o.check_in)} – ${fmtDate(o.check_out)} (${o.nights} night${o.nights > 1 ? 's' : ''}, ${o.guests} guest${o.guests > 1 ? 's' : ''})`
  await send(o.id, o.email, `We got your offer — ${o.id}`,
    `Hi ${o.full_name},\n\nThanks for your offer of ${tzs(o.offer_nightly)} a night for ${stay}.\n` +
    `We'll reply by email and WhatsApp, usually within a few hours. Your dates aren't held until the offer is accepted and paid.\n\n` +
    `Check its status: ${offerLink(o)}\nQuestions? Call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`, null)
  if (HOST_EMAIL) await send(o.id, HOST_EMAIL, `New offer ${o.id}: ${tzs(o.offer_nightly)}/night for ${p.area}`,
    `${o.full_name} offers ${tzs(o.offer_nightly)} a night (site price ${tzs(o.list_nightly)}).\n\n${stay}\n` +
    `Total at their price: ${tzs(o.offer_nightly * o.nights)} (site price ${tzs(o.list_nightly * o.nights)})\n\n` +
    `${o.email} · +${o.phone}${o.note ? `\nNote: ${o.note}` : ''}\n\nAccept, counter or decline in /admin → Offers.`, null)
}

/** The host's answer: accepted / countered (with a link to book at that price) or declined. */
export async function sendOfferDecision(o) {
  const p = await offerStay(o)
  const until = o.expires_at ? new Date(o.expires_at + 3 * 3600_000).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' (EAT)' : ''
  const note = o.admin_note ? `\n\nA note from us: ${o.admin_note}` : ''
  const body = o.status === 'declined'
    ? `Hi ${o.full_name},\n\nThanks for your offer for ${p.name}. We can't accept ${tzs(o.offer_nightly)} a night for those dates this time.${note}\n\n` +
      `You can still book at the listed price, and stays of 3+ nights get a long-stay discount automatically: ${SITE}/#/stay/${o.property_id}\n\nHeritagia`
    : `Hi ${o.full_name},\n\n${o.status === 'accepted' ? 'Good news: your offer is accepted!' : `We can't do ${tzs(o.offer_nightly)}, but we can offer you ${tzs(o.final_nightly)} a night.`}\n\n` +
      `${p.name}, ${fmtDate(o.check_in)} – ${fmtDate(o.check_out)}\n${tzs(o.final_nightly)} × ${o.nights} night${o.nights > 1 ? 's' : ''} = ${tzs(o.final_nightly * o.nights)}${note}\n\n` +
      `Book at this price by ${until}: ${offerLink(o)}\nThe dates are held for you only once you complete the booking and pay.\n\nHeritagia`
  const subject = o.status === 'declined' ? `About your offer ${o.id}` : o.status === 'accepted' ? `Offer accepted — ${p.area}, ${tzs(o.final_nightly)}/night` : `Our counter-offer — ${p.area}, ${tzs(o.final_nightly)}/night`
  await send(o.id, o.email, subject, body, null)
}
