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
    checkinTime: p.checkin_time, checkoutTime: p.checkout_time, notes: p.checkin_notes, notesSw: p.checkin_notes_sw || '',
    hostName: p.host_name, hostPhone: p.host_phone,
  }
}

const fmtDate = (d, lang = 'en') => new Date(d + 'T00:00:00Z').toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const tzs = n => 'TZS ' + n.toLocaleString('en-US')
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const HOUSE_RULES_SW = ['Hakuna kuvuta sigara popote ndani ya apartment', 'Hakuna sherehe wala hafla', 'Wageni waliosajiliwa pekee ndio hulala']
/** Pick the English or Swahili text for a guest message. */
const L = (lang, en, sw) => lang === 'sw' ? sw : en
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`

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
  const a = await accessFor(b), lang = b.lang, sw = lang === 'sw'
  const notes = sw && a.notesSw ? a.notesSw : a.notes, rules = sw ? HOUSE_RULES_SW : HOUSE_RULES
  const rows = [
    [L(lang, 'Stay', 'Malazi'), `${p.name}, ${p.area}`],
    [L(lang, 'Check-in', 'Kuingia'), L(lang, `${fmtDate(b.check_in)} from ${a.checkinTime}`, `${fmtDate(b.check_in, lang)} kuanzia ${a.checkinTime}`)],
    [L(lang, 'Check-out', 'Kutoka'), L(lang, `${fmtDate(b.check_out)} by ${a.checkoutTime}`, `${fmtDate(b.check_out, lang)} kabla ya ${a.checkoutTime}`)],
    [L(lang, 'Address', 'Anwani'), a.address], [L(lang, 'Door code', 'Namba ya siri ya mlango'), a.doorCode],
    [L(lang, 'Wi-Fi network', 'Mtandao wa Wi-Fi'), a.wifiSsid], [L(lang, 'Wi-Fi password', 'Nenosiri la Wi-Fi'), a.wifiPassword],
    [L(lang, 'Support (call or WhatsApp)', 'Msaada (piga simu au WhatsApp)'), SUPPORT_PHONE],
  ]
  const text = L(lang, `Karibu ${b.full_name}!\n\nYour stay is confirmed and paid (${tzs(b.amount_tzs)}). Booking ${b.ref}.\n\n`,
      `Karibu ${b.full_name}!\n\nMalazi yako yamethibitishwa na kulipiwa (${tzs(b.amount_tzs)}). Uhifadhi ${b.ref}.\n\n`) +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') + (a.mapsUrl ? `\n${L(lang, 'Map', 'Ramani')}: ${a.mapsUrl}` : '') +
    `\n\n${notes}\n\n${L(lang, 'House rules', 'Sheria za nyumba')}:\n${rules.map(r => '- ' + r).join('\n')}\n\n` +
    `${L(lang, 'Cancellation policy', 'Sera ya kughairi')}: ${SITE}/#/policies/cancellation\n${L(lang, 'Damage terms', 'Masharti ya uharibifu')}: ${SITE}/#/policies/damage\n\n` +
    `${L(lang, 'View your booking any time', 'Tazama uhifadhi wako wakati wowote')}: ${link}\n${L(lang, `Anything at all, call or WhatsApp ${SUPPORT_PHONE}.`, `Lolote lile, piga simu au WhatsApp ${SUPPORT_PHONE}.`)}\n\nHeritagia`
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:3px solid #141414;border-radius:18px;overflow:hidden">
    <div style="background:#f5b800;padding:18px 22px;border-bottom:3px solid #141414"><b style="font-size:22px;letter-spacing:1px">HERITAGIA</b><br>${L(lang, `Booking ${esc(b.ref)} · paid`, `Uhifadhi ${esc(b.ref)} · umelipiwa`)}</div>
    <div style="padding:20px 22px;background:#fffdf8"><p>${L(lang, `Karibu ${esc(b.full_name)}! Your stay is confirmed.`, `Karibu ${esc(b.full_name)}! Malazi yako yamethibitishwa.`)}</p>
    <table style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#5c574e">${esc(k)}</td><td style="padding:6px 0;font-weight:bold;text-align:right">${esc(v)}</td></tr>`).join('')}</table>
    <p>${esc(notes)}</p><p style="font-size:14px"><b>${L(lang, 'House rules', 'Sheria za nyumba')}:</b> ${rules.map(esc).join(' · ')}</p>
    <p style="font-size:14px">${L(lang, 'Anything at all, call or WhatsApp', 'Lolote lile, piga simu au WhatsApp')} <b>${esc(SUPPORT_PHONE)}</b>.</p><p><a href="${esc(link)}" style="display:inline-block;background:#141414;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:bold">${L(lang, 'View your booking', 'Tazama uhifadhi wako')}</a></p></div></div>`
  await send(ref, b.email, L(lang, `Your Heritagia stay is confirmed — ${b.ref}`, `Malazi yako ya Heritagia yamethibitishwa — ${b.ref}`), text, html)
}

async function sendPaidAwaitingReview(ref) {
  const { b, p, link } = await load(ref), lang = b.lang
  const text = L(lang,
    `Hi ${b.full_name},\n\nWe've received your payment of ${tzs(b.amount_tzs)} for ${p.name} (${fmtDate(b.check_in)} – ${fmtDate(b.check_out)}). ` +
    `We're verifying your ID now; your door code and Wi-Fi details will follow as soon as that's done.\n\nBooking: ${link}\nQuestions? Call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`,
    `Habari ${b.full_name},\n\nTumepokea malipo yako ya ${tzs(b.amount_tzs)} kwa ${p.name} (${fmtDate(b.check_in, lang)} – ${fmtDate(b.check_out, lang)}). ` +
    `Tunahakiki kitambulisho chako sasa; namba ya siri ya mlango na maelezo ya Wi-Fi yatafuata mara tu tukimaliza.\n\nUhifadhi: ${link}\nMaswali? Piga simu au WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`)
  await send(ref, b.email, L(lang, `Payment received — ${b.ref}`, `Malipo yamepokelewa — ${b.ref}`), text, null)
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
  const p = await offerStay(o), lang = o.lang
  const stayEn = `${p.name}, ${fmtDate(o.check_in)} – ${fmtDate(o.check_out)} (${plural(o.nights, 'night', 'nights')}, ${plural(o.guests, 'guest', 'guests')})`
  const staySw = `${p.name}, ${fmtDate(o.check_in, 'sw')} – ${fmtDate(o.check_out, 'sw')} (usiku ${o.nights}, wageni ${o.guests})`
  await send(o.id, o.email, L(lang, `We got your offer — ${o.id}`, `Tumepokea ofa yako — ${o.id}`), L(lang,
    `Hi ${o.full_name},\n\nThanks for your offer of ${tzs(o.offer_nightly)} a night for ${stayEn}.\n` +
    `We'll reply by email and WhatsApp, usually within a few hours. Your dates aren't held until the offer is accepted and paid.\n\n` +
    `Check its status: ${offerLink(o)}\nQuestions? Call or WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`,
    `Habari ${o.full_name},\n\nAsante kwa ofa yako ya ${tzs(o.offer_nightly)} kwa usiku kwa ${staySw}.\n` +
    `Tutakujibu kwa barua pepe na WhatsApp, kwa kawaida ndani ya saa chache. Tarehe zako hazishikiliwi hadi ofa ikubaliwe na kulipiwa.\n\n` +
    `Angalia hali yake: ${offerLink(o)}\nMaswali? Piga simu au WhatsApp ${SUPPORT_PHONE}.\n\nHeritagia`), null)
  if (HOST_EMAIL) await send(o.id, HOST_EMAIL, `New offer ${o.id}: ${tzs(o.offer_nightly)}/night for ${p.area}`,
    `${o.full_name} offers ${tzs(o.offer_nightly)} a night (site price ${tzs(o.list_nightly)}).\n\n${stayEn}\n` +
    `Total at their price: ${tzs(o.offer_nightly * o.nights)} (site price ${tzs(o.list_nightly * o.nights)})\n\n` +
    `${o.email} · +${o.phone}${o.note ? `\nNote: ${o.note}` : ''}${lang === 'sw' ? '\nGuest reads Kiswahili.' : ''}\n\nAccept, counter or decline in /admin → Offers.`, null)
}

