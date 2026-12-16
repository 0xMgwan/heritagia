// Downloadable booking confirmation (A4), drawn on a canvas in the brand style and saved as PDF or PNG.
// Deliberately leaves out the door code and Wi-Fi password: confirmations get forwarded and shown at gates.

const C = { gold: '#f5b800', red: '#e5452b', green: '#12805c', paper: '#fffdf8', bg: '#f6f1e6', ink: '#141414', mute: '#5c574e', soft: '#e9e2d3', mint: '#7ed6a8' }
const W = 1240, H = 1754, SCALE = 1.5 // drawn in A4 @150dpi units, rendered at 225dpi
const DISPLAY = 'Archivo', BODY = '"Plus Jakarta Sans"'

const tzs = n => 'TZS ' + Number(n).toLocaleString('en-US')
let T = (en, sw) => en, LOC = 'en-GB' // set per document in draw()
const dayLong = s => new Date(s + 'T00:00:00Z').toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const eat = ms => new Date(ms + 3 * 3600_000).toLocaleString(LOC, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' EAT'
const maskPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 9 ? `+${d.slice(0, 3)} ${d.slice(3, 4)}•• ••• ${d.slice(-3)}` : '' }

function setFont(ctx, weight, size, family, condensed = false) {
  ctx.font = `${weight} ${size}px ${family}, sans-serif`
  if ('fontStretch' in ctx) ctx.fontStretch = condensed ? 'condensed' : 'normal'
}
/** Draw text no wider than maxW, shrinking it if needed. */
function fitText(ctx, text, x, y, maxW, { weight = 900, size, family = DISPLAY, condensed = true, color = C.ink, align = 'left', stroke = 0 }) {
  let s = size
  do { setFont(ctx, weight, s, family, condensed) } while (ctx.measureText(text).width > maxW && (s -= 2) > 10)
  ctx.textAlign = align; ctx.fillStyle = color
  if (stroke) { ctx.lineWidth = stroke; ctx.strokeStyle = C.ink; ctx.lineJoin = 'round'; ctx.fillStyle = C.ink; ctx.fillText(text, x + 5, y + 5); ctx.strokeText(text, x, y); ctx.fillStyle = color }
  ctx.fillText(text, x, y)
  return s
}
function wrap(ctx, text, maxW) {
  const lines = []; let line = ''
  for (const w of String(text).split(/\s+/)) {
    const t = line ? line + ' ' + w : w
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w } else line = t
  }
  if (line) lines.push(line)
  return lines
}
function box(ctx, x, y, w, h, r, { fill = C.paper, line = 5, shadow = 0, shadowColor = C.ink } = {}) {
  if (shadow) { ctx.fillStyle = shadowColor; ctx.beginPath(); ctx.roundRect(x + shadow, y + shadow, w, h, r); ctx.fill() }
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill()
  if (line) { ctx.lineWidth = line; ctx.strokeStyle = C.ink; ctx.stroke() }
}
function logo(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 64, size / 64)
  ctx.lineJoin = 'round'; ctx.strokeStyle = C.ink
  ctx.beginPath(); ctx.roundRect(2, 2, 60, 60, 16); ctx.fillStyle = C.gold; ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
  const house = new Path2D('M14 52V30L32 14l18 16v22z'), door = new Path2D('M25 52V40a7 7 0 0 1 14 0v12z')
  ctx.lineWidth = 3.5; ctx.fillStyle = C.paper; ctx.fill(house); ctx.stroke(house); ctx.fillStyle = C.red; ctx.fill(door); ctx.stroke(door)
  ctx.beginPath(); ctx.arc(32, 29, 3.5, 0, Math.PI * 2); ctx.fillStyle = C.green; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke()
  ctx.restore()
}
function barcode(ctx, x, y, w, h, seed) {
  let n = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), cx = x
  ctx.fillStyle = C.ink
  while (cx < x + w) { n = (n * 1103515245 + 12345) >>> 0; const bw = 2 + (n >> 16) % 5, gap = 2 + (n >> 8) % 4; if (cx + bw > x + w) break; ctx.fillRect(cx, y, bw, h); cx += bw + gap }
}

async function draw(b, site) {
  await Promise.all([`900 80px ${DISPLAY}`, `800 30px ${DISPLAY}`, `500 30px ${BODY}`, `700 30px ${BODY}`, `800 30px ${BODY}`].map(f => document.fonts.load(f).catch(() => {})))
  const cv = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: H * SCALE })
  const ctx = cv.getContext('2d'); ctx.scale(SCALE, SCALE); ctx.textBaseline = 'alphabetic'
  const sw = site.lang === 'sw'; T = (en, s) => sw ? s : en; LOC = sw ? 'sw-TZ' : 'en-GB'
  const p = b.property, a = b.access || {}, first = b.fullName.split(' ')[0]

  // paper + dot grid + frame
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(20,20,20,.07)'; for (let gx = 12; gx < W; gx += 24) for (let gy = 12; gy < H; gy += 24) { ctx.beginPath(); ctx.arc(gx, gy, 1.3, 0, 7); ctx.fill() }
  ctx.lineWidth = 10; ctx.strokeStyle = C.ink; ctx.strokeRect(5, 5, W - 10, H - 10)

  // header band
  ctx.fillStyle = C.gold; ctx.fillRect(10, 10, W - 20, 200); ctx.fillStyle = C.ink; ctx.fillRect(10, 210, W - 20, 6)
  logo(ctx, 70, 62, 96)
  fitText(ctx, 'HERITAGIA', 186, 136, 420, { size: 64 })
  fitText(ctx, T('BOOKING CONFIRMATION', 'UTHIBITISHO WA UHIFADHI'), W - 70, 98, 520, { size: 30, weight: 800, condensed: false, align: 'right' })
  fitText(ctx, b.ref, W - 70, 162, 520, { size: 58, align: 'right' })

  // greeting + PAID stamp
  let y = 360
  fitText(ctx, `KARIBU, ${first.toUpperCase()}`, 70, y, 820, { size: 124, color: C.ink })
  ctx.save(); ctx.translate(1030, 290); ctx.rotate(-0.12)
  box(ctx, -120, -62, 240, 112, 14, { fill: 'rgba(255,253,248,.95)', line: 0 }); ctx.lineWidth = 9; ctx.strokeStyle = C.green; ctx.beginPath(); ctx.roundRect(-120, -62, 240, 112, 14); ctx.stroke()
  fitText(ctx, T('PAID', 'IMELIPWA'), 0, 28, 200, { size: 84, color: C.green, align: 'center' }); ctx.restore()
  setFont(ctx, 600, 28, BODY); ctx.fillStyle = C.mute; ctx.textAlign = 'left'
  fitText(ctx, T('Your stay is confirmed and paid in full. Show this confirmation at check-in.', 'Malazi yako yamethibitishwa na kulipiwa kikamilifu. Onyesha uthibitisho huu unapoingia.'), 72, y + 58, W - 144, { weight: 600, size: 28, family: BODY, condensed: false, color: C.mute })

  // stay ticket
  y += 110
  const rows = [
    [T('Check-in', 'Kuingia'), `${dayLong(b.checkIn)}${a.checkinTime ? ` · ${T('from', 'kuanzia')} ${a.checkinTime}` : ''}`],
    [T('Check-out', 'Kutoka'), `${dayLong(b.checkOut)}${a.checkoutTime ? ` · ${T('by', 'kabla ya')} ${a.checkoutTime}` : ''}`],
    [T('Nights', 'Usiku'), String(b.nights)], [T('Guests', 'Wageni'), String(b.guests)],
    [T('Rate', 'Bei'), `${tzs(b.nightlyTzs)} / ${T('night', 'usiku')}${b.offer ? T(' (agreed offer)', ' (ofa mliyokubaliana)') : b.discountPct ? T(` (${b.discountPct}% long-stay discount)`, ` (punguzo ${b.discountPct}%)`) : ''}`],
  ]
  setFont(ctx, 600, 30, BODY)
  const addr = a.address ? wrap(ctx, a.address, 640) : []
  const tH = 150 + rows.length * 58 + (addr.length ? 26 + addr.length * 40 : 0) + 130
  box(ctx, 70, y, W - 140, tH, 28, { fill: C.paper, line: 6, shadow: 12 })
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.roundRect(70, y, 64, tH, [28, 0, 0, 28]); ctx.fill()
  ctx.save(); ctx.translate(112, y + tH / 2); ctx.rotate(-Math.PI / 2); fitText(ctx, 'HERITAGIA', 0, 0, tH - 60, { size: 26, weight: 800, color: C.gold, align: 'center', condensed: false }); ctx.restore()
  const L = 170, R = W - 110
  setFont(ctx, 700, 26, BODY); ctx.fillStyle = C.mute; ctx.textAlign = 'left'; ctx.fillText(`${p.area}, ${p.city}`.toUpperCase(), L, y + 62)
  fitText(ctx, p.name.toUpperCase(), L, y + 128, R - L, { size: 72 })
  let ry = y + 128 + 30
  ctx.setLineDash([12, 10]); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(L, ry); ctx.lineTo(R, ry); ctx.stroke(); ctx.setLineDash([])
  ry += 56
  for (const [k, v] of rows) {
    setFont(ctx, 600, 30, BODY); ctx.fillStyle = C.mute; ctx.textAlign = 'left'; ctx.fillText(k, L, ry)
    fitText(ctx, v, R, ry, R - L - 220, { weight: 800, size: 30, family: BODY, condensed: false, align: 'right' })
    ry += 58
  }
  if (addr.length) {
    setFont(ctx, 600, 30, BODY); ctx.fillStyle = C.mute; ctx.textAlign = 'left'; ctx.fillText(T('Address', 'Anwani'), L, ry)
    setFont(ctx, 800, 30, BODY); ctx.fillStyle = C.ink; ctx.textAlign = 'right'
    addr.forEach((line, i) => ctx.fillText(line, R, ry + i * 40)); ry += addr.length * 40 + 26
  }
  // total row
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.roundRect(L - 20, ry - 34, R - L + 40, 96, 18); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.ink; ctx.stroke()
  fitText(ctx, T('TOTAL PAID', 'JUMLA ILIYOLIPWA'), L, ry + 28, 400, { size: 40 })
  fitText(ctx, tzs(b.amountTzs), R, ry + 30, 520, { size: 64, align: 'right' })
  y += tH + 40

  // payment + guest
  const half = (W - 140 - 30) / 2
  const card = (x, title, lines) => {
    box(ctx, x, y, half, 190, 22, { fill: C.paper, line: 4, shadow: 6 })
    fitText(ctx, title, x + 30, y + 48, half - 60, { size: 24, weight: 800, condensed: false, color: C.mute })
    lines.forEach(([txt, bold], i) => { setFont(ctx, bold ? 800 : 600, bold ? 32 : 26, BODY); ctx.fillStyle = bold ? C.ink : C.mute; ctx.textAlign = 'left'
      ctx.fillText(wrap(ctx, txt, half - 60)[0] || '', x + 30, y + 94 + i * 38) })
  }
  card(70, T('PAYMENT', 'MALIPO'), [[b.paidAt ? `${T('Paid', 'Imelipwa')} ${eat(b.paidAt)}` : T('Paid', 'Imelipwa'), true], [T('Mobile money via nTZS', 'Pesa ya simu kupitia nTZS'), false], [maskPhone(b.payment?.phone || b.phone), false]])
  card(70 + half + 30, T('LEAD GUEST', 'MGENI MKUU'), [[b.fullName, true], [b.email, false], [T(`${b.guests} guest${b.guests > 1 ? 's' : ''} · ID verified at booking`, `Wageni ${b.guests} · kitambulisho kimehakikiwa`), false]])
  y += 190 + 36

  // house rules
  box(ctx, 70, y, W - 140, 120, 22, { fill: '#fdeeea', line: 0 }); ctx.lineWidth = 4; ctx.strokeStyle = C.red; ctx.beginPath(); ctx.roundRect(70, y, W - 140, 120, 22); ctx.stroke()
  fitText(ctx, T('HOUSE RULES', 'SHERIA ZA NYUMBA'), 100, y + 48, 400, { size: 24, weight: 800, condensed: false, color: C.red })
  fitText(ctx, T('No smoking  ·  No parties or events  ·  Registered guests only overnight', 'Hakuna sigara  ·  Hakuna sherehe wala hafla  ·  Wageni waliosajiliwa pekee hulala'), 100, y + 94, W - 200, { weight: 700, size: 30, family: BODY, condensed: false })
  y += 120 + 36

  // barcode + footer
  barcode(ctx, 70, y, W - 140, 44, b.ref)
  y += 84
  setFont(ctx, 800, 28, BODY); ctx.fillStyle = C.ink; ctx.textAlign = 'left'
  ctx.fillText(T(`Support: ${site.support} (call or WhatsApp)`, `Msaada: ${site.support} (simu au WhatsApp)`), 70, y)
  ctx.textAlign = 'right'; ctx.fillText(site.host, W - 70, y)
  const small = { weight: 500, size: 23, family: BODY, condensed: false, color: C.mute }
  fitText(ctx, T('Your door code and Wi-Fi password are on your private booking page and in your email — not on this document.', 'Namba ya mlango na nenosiri la Wi-Fi viko kwenye ukurasa wako binafsi wa uhifadhi na barua pepe — si kwenye hati hii.'), 70, y + 38, W - 140, small)
  fitText(ctx, T(`Booking ${b.ref} · Issued ${eat(Date.now())} · Cancellation policy and damage terms: ${site.host}/#/policies`, `Uhifadhi ${b.ref} · Imetolewa ${eat(Date.now())} · Sera ya kughairi na masharti ya uharibifu: ${site.host}/#/policies`), 70, y + 68, W - 140, small)
  return cv
}