/** The host's answer: accepted / countered (with a link to book at that price) or declined. */
export async function sendOfferDecision(o) {
  const p = await offerStay(o), lang = o.lang, sw = lang === 'sw'
  const until = o.expires_at ? new Date(o.expires_at + 3 * 3600_000).toLocaleString(sw ? 'sw-TZ' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' (EAT)' : ''
  const note = o.admin_note ? `\n\n${L(lang, 'A note from us', 'Ujumbe kutoka kwetu')}: ${o.admin_note}` : ''
  const stay = `${p.name}, ${fmtDate(o.check_in, lang)} – ${fmtDate(o.check_out, lang)}\n${tzs(o.final_nightly)} × ${sw ? `usiku ${o.nights}` : plural(o.nights, 'night', 'nights')} = ${tzs(o.final_nightly * o.nights)}`
  const body = o.status === 'declined'
    ? L(lang,
      `Hi ${o.full_name},\n\nThanks for your offer for ${p.name}. We can't accept ${tzs(o.offer_nightly)} a night for those dates this time.${note}\n\n` +
      `You can still book at the listed price, and stays of 3+ nights get a long-stay discount automatically: ${SITE}/#/stay/${o.property_id}\n\nHeritagia`,
      `Habari ${o.full_name},\n\nAsante kwa ofa yako ya ${p.name}. Safari hii hatuwezi kukubali ${tzs(o.offer_nightly)} kwa usiku kwa tarehe hizo.${note}\n\n` +
      `Bado unaweza kuhifadhi kwa bei iliyoorodheshwa, na kukaa usiku 3 au zaidi hupata punguzo moja kwa moja: ${SITE}/#/stay/${o.property_id}\n\nHeritagia`)
    : L(lang,
      `Hi ${o.full_name},\n\n${o.status === 'accepted' ? 'Good news: your offer is accepted!' : `We can't do ${tzs(o.offer_nightly)}, but we can offer you ${tzs(o.final_nightly)} a night.`}\n\n` +
      `${stay}${note}\n\nBook at this price by ${until}: ${offerLink(o)}\nThe dates are held for you only once you complete the booking and pay.\n\nHeritagia`,
      `Habari ${o.full_name},\n\n${o.status === 'accepted' ? 'Habari njema: ofa yako imekubaliwa!' : `Hatuwezi ${tzs(o.offer_nightly)}, lakini tunaweza kukupa ${tzs(o.final_nightly)} kwa usiku.`}\n\n` +
      `${stay}${note}\n\nHifadhi kwa bei hii kabla ya ${until}: ${offerLink(o)}\nTarehe zinashikiliwa kwa ajili yako pale tu utakapokamilisha uhifadhi na kulipa.\n\nHeritagia`)
  const subject = o.status === 'declined' ? L(lang, `About your offer ${o.id}`, `Kuhusu ofa yako ${o.id}`)
    : o.status === 'accepted' ? L(lang, `Offer accepted — ${p.area}, ${tzs(o.final_nightly)}/night`, `Ofa imekubaliwa — ${p.area}, ${tzs(o.final_nightly)}/usiku`)
    : L(lang, `Our counter-offer — ${p.area}, ${tzs(o.final_nightly)}/night`, `Ofa yetu mbadala — ${p.area}, ${tzs(o.final_nightly)}/usiku`)
  await send(o.id, o.email, subject, body, null)
}