/** Wrap one JPEG in a single-page A4 PDF (no library needed). */
function jpegToPdf(jpg, w, h) {
  const enc = new TextEncoder(), parts = [], offs = []
  let len = 0
  const push = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length }
  const obj = (n, body, stream) => { offs[n] = len; push(`${n} 0 obj\n${body}\n`); if (stream) { push('stream\n'); push(stream); push('\nendstream\n') } push('endobj\n') }
  const PW = 595.28, PH = 841.89, content = enc.encode(`q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`)
  push('%PDF-1.4\n%ÿÿ\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`)
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg)
  obj(5, `<< /Length ${content.length} >>`, content)
  const xref = len
  push(`xref\n0 6\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`)
  push(`trailer\n<< /Size 6 /Root 1 0 R /Info << /Title (Heritagia booking confirmation) /Producer (Heritagia) >> >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}

const toBlob = (cv, type, q) => new Promise(r => cv.toBlob(r, type, q))
function save(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** kind: 'pdf' | 'png'. Returns the blob too (handy for testing). */
export { jpegToPdf }

export async function downloadConfirmation(b, kind, site) {
  const cv = await draw(b, site)
  const blob = kind === 'pdf'
    ? jpegToPdf(new Uint8Array(await (await toBlob(cv, 'image/jpeg', 0.9)).arrayBuffer()), cv.width, cv.height)
    : await toBlob(cv, 'image/png')
  save(blob, `Heritagia-${b.ref}.${kind}`)
  return blob
}
