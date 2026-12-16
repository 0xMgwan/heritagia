import { icon, illustration } from './art.js'
import { quote, DISCOUNTS, MAX_ONLINE_NIGHTS } from './pricing.js'
import { POLICIES, POLICIES_SW, UPDATED, UPDATED_SW, CANCEL } from './policies.js'
import { L, lang, locale, setLang, applyStatic } from './i18n.js'

// Shareable links (/stay/kawe) carry link-preview tags from the server; the app itself runs on #/ routes.
{ const m = /^\/stay\/([\w-]+)\/?$/.exec(location.pathname); if (m) history.replaceState(null, '', `/${location.search}#/stay/${m[1]}`) }

const $app = document.getElementById('app')
applyStatic()
document.getElementById('yr').textContent = new Date().getFullYear()

// ------------------------------------------------------------------ utils
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const tzs = n => 'TZS ' + Number(n).toLocaleString('en-US')
const usd = n => '$' + Number(n).toLocaleString('en-US')
const D = s => new Date(s + 'T00:00:00Z')
const iso = d => d.toISOString().slice(0, 10)
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000))
const nightsBetween = (a, b) => Math.round((D(b) - D(a)) / 86400000)
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => D(s).toLocaleDateString(locale(), { ...o, timeZone: 'UTC' })
const nightsTxt = n => L(`${n} night${n > 1 ? 's' : ''}`, `usiku ${n}`)
const guestsTxt = n => L(`${n} guest${n > 1 ? 's' : ''}`, n > 1 ? `wageni ${n}` : `mgeni ${n}`)
const fmtLong = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', 'x-lang': lang, ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(data.error || L('Something went wrong. Please try again.', 'Hitilafu imetokea. Tafadhali jaribu tena.')); e.code = data.code; e.status = res.status; throw e }
  return data
}

function toast(msg) {
  document.querySelector('.toast')?.remove()
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg })
  document.body.append(t); setTimeout(() => t.remove(), 2600)
}
async function copy(text, what) { try { await navigator.clipboard.writeText(text); toast(L(`${what} copied`, `${what} imenakiliwa`)) } catch { toast(text) } }

/** A stay's first photo (themed frame) or, until photos exist, its illustration. */
const art = (p, { hover = false } = {}) => p.photos?.length
  ? `<div class="photo${hover && p.photos[1] ? ' swap' : ''}"><img src="${esc(p.photos[0].src)}" alt="${esc(p.photos[0].alt)}" loading="lazy">${hover && p.photos[1] ? `<img class="alt" src="${esc(p.photos[1].src)}" alt="" loading="lazy">` : ''}</div>`
  : illustration(p.id, p.color)
const supportPhone = () => config.support || '+255 693 758 590'
const waLink = text => `https://wa.me/${supportPhone().replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`
const rules = () => [['nosmoke', L('No smoking anywhere in the apartment', 'Hakuna kuvuta sigara popote ndani ya apartment')], ['noparty', L('No parties or events', 'Hakuna sherehe wala hafla')], ['guests', L('Only registered guests stay overnight', 'Wageni waliosajiliwa pekee ndio hulala')]]
const AMEN_SW = { ac: 'Kiyoyozi', heater: 'Hita', wifi: 'Wi-Fi ya kasi', parking: 'Maegesho binafsi', security: 'Ulinzi saa 24', hot_water: 'Maji ya moto',
  workspace: 'Meza ya kazi', linen: 'Shuka na taulo safi', kitchen: 'Jiko kamili', sitting_room: 'Sebule', tv: 'Smart TV' }
const amen = a => lang === 'sw' ? AMEN_SW[a.key] || a.label : a.label
const tagline = p => lang === 'sw' && p.taglineSw || p.tagline
const descr = p => lang === 'sw' && p.descriptionSw || p.description

const errBox = msg => msg ? `<div class="err" role="alert">${icon('alert', 20)}<span>${esc(msg)}</span></div>` : ''
const spin = '<span class="spin"></span>'

const store = {
  get bookings() { try { return JSON.parse(localStorage.getItem('heritagia.bookings') || '[]') } catch { return [] } },
  save(b) { const list = this.bookings.filter(x => x.ref !== b.ref); list.unshift(b); localStorage.setItem('heritagia.bookings', JSON.stringify(list.slice(0, 20))) },
}

let config = { today: iso(new Date()), payments: {} }
let propsCache = null
const getProperties = async () => propsCache ||= await api('/api/properties')

let cleanup = () => {}
const setCleanup = fn => { cleanup = fn }

// ------------------------------------------------------------------ router
const routes = [
  [/^\/?$/, home], [/^\/stays$/, () => home('stays')], [/^\/how$/, () => home('how')],
  [/^\/stay\/([\w-]+)$/, stayPage], [/^\/book\/([\w-]+)$/, bookPage],
  [/^\/booking\/([A-Z0-9-]+)$/, bookingPage], [/^\/find$/, findPage],
  [/^\/policies\/([\w-]+)$/, policyPage], [/^\/offer\/([A-Z0-9-]+)$/, offerPage],
]
async function render() {
  cleanup(); cleanup = () => {}
  const [path, qs] = (location.hash.slice(1) || '/').split('?')
  const q = new URLSearchParams(qs || '')
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', ('/' + (a.dataset.nav === 'stays' ? '' : a.dataset.nav)) === path))
  for (const [re, fn] of routes) {
    const m = path.match(re)
    if (m) {
      try { await fn(...m.slice(1), q) } catch (e) { console.error(e); $app.innerHTML = `<div class="narrow empty">${errBox(e.message)}<p style="margin-top:20px"><a class="btn" href="#/">${L('Back home', 'Rudi mwanzo')}</a></p></div>` }
      return
    }
  }
  $app.innerHTML = `<div class="narrow empty"><h1 class="display" style="font-size:64px">${L('Not found', 'Haipo')}</h1><p class="mute" style="margin:12px 0 24px">${L('That page doesn’t exist.', 'Ukurasa huo haupo.')}</p><a class="btn gold" href="#/">${L('Back home', 'Rudi mwanzo')}</a></div>`
}
window.addEventListener('hashchange', () => { render(); if (!/^#\/(stays|how)$/.test(location.hash)) scrollTo({ top: 0 }) })

// ------------------------------------------------------------------ home
async function home(anchor) {
  const props = await getProperties()
  const [a, b] = props
  $app.innerHTML = `
  <div class="wrap hero fade-in">
    <div>
      <span class="kicker"><i></i> Karibu · Dar es Salaam & Dodoma</span>
      <h1 class="display">${L('Stay like you <span class="hl">belong</span> here.', 'Kaa kama <span class="hl">nyumbani</span> kwako.')}</h1>
      <p class="lead">${L('Serviced apartments in Kawe and Dodoma — air conditioning, hot water, private parking and 24/7 security. Verify your ID once, pay by mobile money, and your door code lands in your inbox.', 'Apartment zenye huduma kamili Kawe na Dodoma — kiyoyozi, maji ya moto, maegesho binafsi na ulinzi saa 24. Hakiki kitambulisho mara moja, lipa kwa pesa ya simu, na namba ya siri ya mlango inakufikia kwenye barua pepe.')}</p>
      <div class="ctas">
        <a class="btn gold" href="#/stays">${icon('search')} ${L('See the stays', 'Angalia malazi')}</a>
        <a class="btn" href="#/how">${L('How it works', 'Jinsi inavyofanya kazi')}</a>
      </div>
      <div class="proof">
        <div><span>${icon('phone', 18)}</span> M-Pesa, Airtel, Mixx, HaloPesa</div>
        <div><span>${icon('key', 18)}</span> ${L('Self check-in', 'Jiingize mwenyewe')}</div>
        <div><span>${icon('security', 18)}</span> ${L('Gated & guarded', 'Geti na walinzi')}</div>
      </div>
    </div>
    <div class="postcards">
      ${a ? postcard(a, 'a') : ''}${b ? postcard(b, 'b') : ''}
      ${a ? `<div class="price-tag"><span class="stamp">${tzs(a.priceTzs).replace('TZS ', 'TZS&nbsp;')}<small>${L('per night', 'kwa usiku')} · ${esc(a.area)}</small></span></div>` : ''}
    </div>
  </div>
  <div class="marquee"><div class="track">${Array(2).fill(L(['Air conditioning', 'Heaters', 'Private parking', '24/7 security', 'Fast Wi-Fi', 'Pay by mobile money', 'Instant door code', 'Kawe', 'Dodoma'], ['Kiyoyozi', 'Hita', 'Maegesho binafsi', 'Ulinzi saa 24', 'Wi-Fi ya kasi', 'Lipa kwa simu', 'Namba ya mlango papo hapo', 'Kawe', 'Dodoma']).map(t => `<span>${t}</span>`).join('')).join('')}</div></div>

  <section class="block" id="stays"><div class="wrap">
    <div class="sec-head"><h2 class="display">${L('Pick your <span class="hl">stay</span>', 'Chagua <span class="hl">malazi</span>')}</h2><p>${L('Two homes, one easy booking. Prices are per night and include every amenity listed.', 'Nyumba mbili, uhifadhi mmoja rahisi. Bei ni kwa usiku na zinajumuisha huduma zote zilizoorodheshwa.')}</p></div>
    <div class="stays">${props.map(stayCard).join('')}</div>
  </div></section>

  <section class="block calc-band" id="calc"><div class="wrap calc-wrap">
    <div>
      <span class="kicker"><i></i> ${L('Stay calculator', 'Kikokotoo cha kukaa')}</span>
      <h2 class="display" style="font-size:clamp(46px,6vw,78px);margin:16px 0 14px">${L('Stay longer, <span class="hl">pay less.</span>', 'Kaa zaidi, <span class="hl">lipa kidogo.</span>')}</h2>
      <p class="mute" style="font-weight:600;max-width:460px">${L('Every night you add brings the nightly price down. Dial in your stay and see exactly what you’d pay — the discount is applied automatically when you book.', 'Kila usiku unaoongeza unashusha bei ya usiku. Weka idadi ya siku uone hasa utakacholipa — punguzo linawekwa moja kwa moja unapohifadhi.')}</p>
      <div class="tiers" id="tiers"></div>
    </div>
    <div id="calc-device"></div>
  </div></section>

  <section class="block" id="how" style="padding-top:20px"><div class="wrap">
    <div class="sec-head"><h2 class="display">${L('Five steps to your <span class="hl red">keys</span>', 'Hatua tano hadi <span class="hl red">funguo</span>')}</h2><p>${L('No back-and-forth on WhatsApp. Everything happens here, in about three minutes.', 'Hakuna kuandikiana WhatsApp kila mara. Kila kitu kinafanyika hapa, kwa takriban dakika tatu.')}</p></div>
    <div class="steps">
      ${[['cal', L('Pick dates', 'Chagua tarehe'), L('Choose your stay and see which nights are free, live.', 'Chagua malazi na uone usiku ulio wazi, papo hapo.'), '#f5b800'],
         ['users', L('Your details', 'Taarifa zako'), L('Name, email and the phone you’ll pay with.', 'Jina, barua pepe na simu utakayolipia.'), '#8ec1ff'],
         ['id', L('Verify ID', 'Hakiki kitambulisho'), L('A photo of your NIDA, passport or licence plus a quick selfie.', 'Picha ya NIDA, pasipoti au leseni yako pamoja na selfie.'), '#ff9fb6'],
         ['phone', L('Pay', 'Lipa'), L('Approve the mobile-money prompt on your phone. Paid in TZS via nTZS.', 'Idhinisha ombi la malipo kwenye simu yako. Unalipa kwa shilingi kupitia nTZS.'), '#7ed6a8'],
         ['key', L('Get keys', 'Pata funguo'), L('Door code, Wi-Fi and directions arrive the moment payment clears.', 'Namba ya mlango, Wi-Fi na maelekezo yanakufikia mara malipo yanapokamilika.'), '#e5452b']]
        .map(([ic, h, p, c], i) => `<div class="step"><div class="n" style="background:${c};${i === 4 ? 'color:#fff' : ''}">${icon(ic, 22)}</div><h4>${i + 1}. ${h}</h4><p>${p}</p></div>`).join('')}
    </div>
  </div></section>

  <section class="keys-band"><div class="wrap">
    <div>
      <span class="kicker" style="background:var(--gold)"><i></i> ${L('Released after payment', 'Hutolewa baada ya malipo')}</span>
      <h2 class="display" style="margin-top:18px">${L('Your code. <span class="hl">Your door.</span>', 'Namba yako. <span class="hl">Mlango wako.</span>')}</h2>
      <p>${L('Access details stay locked until your payment is confirmed on nTZS. Then your door code, Wi-Fi password and directions appear on your booking and in your inbox — ready when you land.', 'Maelezo ya kuingia yanabaki yamefungwa hadi malipo yako yathibitishwe kwenye nTZS. Kisha namba ya mlango, nenosiri la Wi-Fi na maelekezo yanaonekana kwenye uhifadhi wako na barua pepe — tayari ukiwasili.')}</p>
      <div class="pay-logos"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
    </div>
    <div style="display:grid;gap:18px;justify-items:start">
      <div class="key-card" style="width:100%"><small>${L('Door code', 'Namba ya mlango')}</small><div class="flap big">${'••••••'.split('').map(c => `<i>${c}</i>`).join('')}</div>
        <div class="wifi"><div><small style="margin:0">Wi-Fi</small><b>Heritagia-••••</b></div><div><small style="margin:0">${L('Password', 'Nenosiri')}</small><b>••••••••</b></div></div></div>
      <span class="stamp green" style="transform:rotate(-6deg);margin-left:20px">${L('Unlocks on payment', 'Hufunguka ukilipa')}</span>
    </div>
  </div></section>`
  stayCalculator(props)
  if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }))
}

// ------------------------------------------------------------------ stay calculator (homepage)
function stayCalculator(props) {
  const dev = document.getElementById('calc-device'), tiersEl = document.getElementById('tiers')
  if (!dev || !props.length) return
  const st = { i: 0, n: 7, typed: '' }
  const max = config.maxNights || MAX_ONLINE_NIGHTS
  const pad = n => String(n).padStart(2, '0')
  const rows = [{ min: 1, pct: 0 }, ...DISCOUNTS]

  function draw() {
    const p = props[st.i], long = st.n > max
    const q = quote(p.priceTzs, Math.min(st.n, max), p.priceUsd)
    const tier = long ? null : q.tier
    tiersEl.innerHTML = rows.map((t, k) => {
      const next = rows[k + 1], on = !long && st.n >= t.min && (!next || st.n < next.min)
      return `<button class="tier${on ? ' on' : ''}" data-n="${t.min}"><b>${t.pct ? `−${t.pct}%` : L('Full', 'Kamili')}</b><span>${t.min === 1 ? L('1–2 nights', 'Usiku 1–2') : tierLabel(t)}</span><small>${tzs(quote(p.priceTzs, t.min).nightly)}/${L('night', 'usiku')}</small></button>`
    }).join('') + `<button class="tier${long ? ' on' : ''}" data-n="${max + 1}"><b>${L('Ask', 'Uliza')}</b><span>${L(`${max + 1}+ nights`, `Usiku ${max + 1}+`)}</span><small>${L('Monthly rate', 'Bei ya mwezi')}</small></button>`
    const nextTier = DISCOUNTS.find(t => t.min > st.n)
    const hint = long ? L('Monthly stays are priced by the host', 'Bei ya mwezi hupangwa na mwenyeji') : nextTier && nextTier.min - st.n <= 4 ? L(`+${nextTier.min - st.n} night${nextTier.min - st.n > 1 ? 's' : ''} → ${nextTier.pct}% off`, `+usiku ${nextTier.min - st.n} → punguzo ${nextTier.pct}%`) : tier ? L(`${tier.pct}% off every night`, `punguzo ${tier.pct}% kila usiku`) : L('Add nights to save', 'Ongeza usiku uokoe')
    dev.innerHTML = `
      <div class="device">
        <div class="dv-top"><span class="dv-brand">HERITAGIA <b>KIKOKOTOO</b></span><i class="dv-led${tier || long ? ' on' : ''}"></i></div>
        <div class="dv-stays">${props.map((x, k) => `<button data-i="${k}" class="${k === st.i ? 'on' : ''}">${esc(x.area)}</button>`).join('')}</div>
        <div class="lcd" aria-live="polite">
          <div class="lcd-row"><span>${L('STAY', 'MAHALI')}: ${esc(p.area.toUpperCase())}</span><span>${long ? `${max + 1}+` : `${pad(st.n)}/${max}`}</span></div>
          ${long ? `<div class="lcd-big lcd-msg">${L('CONTACT<br>HOST', 'WASILIANA<br>NASI')}</div>` : `
          <div class="lcd-big"><span class="lcd-num${q.total >= 1e6 ? ' long' : ''}">${q.total.toLocaleString('en-US')}</span><span class="lcd-unit">TZS</span></div>`}
          <div class="lcd-slider"><span>◂ WIKENDI</span><input type="range" min="1" max="${max + 1}" value="${Math.min(st.n, max + 1)}" id="calc-range" aria-label="${L('Number of nights', 'Idadi ya usiku')}"><span>MWEZI ▸</span></div>
          <div class="lcd-row lcd-small"><span>${long ? L('MONTHLY RATE ON REQUEST', 'BEI YA MWEZI KWA OMBI') : `${L(`${pad(st.n)} NIGHTS`, `USIKU ${pad(st.n)}`)} × ${q.nightly.toLocaleString('en-US')}`}</span><span>${long ? '' : q.save ? `${L('SAVE', 'OKOA')} ${q.save.toLocaleString('en-US')}` : L('FULL PRICE', 'BEI KAMILI')}</span></div>
          <div class="lcd-row lcd-small"><span>${esc(hint.toUpperCase())}</span><span>${!long && p.priceUsd ? `≈ $${q.totalUsd.toLocaleString('en-US')}` : ''}</span></div>
        </div>
        <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button class="key" data-k="${k}">${k}</button>`).join('')}
          <button class="key" data-k="del" aria-label="${L('Delete', 'Futa')}">${icon('back', 22)}</button><button class="key" data-k="0">0</button>
          <button class="key go" data-k="go" aria-label="${long ? L('Contact the host', 'Wasiliana na mwenyeji') : L('Book these nights', 'Hifadhi usiku huu')}">${icon('arrow', 22)}</button></div>
        ${long
          ? `<a class="dv-print" href="${waLink(L(`Hi Heritagia, I'd like a monthly rate for ${p.name} (${st.n}+ nights).`, `Habari Heritagia, ningependa bei ya mwezi kwa ${p.name} (usiku ${st.n}+).`))}" target="_blank" rel="noopener">${icon('chat', 20)} ${L('WhatsApp for a monthly rate', 'WhatsApp kwa bei ya mwezi')}</a>`
          : `<a class="dv-print" href="#/stay/${p.id}?n=${st.n}">${icon('cal', 20)} ${L(`Book ${st.n} night${st.n > 1 ? 's' : ''} — pick dates`, `Hifadhi usiku ${st.n} — chagua tarehe`)}</a>`}
      </div>`
  }
  const set = n => { st.n = Math.max(1, Math.min(n, 99)); draw() }
  tiersEl.addEventListener('click', e => { const t = e.target.closest('[data-n]'); if (t) { st.typed = ''; set(+t.dataset.n) } })
  dev.addEventListener('input', e => { if (e.target.id === 'calc-range') { st.typed = ''; set(+e.target.value) } })
  dev.addEventListener('click', e => {
    const s2 = e.target.closest('[data-i]'); if (s2) { st.i = +s2.dataset.i; return draw() }
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return
    if (k === 'go') return dev.querySelector('.dv-print').click()
    if (k === 'del') { st.typed = st.typed.slice(0, -1); return set(+st.typed || 1) }
    st.typed = (st.typed + k).slice(-2).replace(/^0/, '')
    if (st.typed) set(+st.typed)
  })
  draw()
}

const tierLabel = t => L(t.label, t.min >= 14 ? `Wiki 2+` : t.min >= 7 ? 'Wiki 1+' : `Usiku ${t.min}+`)
const postcard = (p, cls) => `<a class="postcard ${cls}" href="#/stay/${p.id}">${art(p)}<div class="pc-foot"><b>${esc(p.area)}</b><span class="chip">${L(`${p.bedrooms} bed`, p.bedrooms > 1 ? `vyumba ${p.bedrooms}` : "chumba 1")} · ${usd(p.priceUsd)}</span></div></a>`

const bedsTxt = n => L(`${n} bedroom${n > 1 ? 's' : ''}`, n > 1 ? `vyumba ${n} vya kulala` : 'chumba 1 cha kulala')
const stayCard = p => `
  <a class="stay-card" href="#/stay/${p.id}">
    <div class="art">${art(p, { hover: true })}<span class="chip ink">${icon('pin', 14)} ${esc(p.area)}, ${esc(p.city)}</span></div>
    <div class="body">
      <h3 class="display">${esc(p.name)}</h3>
      <div class="facts"><span>${icon('bed', 18)} ${bedsTxt(p.bedrooms)}</span><span>${icon('bath', 18)} ${L(`${p.bathrooms} bath`, `bafu ${p.bathrooms}`)}</span><span>${icon('users', 18)} ${L(`Up to ${p.maxGuests}`, `Hadi ${p.maxGuests}`)}</span></div>
      <p class="mute" style="font-weight:600">${esc(tagline(p))}</p>
      <div class="amen">${p.amenities.slice(0, 6).map(a => `<span class="chip">${icon(a.key, 14)} ${esc(amen(a))}</span>`).join('')}${p.amenities.length > 6 ? `<span class="chip gold">+${p.amenities.length - 6} ${L('more', 'zaidi')}</span>` : ''}</div>
      <div class="foot"><div class="price"><b>${tzs(p.priceTzs)}</b> <span>/ ${L('night', 'usiku')}</span><small>${L(`about ${usd(p.priceUsd)} a night · up to ${DISCOUNTS.at(-1).pct}% off long stays`, `takriban ${usd(p.priceUsd)} kwa usiku · punguzo hadi ${DISCOUNTS.at(-1).pct}% ukikaa muda mrefu`)}</small></div><span class="btn gold small">${L('View & book', 'Tazama na hifadhi')} ${icon('arrow', 16)}</span></div>
    </div>
  </a>`

// ------------------------------------------------------------------ gallery (stay page)
function gallery(p) {
  if (!p.photos?.length) return `<div class="stay-hero">${illustration(p.id, p.color)}</div>`
  return `<div class="gallery">
    <button class="g-main" id="g-main" aria-label="${L('View photo full size', 'Tazama picha kubwa')}">
      <div class="photo">${p.photos.map((ph, i) => `<img src="${esc(ph.src)}" alt="${esc(ph.alt)}" class="${i ? '' : 'on'}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>
      <span class="chip g-count"><span id="g-i">1</span> / ${p.photos.length} ${icon('expand', 14)}</span>
    </button>
    ${p.photos.length > 1 ? `<div class="g-thumbs">${p.photos.map((ph, i) => `<button class="g-thumb${i ? '' : ' on'}" data-g="${i}" aria-label="${L('Photo', 'Picha')} ${i + 1}"><img src="${esc(ph.src)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
  </div>`
}
function bindGallery(p) {
  const main = document.getElementById('g-main'); if (!main) return
  let cur = 0
  const show = i => {
    cur = i
    main.querySelectorAll('img').forEach((im, k) => im.classList.toggle('on', k === i))
    document.querySelectorAll('.g-thumb').forEach((t, k) => t.classList.toggle('on', k === i))
    document.getElementById('g-i').textContent = i + 1
  }
  document.querySelectorAll('.g-thumb').forEach(t => t.onclick = () => show(+t.dataset.g))
  main.onclick = () => {
    const lb = Object.assign(document.createElement('div'), { className: 'lightbox' })
    const paint = () => { lb.innerHTML = `<img src="${esc(p.photos[cur].src)}" alt="${esc(p.photos[cur].alt)}"><p>${esc(p.photos[cur].alt)}</p>
      ${p.photos.length > 1 ? `<button class="icon-btn lb-prev" aria-label="${L('Previous', 'Iliyotangulia')}">${icon('left')}</button><button class="icon-btn lb-next" aria-label="${L('Next', 'Inayofuata')}">${icon('right')}</button>` : ''}` }
    const step = d => { show((cur + d + p.photos.length) % p.photos.length); paint() }
    const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1) }
    const close = () => { lb.remove(); removeEventListener('keydown', key) }
    lb.onclick = e => { if (e.target.closest('.lb-next')) step(1); else if (e.target.closest('.lb-prev')) step(-1); else close() }
    addEventListener('keydown', key); paint(); document.body.append(lb)
  }
}

// ------------------------------------------------------------------ make an offer
function offerSheet(p, state) {
  const n = nightsBetween(state.start, state.end), list = quote(p.priceTzs, n).nightly
  const floor = Math.ceil(p.priceTzs * 0.5 / 1000) * 1000
  const saved = JSON.parse(sessionStorage.getItem('heritagia.draft') || 'null')?.details || {}
  const back = Object.assign(document.createElement('div'), { className: 'sheet-back' })
  back.innerHTML = `<form class="sheet card" novalidate>
    <button type="button" class="icon-btn sheet-x" aria-label="${L('Close', 'Funga')}">${icon('close', 18)}</button>
    <span class="kicker">${icon('tag', 14)} ${L('Make an offer', 'Toa ofa')}</span>
    <h2 class="display" style="font-size:44px;margin:12px 0 6px">${L('Name your <span class="hl">price</span>', 'Taja <span class="hl">bei yako</span>')}</h2>
    <p class="mute" style="font-weight:600">${esc(p.name)} · ${fmt(state.start)} – ${fmt(state.end)} · ${nightsTxt(n)}, ${guestsTxt(state.guests)}</p>
    <div class="offer-compare"><div><small>${L('Our price', 'Bei yetu')}</small><b>${tzs(list)}</b><small>${L(`per night · ${tzs(list * n)} total`, `kwa usiku · jumla ${tzs(list * n)}`)}</small></div>
      <div class="you"><small>${L('Your offer', 'Ofa yako')}</small><b id="o-total">—</b><small id="o-sub">${L('per night', 'kwa usiku')}</small></div></div>
    <label class="label" for="o-price">${L('Your price per night', 'Bei yako kwa usiku')}</label>
    <div class="prefix"><span>TZS</span><input class="field" id="o-price" inputmode="numeric" autocomplete="off" placeholder="${(Math.round(list * 0.85 / 1000) * 1000).toLocaleString('en-US')}"></div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${[10, 15, 20].map(d => `<button type="button" class="chip o-quick" data-v="${Math.max(floor, Math.floor(list * (1 - d / 100) / 1000) * 1000)}">−${d}%</button>`).join('')}
      <small class="mute" style="font-weight:700;align-self:center">${L(`Offers from ${tzs(floor)}`, `Ofa kuanzia ${tzs(floor)}`)}</small></div>
    <div class="form-grid" style="margin-top:18px">
      <div><label class="label" for="o-name">${L('Your name', 'Jina lako')}</label><input class="field" id="o-name" autocomplete="name" value="${esc(saved.fullName || '')}"></div>
      <div><label class="label" for="o-phone">WhatsApp / phone</label><div class="prefix"><span>+255</span><input class="field" id="o-phone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(saved.phone || '')}"></div></div>
      <div class="full"><label class="label" for="o-email">${L('Email', 'Barua pepe')}</label><input class="field" id="o-email" type="email" autocomplete="email" value="${esc(saved.email || '')}"></div>
      <div class="full"><label class="label" for="o-note">${L('Anything we should know?', 'Kuna jambo tunapaswa kujua?')} <span class="mute">${L('(optional)', '(si lazima)')}</span></label><textarea class="field" id="o-note" rows="2" maxlength="500" placeholder="${L('e.g. I’m in Dar for work every month', 'mf. Huja Dar kikazi kila mwezi')}"></textarea></div>
    </div>
    <div id="o-err"></div>
    <button class="btn gold block" id="o-send" style="margin-top:16px">${icon('arrow', 18)} ${L('Send offer', 'Tuma ofa')}</button>
    <p class="mute" style="font-size:13px;font-weight:600;margin-top:10px;text-align:center">${L('We usually reply within a few hours, by email and WhatsApp. Your dates aren’t held until the offer is accepted and paid.', 'Kwa kawaida tunajibu ndani ya saa chache, kwa barua pepe na WhatsApp. Tarehe zako hazishikiliwi hadi ofa ikubaliwe na kulipiwa.')}</p>
  </form>`
  document.body.append(back); document.body.style.overflow = 'hidden'
  const $ = id => back.querySelector('#' + id), price = $('o-price')
  const close = () => { back.remove(); document.body.style.overflow = ''; removeEventListener('keydown', onKey) }
  const onKey = e => { if (e.key === 'Escape') close() }
  addEventListener('keydown', onKey)
  back.onclick = e => { if (e.target === back || e.target.closest('.sheet-x')) close() }
  const val = () => Number(price.value.replace(/[^\d]/g, '')) || 0
  const sync = () => {
    const v = val()
    $('o-total').textContent = v ? tzs(v) : '—'
    $('o-sub').textContent = v ? L(`per night · ${tzs(v * n)} total · ${v < list ? Math.round((1 - v / list) * 100) + '% less' : 'not below our price'}`, `kwa usiku · jumla ${tzs(v * n)} · ${v < list ? 'pungufu ' + Math.round((1 - v / list) * 100) + '%' : 'si chini ya bei yetu'}`) : L('per night', 'kwa usiku')
  }
  price.oninput = () => { const v = val(); price.value = v ? v.toLocaleString('en-US') : ''; sync() }
  back.querySelectorAll('.o-quick').forEach(b => b.onclick = () => { price.value = Number(b.dataset.v).toLocaleString('en-US'); sync() })
  setTimeout(() => price.focus(), 50)
  back.querySelector('form').onsubmit = async e => {
    e.preventDefault()
    const v = val(), err = m => { $('o-err').innerHTML = errBox(m) }
    if (!v) return err(L('Enter the price per night you would like to pay.', 'Andika bei ya usiku mmoja ungependa kulipa.'))
    if (v >= list) return err(L(`That isn’t below our price of ${tzs(list)} — you can book directly.`, `Hiyo si chini ya bei yetu ya ${tzs(list)} — unaweza kuhifadhi moja kwa moja.`))
    if (v < floor) return err(L(`The lowest offer we can consider is ${tzs(floor)} a night.`, `Ofa ya chini kabisa tunayoweza kuzingatia ni ${tzs(floor)} kwa usiku.`))
    const btn = $('o-send'); btn.disabled = true; btn.innerHTML = `${spin} ${L('Sending…', 'Inatuma…')}`
    try {
      const r = await api('/api/offers', { method: 'POST', body: { propertyId: p.id, checkIn: state.start, checkOut: state.end, guests: state.guests, nightlyTzs: v,
        fullName: $('o-name').value, email: $('o-email').value, phone: $('o-phone').value, note: $('o-note').value, lang } })
      close(); location.hash = `#/offer/${r.id}?t=${r.token}`
    } catch (ex) { err(ex.message); btn.disabled = false; btn.innerHTML = `${icon('arrow', 18)} ${L('Send offer', 'Tuma ofa')}` }
  }
  sync()
}

async function offerPage(id, q) {
  const t = q.get('t') || ''
  const draw = async () => {
    const o = await api(`/api/offers/${id}?t=${encodeURIComponent(t)}`), p = o.property
    const price = o.finalNightly || o.offerNightly
    const bookHref = `#/book/${p.id}?in=${o.checkIn}&out=${o.checkOut}&g=${o.guests}&offer=${o.id}&ot=${encodeURIComponent(t)}`
    const until = o.expiresAt ? new Date(o.expiresAt).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
    const wa = waLink(L(`Hi Heritagia, about my offer ${o.id} for ${p.name}.`, `Habari Heritagia, kuhusu ofa yangu ${o.id} ya ${p.name}.`))
    const view = {
      pending: [L('Offer <span class="hl">sent</span>', 'Ofa <span class="hl">imetumwa</span>'), 'gold', L('Pending', 'Inasubiri'), L(`Thanks, ${esc(o.fullName.split(' ')[0])}. We’ll reply by email and WhatsApp, usually within a few hours. This page updates by itself.`, `Asante, ${esc(o.fullName.split(' ')[0])}. Tutakujibu kwa barua pepe na WhatsApp, kwa kawaida ndani ya saa chache. Ukurasa huu unajisasisha wenyewe.`),
        `<a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} ${L('WhatsApp us', 'Tuandikie WhatsApp')}</a>`],
      accepted: [L('Offer <span class="hl">accepted!</span>', 'Ofa <span class="hl">imekubaliwa!</span>'), 'green', L('Accepted', 'Imekubaliwa'), L(`Book at your price before <b>${until}</b>. Your dates are held once you finish booking and pay.`, `Hifadhi kwa bei yako kabla ya <b>${until}</b>. Tarehe zako zinashikiliwa ukishakamilisha uhifadhi na kulipa.`),
        `<a class="btn gold" href="${bookHref}">${L(`Book at ${tzs(price)} / night`, `Hifadhi kwa ${tzs(price)} / usiku`)} ${icon('arrow', 18)}</a>`],
      countered: [L(`We can do <span class="hl">${tzs(price)}</span>`, `Tunaweza <span class="hl">${tzs(price)}</span>`), 'gold', L('Counter-offer', 'Ofa mbadala'), L(`We couldn’t quite do ${tzs(o.offerNightly)}, but we can do ${tzs(price)} a night. Book before <b>${until}</b>.`, `Hatukuweza kufikia ${tzs(o.offerNightly)}, lakini tunaweza ${tzs(price)} kwa usiku. Hifadhi kabla ya <b>${until}</b>.`),
        `<a class="btn gold" href="${bookHref}">${L(`Book at ${tzs(price)} / night`, `Hifadhi kwa ${tzs(price)} / usiku`)} ${icon('arrow', 18)}</a><a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} ${L('Talk to us', 'Ongea nasi')}</a>`],
      declined: [L('Not this <span class="hl red">time</span>', 'Si <span class="hl red">safari hii</span>'), 'red', L('Declined', 'Imekataliwa'), L(`We can’t accept ${tzs(o.offerNightly)} a night for these dates. You can still book at our price — stays of 3+ nights get a discount automatically.`, `Hatuwezi kukubali ${tzs(o.offerNightly)} kwa usiku kwa tarehe hizi. Bado unaweza kuhifadhi kwa bei yetu — kukaa usiku 3 au zaidi hupata punguzo moja kwa moja.`),
        `<a class="btn gold" href="#/stay/${p.id}?in=${o.checkIn}&out=${o.checkOut}&g=${o.guests}">${L('See the price', 'Angalia bei')} ${icon('arrow', 18)}</a><a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} ${L('Talk to us', 'Ongea nasi')}</a>`],
      expired: [L('Offer <span class="hl red">expired</span>', 'Ofa <span class="hl red">imeisha muda</span>'), 'red', L('Expired', 'Imeisha muda'), L('This offer was valid for 48 hours. Message us and we’ll see what we can do.', 'Ofa hii ilikuwa halali kwa saa 48. Tutumie ujumbe tuone tunachoweza kufanya.'),
        `<a class="btn gold" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} ${L('WhatsApp us', 'Tuandikie WhatsApp')}</a>`],
      booked: [L('All <span class="hl">booked</span>', 'Imeshahifadhiwa <span class="hl">tayari</span>'), 'green', L('Booked', 'Imehifadhiwa'), L('This offer has been booked and paid. Your booking link is in your email.', 'Ofa hii imehifadhiwa na kulipiwa. Kiungo cha uhifadhi wako kiko kwenye barua pepe yako.'),
        `<a class="btn gold" href="#/find">${L('Find my booking', 'Tafuta uhifadhi wangu')} ${icon('arrow', 18)}</a>`],
    }[o.status] || [L('Offer', 'Ofa'), '', o.status, '', '']
    const anim = offerPage.shown !== o.status ? 'fade-in' : ''; offerPage.shown = o.status
    $app.innerHTML = `<div class="wrap ${anim}"><div class="crumbs"><a href="#/stay/${p.id}">${icon('back', 18)} ${esc(p.name)}</a><span class="mute">/</span><span>${esc(o.id)}</span></div>
      <div class="flow"><div>
        <div class="row" style="gap:12px;flex-wrap:wrap"><span class="stamp ${view[1]}" style="transform:rotate(-4deg)">${view[2]}</span><span class="kicker">${icon('tag', 14)} ${L('Offer', 'Ofa')} ${esc(o.id)}</span></div>
        <h1 class="display" style="font-size:clamp(48px,7vw,84px);margin:18px 0 12px">${view[0]}</h1>
        <p class="lead" style="max-width:560px">${view[3]}</p>
        ${o.adminNote ? `<div class="note" style="margin-top:16px">${icon('chat', 18)}<span><b>${L('From your host:', 'Kutoka kwa mwenyeji:')}</b> ${esc(o.adminNote)}</span></div>` : ''}
        <div class="row" style="gap:12px;margin-top:24px;flex-wrap:wrap">${view[4]}</div>
        ${o.status === 'pending' ? `<div class="offer-wait"><span class="spin"></span> ${L('Waiting for the host…', 'Tunamsubiri mwenyeji…')}</div>` : ''}
      </div>
      <aside class="summary"><div class="summary-art">${art(p)}</div>
        <div class="ticket"><div class="t-side">${L('Offer', 'Ofa')}</div><div class="t-body">
          <small class="mute" style="font-weight:800">${esc(p.area)}, ${esc(p.city)}</small><h3>${esc(p.name)}</h3>
          <div class="mini-rows" style="margin-top:6px">
            <div><span>${L('Dates', 'Tarehe')}</span><b>${fmt(o.checkIn)} – ${fmt(o.checkOut)}</b></div><div><span>${L('Guests', 'Wageni')}</span><b>${o.guests}</b></div>
            <div><span>${L('Our price', 'Bei yetu')}</span><b style="text-decoration:line-through;opacity:.6">${tzs(o.listNightly)}</b></div>
            <div><span>${L('Your offer', 'Ofa yako')}</span><b>${tzs(o.offerNightly)}</b></div>
            ${o.finalNightly && o.finalNightly !== o.offerNightly ? `<div><span>${L('Our counter', 'Ofa yetu')}</span><b>${tzs(o.finalNightly)}</b></div>` : ''}
          </div>
          <div style="border-top:2.5px dashed var(--ink);margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;align-items:end">
            <span style="font-weight:800">${nightsTxt(o.nights)}</span><b class="display" style="font-size:30px">${tzs(price * o.nights)}</b></div>
        </div></div></aside></div></div>`
    return o.status
  }
  const status = await draw()
  if (status === 'pending') {
    const iv = setInterval(() => draw().then(s => { if (s !== 'pending') clearInterval(iv) }).catch(() => {}), 15000)
    setCleanup(() => clearInterval(iv))
  }
}

// ------------------------------------------------------------------ policies
async function policyPage(slug) {
  const ALL = lang === 'sw' ? POLICIES_SW : POLICIES, pol = ALL[slug]
  if (!pol) throw new Error(L('Page not found.', 'Ukurasa haupo.'))
  const fill = h => h.replaceAll('{support}', `<a href="${waLink()}" target="_blank" rel="noopener"><b>${esc(supportPhone())}</b></a>`)
  $app.innerHTML = `<div class="wrap fade-in policy">
    <div class="policy-tabs">${Object.entries(ALL).map(([k, v]) => `<a href="#/policies/${k}" class="${k === slug ? 'on' : ''}">${icon(v.icon, 16)} ${v.short}</a>`).join('')}</div>
    <div class="policy-layout"><article>
      <span class="kicker"><i></i> ${L(`Updated ${UPDATED}`, `Imesasishwa ${UPDATED_SW}`)}</span>
      <h1 class="display">${pol.title.replace(/(\S+)$/, '<span class="hl">$1</span>')}</h1>
      <p class="lead">${pol.intro}</p>
      ${pol.sections.map((sec, i) => `<section class="pol-sec"><h2><span>${i + 1}</span>${sec.h}</h2>
        ${sec.body.map(b => Array.isArray(b) ? `<ul>${b.map(li => `<li>${fill(li)}</li>`).join('')}</ul>` : `<p>${fill(b)}</p>`).join('')}</section>`).join('')}
    </article>
    <aside class="card pol-aside">
      <b class="display" style="font-size:30px">${L('Questions?', 'Maswali?')}</b>
      <p class="mute" style="font-weight:600;margin:8px 0 16px">${L('Call or WhatsApp us any time — a real person answers.', 'Tupigie au tuandikie WhatsApp wakati wowote — mtu halisi atakujibu.')}</p>
      <a class="btn green block" href="${waLink(L('Hi Heritagia, I have a question about your ' + pol.short.toLowerCase() + ' policy.', 'Habari Heritagia, nina swali kuhusu sera yenu ya ' + pol.short.toLowerCase() + '.'))}" target="_blank" rel="noopener">${icon('chat', 18)} WhatsApp</a>
      <a class="btn block" style="margin-top:10px" href="tel:${supportPhone().replace(/[^\d+]/g, '')}">${icon('phone', 18)} ${esc(supportPhone())}</a>
    </aside></div></div>`
}

// ------------------------------------------------------------------ calendar
function calendar(el, { booked, today, onChange, state }) {
  const nightBooked = new Set()
  for (const r of booked) for (let d = r.from; d < r.to; d = addDays(d, 1)) nightBooked.add(d)
  let view = (state.start || today).slice(0, 7) + '-01'
  const firstBlockedAfter = s => { for (let d = addDays(s, 1), i = 0; i < 400; d = addDays(d, 1), i++) if (nightBooked.has(d)) return d; return null }
  const minMonth = today.slice(0, 7) + '-01'

  function draw() {
    const first = D(view), month = first.getUTCMonth(), lead = (first.getUTCDay() + 6) % 7
    const choosingEnd = state.start && !state.end
    const limit = choosingEnd ? firstBlockedAfter(state.start) : null
    let cells = ''
    for (let i = 0; i < lead; i++) cells += '<span></span>'
    for (let d = view; D(d).getUTCMonth() === month; d = addDays(d, 1)) {
      const isBooked = nightBooked.has(d)
      let disabled = d < today
      if (choosingEnd) disabled ||= (d > state.start && limit && d > limit) || (d <= state.start && isBooked)
      else disabled ||= isBooked
      if (choosingEnd && d === limit) disabled = false
      const cls = ['day', isBooked && 'booked', d === today && 'today', d === state.start && 'start', d === state.end && 'end',
        state.start && state.end && d > state.start && d < state.end && 'in-range'].filter(Boolean).join(' ')
      cells += `<button type="button" class="${cls}" data-d="${d}" ${disabled ? 'disabled' : ''} aria-label="${fmtLong(d)}${isBooked ? L(', booked', ', imehifadhiwa') : ''}">${D(d).getUTCDate()}</button>`
    }
    const prevMonth = iso(new Date(Date.UTC(first.getUTCFullYear(), month - 1, 1))), nextMonth = iso(new Date(Date.UTC(first.getUTCFullYear(), month + 1, 1)))
    el.innerHTML = `
      <div class="cal-head"><button type="button" class="icon-btn" data-m="${prevMonth}" ${view <= minMonth ? 'disabled' : ''} aria-label="${L('Previous month', 'Mwezi uliopita')}">${icon('left', 18)}</button>
        <b>${first.toLocaleDateString(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button type="button" class="icon-btn" data-m="${nextMonth}" aria-label="${L('Next month', 'Mwezi ujao')}">${icon('right', 18)}</button></div>
      <div class="cal-grid">${L(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], ['Jt', 'Jn', 'Jtn', 'Al', 'Ij', 'Jm', 'Jp']).map(x => `<span class="dow">${x}</span>`).join('')}${cells}</div>
      <div class="cal-legend"><span><i style="background:var(--ink)"></i>${L('Selected', 'Umechagua')}</span><span><i style="background:repeating-linear-gradient(-45deg,transparent 0 3px,rgba(0,0,0,.2) 3px 5px)"></i>${L('Booked', 'Imehifadhiwa')}</span>
        ${choosingEnd ? `<span style="color:var(--ink);font-weight:800">${L('Now pick check-out', 'Sasa chagua siku ya kutoka')}</span>` : ''}</div>`
  }
  el.addEventListener('click', e => {
    const m = e.target.closest('[data-m]'); if (m) { view = m.dataset.m; return draw() }
    const b = e.target.closest('[data-d]'); if (!b) return
    const d = b.dataset.d
    if (!state.start || state.end || d <= state.start) {
      state.start = d; state.end = null
      if (state.preset) { // from the calculator: select the chosen number of nights if they're free
        const e = addDays(d, state.preset), lim = firstBlockedAfter(d)
        if (!lim || e <= lim) { state.end = e; state.preset = null }
      }
    } else state.end = d
    draw(); onChange()
  })
  draw()
}

// ------------------------------------------------------------------ stay page
async function stayPage(id, q) {
  const p = await api('/api/properties/' + id)
  const state = { start: q.get('in') || null, end: q.get('out') || null, guests: Math.min(Number(q.get('g')) || Math.min(2, p.maxGuests), p.maxGuests),
    preset: Math.min(Number(q.get('n')) || 0, config.maxNights || MAX_ONLINE_NIGHTS) || null }
  const max = config.maxNights || MAX_ONLINE_NIGHTS
  $app.innerHTML = `
  <div class="wrap fade-in">
    <div class="crumbs"><a href="#/stays">${icon('back', 18)} ${L('All stays', 'Malazi yote')}</a><span class="mute">/</span><span>${esc(p.area)}</span></div>
    <div class="stay-layout">
      <div>
        ${gallery(p)}
        <span class="kicker" style="margin-top:28px">${icon('pin', 14)} ${esc(p.area)}, ${esc(p.city)}</span>
        <div class="title-row"><h1 class="display stay-title" style="margin-top:14px">${esc(p.name)}</h1>
          <button class="btn small share-btn" id="share" aria-label="${L('Share this stay', 'Shiriki malazi haya')}">${icon('share', 16)} ${L('Share', 'Shiriki')}</button></div>
        <div class="facts-row">
          <div class="fact">${icon('bed')} ${L(`<b>${p.bedrooms}</b> bedroom${p.bedrooms > 1 ? 's' : ''}`, `${p.bedrooms > 1 ? 'Vyumba' : 'Chumba'} <b>${p.bedrooms}</b> ${p.bedrooms > 1 ? 'vya' : 'cha'} kulala`)}</div>
          <div class="fact">${icon('bath')} ${L(`<b>${p.bathrooms}</b> bathroom${p.bathrooms > 1 ? 's' : ''}`, `Bafu <b>${p.bathrooms}</b>`)}</div>
          <div class="fact">${icon('users')} ${L(`Sleeps <b>${p.maxGuests}</b>`, `Wageni hadi <b>${p.maxGuests}</b>`)}</div>
        </div>
        <p class="stay-desc">${esc(descr(p))}</p>
        <h3 class="h3">${L('What’s included', 'Kilichojumuishwa')}</h3>
        <div class="amen-grid">${p.amenities.map((a, i) => `<div class="amen-item"><span style="background:${['#f5b800', '#8ec1ff', '#7ed6a8', '#ff9fb6'][i % 4]}">${icon(a.key)}</span>${esc(amen(a))}</div>`).join('')}</div>
        <h3 class="h3">${L('Good to know', 'Ni vizuri kujua')}</h3>
        <div class="rules">
          <div>${icon('clock')} ${L(`Check-in from ${esc(p.checkinTime)} · check-out by ${esc(p.checkoutTime)}`, `Kuingia kuanzia ${esc(p.checkinTime)} · kutoka kabla ya ${esc(p.checkoutTime)}`)}</div>
          <div>${icon('id')} ${L('Lead guest 18+ with a valid photo ID', 'Mgeni mkuu miaka 18+ mwenye kitambulisho halali chenye picha')}</div>
          <div>${icon('key')} ${L('Self check-in with a private door code', 'Jiingize mwenyewe kwa namba ya siri ya mlango')}</div>
          <div>${icon('lock')} ${L('Address and codes shared after payment', 'Anwani na namba hutolewa baada ya malipo')}</div>
          ${rules().map(([ic, t]) => `<div class="rule-no">${icon(ic)} ${t}</div>`).join('')}
          <div>${icon('cal')} <span>${L(`Free cancellation up to ${CANCEL.fullRefundDays} days before check-in · <a href="#/policies/cancellation">policy</a>`, `Kughairi bure hadi siku ${CANCEL.fullRefundDays} kabla ya kuingia · <a href="#/policies/cancellation">sera</a>`)}</span></div>
          <div>${icon('security')} <span>${L('No deposit — see our <a href="#/policies/damage">damage terms</a>', 'Hakuna amana — soma <a href="#/policies/damage">masharti ya uharibifu</a>')}</span></div>
        </div>
        <a class="support-line" href="${waLink(L(`Hi Heritagia, I have a question about ${p.name}.`, `Habari Heritagia, nina swali kuhusu ${p.name}.`))}" target="_blank" rel="noopener">${icon('chat', 20)}<span>${L('Questions before you book?', 'Maswali kabla ya kuhifadhi?')} <b>${L('WhatsApp or call', 'WhatsApp au piga')} ${esc(supportPhone())}</b></span>${icon('right', 18)}</a>
        ${p.map ? `<h3 class="h3">${L('Where you’ll be', 'Utakapokaa')}</h3>
        <div class="map-card"><div class="map-frame"><span>${icon('pin', 26)} ${esc(p.area)}, ${esc(p.city)}</span><iframe src="https://maps.google.com/maps?q=${p.map.lat},${p.map.lng}&z=15&output=embed" loading="lazy" title="${L('Map showing', 'Ramani ya')} ${esc(p.name)}"></iframe></div>
          <div class="map-foot"><span>${icon('pin', 18)} <span><b>${esc(p.name)}, ${esc(p.area)}</b><br><small class="mute">${L('Your unit number and directions arrive after payment.', 'Namba ya chumba na maelekezo hutumwa baada ya malipo.')}</small></span></span>
          <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${p.map.lat},${p.map.lng}">${L('Open in Maps', 'Fungua ramani')} ${icon('arrow', 14)}</a></div></div>` : ''}
      </div>
      <aside class="card book-box" id="book-box">
        <div class="bb-price"><b>${tzs(p.priceTzs)}</b><span class="mute" style="font-weight:700">/ ${L('night', 'usiku')}${p.priceUsd ? ` · ≈ ${usd(p.priceUsd)}` : ''}</span></div>
        <div class="disc-strip">${DISCOUNTS.map(t => `<span>${L(`${t.min}+ nights`, `Usiku ${t.min}+`)} <b>−${t.pct}%</b></span>`).join('')}</div>
        ${state.preset ? `<div class="note" style="margin-bottom:14px">${icon('cal', 18)}<span>${L(`Pick your check-in date and we’ll select <b>${state.preset} nights</b>.`, `Chagua tarehe ya kuingia nasi tutachagua <b>usiku ${state.preset}</b>.`)}</span></div>` : ''}
        <div class="dates-pill"><div><small>${L('Check-in', 'Kuingia')}</small><b id="d-in">${L('Add date', 'Weka tarehe')}</b></div><div><small>${L('Check-out', 'Kutoka')}</small><b id="d-out">${L('Add date', 'Weka tarehe')}</b></div></div>
        <div id="cal"></div>
        <div class="stepper" style="margin-top:16px"><span>${icon('users', 18)} ${L('Guests', 'Wageni')}</span><div class="ctr">
          <button class="icon-btn" id="g-minus" aria-label="${L('Fewer guests', 'Punguza wageni')}">${icon('minus', 16)}</button><b id="g-n">${state.guests}</b><button class="icon-btn" id="g-plus" aria-label="${L('More guests', 'Ongeza wageni')}">${icon('plus', 16)}</button></div></div>
        <div id="bd"></div>
        <button class="btn gold block" id="reserve" disabled>${L('Select dates', 'Chagua tarehe')}</button>
        <button class="btn block offer-btn" id="offer-btn" disabled>${icon('tag', 18)} ${L('Make an offer', 'Toa ofa')}</button>
        <p class="mute" style="text-align:center;font-size:13px;font-weight:600;margin-top:12px">${L('Dates are held for 30 minutes while you finish.', 'Tarehe zinashikiliwa kwa dakika 30 ukimalizia.')}</p>
      </aside>
    </div>
  </div>
  <div class="mobile-bar"><div><b id="mb-price">${tzs(p.priceTzs)}</b><small id="mb-sub">${L('per night', 'kwa usiku')} · ≈ ${usd(p.priceUsd)}</small></div><button class="btn gold small" id="mb-go">${L('Check dates', 'Angalia tarehe')}</button></div>`
  document.getElementById('mb-go').onclick = () => {
    if (state.start && state.end) document.getElementById('reserve').click()
    else document.getElementById('book-box').scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const update = () => {
    document.getElementById('d-in').textContent = state.start ? fmt(state.start) : L('Add date', 'Weka tarehe')
    document.getElementById('d-out').textContent = state.end ? fmt(state.end) : L('Add date', 'Weka tarehe')
    document.getElementById('g-n').textContent = state.guests
    document.getElementById('g-minus').disabled = state.guests <= 1
    document.getElementById('g-plus').disabled = state.guests >= p.maxGuests
    const n = state.start && state.end ? nightsBetween(state.start, state.end) : 0
    const qt = quote(p.priceTzs, n, p.priceUsd), tooLong = n > max
    const next = DISCOUNTS.find(t => t.min > n)
    document.getElementById('bd').innerHTML = tooLong ? `<div class="note" style="margin:16px 0">${icon('info', 18)}<span>${L(`${n} nights is longer than we book online. WhatsApp us for a monthly rate.`, `Usiku ${n} ni zaidi ya tunavyohifadhi mtandaoni. Tuandikie WhatsApp kwa bei ya mwezi.`)}</span></div>`
      : n ? `<div class="breakdown"><div><span>${tzs(p.priceTzs)} × ${nightsTxt(n)}</span><span>${tzs(qt.full)}</span></div>
      ${qt.save ? `<div class="save"><span>${icon('tag', 15)} ${L('Long-stay discount', 'Punguzo la kukaa muda mrefu')} (${qt.pct}%)</span><span>−${tzs(qt.save)}</span></div>` : ''}
      <div class="tot"><span>${L('Total', 'Jumla')}</span><span>${tzs(qt.total)}</span></div><div class="mute" style="font-size:13px"><span>${p.priceUsd ? `≈ ${usd(qt.totalUsd)}` : ''}</span><span>${L('No extra fees', 'Hakuna ada za ziada')}</span></div>
      ${next && next.min - n <= 3 ? `<div class="nudge">${icon('tag', 15)} ${L(`Add ${next.min - n} more night${next.min - n > 1 ? 's' : ''} to get ${next.pct}% off every night`, `Ongeza usiku ${next.min - n} zaidi upate punguzo la ${next.pct}% kila usiku`)}</div>` : ''}</div>` : ''
    const r = document.getElementById('reserve')
    r.disabled = !n && !tooLong
    r.innerHTML = tooLong ? `${icon('chat', 18)} ${L('WhatsApp for a monthly rate', 'WhatsApp kwa bei ya mwezi')}` : n ? `${L(`Reserve ${n} night${n > 1 ? 's' : ''}`, `Hifadhi usiku ${n}`)} ${icon('arrow', 18)}` : state.start ? L('Pick check-out', 'Chagua siku ya kutoka') : L('Select dates', 'Chagua tarehe')
    const ob = document.getElementById('offer-btn')
    ob.disabled = !n || tooLong; ob.title = n ? '' : L('Pick your dates first', 'Chagua tarehe kwanza')
    document.getElementById('mb-price').textContent = n && !tooLong ? tzs(qt.total) : tzs(p.priceTzs)
    document.getElementById('mb-sub').textContent = n ? `${nightsTxt(n)}${qt.pct && !tooLong ? ` · ${L(`${qt.pct}% off`, `punguzo ${qt.pct}%`)}` : ''} · ${fmt(state.start)} – ${fmt(state.end)}` : `${L('per night', 'kwa usiku')}${p.priceUsd ? ` · ≈ ${usd(p.priceUsd)}` : ''}`
    document.getElementById('mb-go').textContent = n ? L('Reserve', 'Hifadhi') : L('Check dates', 'Angalia tarehe')
  }
  calendar(document.getElementById('cal'), { booked: p.booked, today: config.today, state, onChange: update })
  document.getElementById('g-minus').onclick = () => { state.guests--; update() }
  document.getElementById('g-plus').onclick = () => { state.guests++; update() }
  document.getElementById('reserve').onclick = () => {
    const n = nightsBetween(state.start, state.end)
    if (n > max) return window.open(waLink(L(`Hi Heritagia, I'd like a monthly rate for ${p.name}: ${fmt(state.start)} – ${fmt(state.end)} (${n} nights).`, `Habari Heritagia, ningependa bei ya mwezi kwa ${p.name}: ${fmt(state.start)} – ${fmt(state.end)} (usiku ${n}).`)), '_blank', 'noopener')
    location.hash = `#/book/${p.id}?in=${state.start}&out=${state.end}&g=${state.guests}`
  }
  document.getElementById('offer-btn').onclick = () => offerSheet(p, state)
  document.getElementById('share').onclick = async () => {
    const url = `${location.origin}/stay/${p.id}`
    if (navigator.share) { try { await navigator.share({ title: `${p.name}, ${p.area} — Heritagia`, text: L(`${p.name} in ${p.area}: ${tzs(p.priceTzs)} a night`, `${p.name}, ${p.area}: ${tzs(p.priceTzs)} kwa usiku`), url }) } catch {} }
    else copy(url, L('Link', 'Kiungo'))
  }
  bindGallery(p)
  update()
}

// ------------------------------------------------------------------ booking flow
const NATIONALITIES = ['Tanzania', 'Kenya', 'Uganda', 'Rwanda', 'Burundi', 'DR Congo', 'Zambia', 'Malawi', 'Mozambique', 'South Africa', 'Nigeria', 'Ethiopia', 'Somalia', 'Zimbabwe',
  'United Kingdom', 'United States', 'Canada', 'Germany', 'France', 'Italy', 'Netherlands', 'Sweden', 'China', 'India', 'United Arab Emirates', 'Oman', 'Other']
const NATION_SW = { 'DR Congo': 'DR Kongo', Mozambique: 'Msumbiji', 'South Africa': 'Afrika Kusini', 'United Kingdom': 'Uingereza', 'United States': 'Marekani', Canada: 'Kanada',
  Germany: 'Ujerumani', France: 'Ufaransa', Italy: 'Italia', Netherlands: 'Uholanzi', Sweden: 'Uswidi', 'United Arab Emirates': 'Falme za Kiarabu', Other: 'Nyingine' }
const nation = n => lang === 'sw' ? NATION_SW[n] || n : n
const ID_TYPES_ALL = { nida: ['NIDA card', 'Kitambulisho cha NIDA'], passport: ['Passport', 'Pasipoti'], driving_licence: ['Driving licence', 'Leseni ya udereva'], voter_id: ['Voter ID', 'Kadi ya mpiga kura'] }
const idTypes = () => Object.entries(ID_TYPES_ALL).map(([k, [en, sw]]) => [k, L(en, sw)])
let draft = null

async function bookPage(id, q) {
  const p = await api('/api/properties/' + id)
  const checkIn = q.get('in'), checkOut = q.get('out'), guests = Number(q.get('g')) || 1
  if (!checkIn || !checkOut || nightsBetween(checkIn, checkOut) < 1) { location.hash = `#/stay/${id}`; return }
  const offerId = q.get('offer'), offerToken = q.get('ot')
  const key = `${id}|${checkIn}|${checkOut}|${guests}|${offerId || ''}`
  if (!draft || draft.key !== key) {
    const saved = JSON.parse(sessionStorage.getItem('heritagia.draft') || 'null')
    draft = { key, step: 1, details: saved?.details || { nationality: 'Tanzania' }, kyc: { idType: 'nida' }, error: '' }
  }
  const nights = nightsBetween(checkIn, checkOut)
  let qt = quote(p.priceTzs, nights, p.priceUsd)
  if (offerId) {
    const o = await api(`/api/offers/${offerId}?t=${encodeURIComponent(offerToken || '')}`)
    if (!['accepted', 'countered'].includes(o.status)) { location.hash = `#/offer/${offerId}?t=${encodeURIComponent(offerToken || '')}`; return }
    const t = o.finalNightly * nights, full = p.priceTzs * nights
    qt = { ...qt, offer: true, pct: 0, nightly: o.finalNightly, total: t, full, save: full - t, totalUsd: p.priceUsd ? Math.round(t / p.priceTzs * p.priceUsd) : 0 }
  }
  const total = qt.total
  const persist = () => sessionStorage.setItem('heritagia.draft', JSON.stringify({ details: draft.details }))

  const summary = `
    <aside class="summary">
      <div class="summary-art">${art(p)}</div>
      <div class="ticket"><div class="t-side">Heritagia</div><div class="t-body">
        <small class="mute" style="font-weight:800">${esc(p.area)}, ${esc(p.city)}</small>
        <h3>${esc(p.name)}</h3>
        <div class="mini-rows" style="margin-top:6px">
          <div><span>${L('Check-in', 'Kuingia')}</span><b>${fmt(checkIn)}</b></div><div><span>${L('Check-out', 'Kutoka')}</span><b>${fmt(checkOut)}</b></div>
          <div><span>${L('Guests', 'Wageni')}</span><b>${guests}</b></div><div><span>${nightsTxt(nights)} × ${tzs(qt.nightly)}</span><b></b></div>${qt.offer ? `<div><span>${L('Price', 'Bei')}</span><b>${L('Your agreed offer', 'Ofa mliyokubaliana')}</b></div>` : qt.save ? `<div><span>${L('Long-stay discount', 'Punguzo la muda mrefu')}</span><b>−${qt.pct}%</b></div>` : ''}
        </div>
        <div style="border-top:2.5px dashed var(--ink);margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;align-items:end">
          <span style="font-weight:800">${L('Total', 'Jumla')}</span><span><b class="display" style="font-size:30px">${tzs(total)}</b>${p.priceUsd ? `<br><small style="font-weight:700">≈ ${usd(qt.totalUsd)}</small>` : ''}${qt.save ? `<br><small style="font-weight:800;color:var(--green)">${L('You save', 'Unaokoa')} ${tzs(qt.save)}</small>` : ''}</span></div>
        <div class="barcode" style="margin-top:6px"></div>
      </div></div>
      <p style="margin-top:14px;font-size:13px;font-weight:700" class="row"><a href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">${icon('cal', 16)}</a><a href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">${L('Change dates', 'Badili tarehe')}</a></p>
    </aside>`

  const progress = s => `<div class="progress">${L(['Your details', 'Verify ID', 'Review & pay'], ['Taarifa zako', 'Kitambulisho', 'Hakiki na lipa']).map((t, i) =>
    `<div class="${i + 1 === s ? 'on' : i + 1 < s ? 'done' : ''}"><span>${i + 1 < s ? icon('check', 14) : i + 1}</span>${t}</div>`).join('')}</div>`

  function draw() {
    const s = draft.step, d = draft.details, k = draft.kyc
    let body = ''
    if (s === 1) body = `
      <h1 class="display">${L('Who’s <span class="hl">staying?</span>', 'Nani <span class="hl">anakaa?</span>')}</h1>
      <p class="sub">${L('The lead guest’s details. Your door code and directions will be sent to this email.', 'Taarifa za mgeni mkuu. Namba ya mlango na maelekezo yatatumwa kwenye barua pepe hii.')}</p>
      <form id="f" class="form-grid" novalidate>
        <div class="full"><label class="label" for="fullName">${L('Full name <small>(as on your ID)</small>', 'Jina kamili <small>(kama kwenye kitambulisho)</small>')}</label><input class="field" id="fullName" autocomplete="name" value="${esc(d.fullName)}" required></div>
        <div><label class="label" for="email">${L('Email', 'Barua pepe')}</label><input class="field" id="email" type="email" autocomplete="email" value="${esc(d.email)}" required></div>
        <div><label class="label" for="phone">${L('Mobile number <small>(for payment)</small>', 'Namba ya simu <small>(ya malipo)</small>')}</label><div class="prefix"><span>+255</span><input class="field" id="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="712 345 678" value="${esc(d.phone)}" required></div></div>
        <div><label class="label" for="nationality">${L('Nationality', 'Uraia')}</label><select class="field" id="nationality">${NATIONALITIES.map(n => `<option value="${n}" ${n === d.nationality ? 'selected' : ''}>${nation(n)}</option>`).join('')}</select></div>
        <div><label class="label" for="arrival">${L('Arrival time <small>(optional)</small>', 'Muda wa kuwasili <small>(si lazima)</small>')}</label><input class="field" id="arrival" placeholder="${L('e.g. around 8pm, flight from Arusha', 'mf. saa 2 usiku, ndege kutoka Arusha')}" value="${esc(d.arrivalNote)}"></div>
      </form>
      ${errBox(draft.error)}
      <div class="actions"><a class="btn" href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">${icon('back', 18)} ${L('Back', 'Rudi')}</a><button class="btn gold" id="next">${L('Continue', 'Endelea')} ${icon('arrow', 18)}</button></div>`
    if (s === 2) body = `
      <h1 class="display">${L('Verify your <span class="hl">ID</span>', 'Hakiki <span class="hl">kitambulisho</span>')}</h1>
      <p class="sub">${L('Required for every stay for the safety of guests and neighbours. Your documents are stored privately and only seen by our host team.', 'Kinahitajika kwa kila uhifadhi kwa usalama wa wageni na majirani. Nyaraka zako zinahifadhiwa kwa siri na zinaonwa na timu yetu pekee.')}</p>
      <div class="form-grid">
        <div class="full"><span class="label">${L('ID type', 'Aina ya kitambulisho')}</span><div class="seg" id="idtype">${idTypes().map(([v, l]) => `<button type="button" data-v="${v}" class="${k.idType === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div><label class="label" for="idNumber">${k.idType === 'nida' ? L('NIDA number', 'Namba ya NIDA') : L('ID number', 'Namba ya kitambulisho')}</label><input class="field" id="idNumber" value="${esc(k.idNumber)}" placeholder="${k.idType === 'nida' ? '19900101-12345-00001-23' : L('e.g. AB1234567', 'mf. AB1234567')}" autocomplete="off"></div>
        <div><label class="label" for="dob">${L('Date of birth', 'Tarehe ya kuzaliwa')}</label><input class="field" id="dob" type="date" max="${addDays(config.today, -365 * 18)}" value="${esc(k.dateOfBirth)}"></div>
        <div><span class="label">${L('Your ID <small>(front · photo or PDF)</small>', 'Kitambulisho <small>(mbele · picha au PDF)</small>')}</span>${dropZone('idFront', k.idFront, 'id', L('Upload ID photo or PDF', 'Pakia picha au PDF ya kitambulisho'), L('Photo with all four corners visible, or a PDF scan', 'Picha yenye pembe zote nne, au PDF iliyoskaniwa'), '', true)}</div>
        <div><span class="label">${L('Selfie <small>(face clearly visible)</small>', 'Selfie <small>(uso uonekane wazi)</small>')}</span>${dropZone('selfie', k.selfie, 'camera', L('Take or upload a selfie', 'Piga au pakia selfie'), L('On phones this opens your camera', 'Kwenye simu hufungua kamera'), 'user')}</div>
        <label class="check full"><input type="checkbox" id="consent" ${k.consent ? 'checked' : ''}><span>${L('I confirm these documents are mine and consent to Heritagia storing them to verify my identity for this booking, as set out in the <a href="#/policies/privacy" target="_blank">privacy notice</a>.', 'Nathibitisha kuwa nyaraka hizi ni zangu na ninaridhia Heritagia kuzihifadhi ili kuhakiki utambulisho wangu kwa uhifadhi huu, kama ilivyoelezwa kwenye <a href="#/policies/privacy" target="_blank">taarifa ya faragha</a>.')}</span></label>
      </div>
      ${errBox(draft.error)}
      <div class="actions"><button class="btn" id="prev">${icon('back', 18)} ${L('Back', 'Rudi')}</button><button class="btn gold" id="next">${L('Continue', 'Endelea')} ${icon('arrow', 18)}</button></div>`
    if (s === 3) body = `
      <h1 class="display">${L('Review & <span class="hl">pay</span>', 'Hakiki na <span class="hl">lipa</span>')}</h1>
      <p class="sub">${L('We’ll send a payment request to your phone. Approve it with your PIN and your stay is confirmed.', 'Tutatuma ombi la malipo kwenye simu yako. Liidhinishe kwa PIN yako na malazi yako yatathibitishwa.')}</p>
      <div class="review">
        <div><span>${L('Lead guest', 'Mgeni mkuu')}</span><b>${esc(d.fullName)}</b></div><div><span>${L('Email', 'Barua pepe')}</span><b>${esc(d.email)}</b></div>
        <div><span>${L('Nationality', 'Uraia')}</span><b>${esc(nation(d.nationality))}</b></div>
        <div><span>${L('ID', 'Kitambulisho')}</span><b>${esc(idTypes().find(x => x[0] === k.idType)?.[1])} · ${esc(k.idNumber)}</b></div>
        <div><span>${L('Stay', 'Malazi')}</span><b>${esc(p.name)} · ${nightsTxt(nights)}, ${guestsTxt(guests)}</b></div>
        <div><span>${L('Dates', 'Tarehe')}</span><b>${fmtLong(checkIn)} → ${fmtLong(checkOut)}</b></div>
        ${qt.save ? `<div><span>${qt.offer ? L('Agreed offer', 'Ofa mliyokubaliana') : L('Long-stay discount', 'Punguzo la muda mrefu')}</span><b style="color:var(--green)">${qt.offer ? `${tzs(qt.nightly)}/${L('night', 'usiku')}` : `−${qt.pct}%`} · ${L('you save', 'unaokoa')} ${tzs(qt.save)}</b></div>` : ''}
        <div style="background:color-mix(in srgb,var(--gold) 25%,var(--paper))"><span style="color:var(--ink);font-weight:800">${L('Total to pay', 'Jumla ya kulipa')}</span><b style="font-size:18px">${tzs(total)}</b></div>
      </div>
      <div style="margin-top:22px"><label class="label" for="payPhone">${L('Pay with mobile money number', 'Lipa kwa namba ya pesa ya simu')}</label>
        <div class="prefix"><span>+255</span><input class="field" id="payPhone" type="tel" inputmode="tel" value="${esc(draft.payPhone ?? d.phone)}"></div>
        <div class="nets" style="margin-top:12px"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
      </div>
      <div class="house-rules"><b>${L('House rules', 'Sheria za nyumba')}</b>
        <ul>${rules().map(([ic, t]) => `<li>${icon(ic, 18)} ${t}</li>`).join('')}</ul>
        <label class="check"><input type="checkbox" id="rules" ${draft.rules ? 'checked' : ''}><span>${L('I agree to the house rules, the <a href="#/policies/cancellation" target="_blank">cancellation policy</a> and the <a href="#/policies/damage" target="_blank">damage terms</a>. Breaking the rules can end the stay without a refund.', 'Nakubali sheria za nyumba, <a href="#/policies/cancellation" target="_blank">sera ya kughairi</a> na <a href="#/policies/damage" target="_blank">masharti ya uharibifu</a>. Kuvunja sheria kunaweza kusitisha malazi bila kurejeshewa pesa.')}</span></label>
      </div>
      ${config.payments.provider === 'demo' ? `<div class="note" style="margin-top:18px">${icon('info', 18)}<span>${L('Demo mode: no real money moves; the payment confirms itself after a few seconds. Add an nTZS API key to take real payments.', 'Hali ya majaribio: hakuna pesa halisi inayotumwa; malipo yanajithibitisha baada ya sekunde chache.')}</span></div>` : ''}
      ${!config.payments.enabled ? `<div class="note" style="margin-top:18px">${icon('info', 18)}<span>${L('Online payments are not switched on yet.', 'Malipo ya mtandaoni bado hayajawashwa.')}</span></div>` : ''}
      ${errBox(draft.error)}
      <div class="actions"><button class="btn" id="prev">${icon('back', 18)} ${L('Back', 'Rudi')}</button><button class="btn green" id="pay" ${config.payments.enabled ? '' : 'disabled'}>${icon('lock', 18)} ${L('Pay', 'Lipa')} ${tzs(total)}</button></div>
      <p class="mute" style="font-size:13px;font-weight:600;margin-top:14px">${L('Payments are processed in Tanzanian shillings through nTZS. Questions?', 'Malipo yanafanyika kwa shilingi za Tanzania kupitia nTZS. Maswali?')} <a href="${waLink(L('Hi Heritagia, I have a question about my booking.', 'Habari Heritagia, nina swali kuhusu uhifadhi wangu.'))}" target="_blank" rel="noopener">WhatsApp ${esc(supportPhone())}</a></p>`
    const anim = draft.shown !== s ? 'fade-in' : ''; draft.shown = s
    $app.innerHTML = `<div class="wrap ${anim}"><div class="crumbs"><a href="#/stay/${p.id}">${icon('back', 18)} ${esc(p.name)}</a></div><div class="flow"><div>${progress(s)}${body}</div>${summary}</div></div>`
    bind()
  }

  function bind() {
    const $ = id => document.getElementById(id)
    if ($('prev')) $('prev').onclick = () => { draft.error = ''; draft.step--; draw(); scrollTo({ top: 0 }) }
    if (draft.step === 1) {
      $('f').onsubmit = e => { e.preventDefault(); $('next').click() }
      $('next').onclick = () => {
        const d = draft.details
        Object.assign(d, { fullName: $('fullName').value.trim(), email: $('email').value.trim(), phone: $('phone').value.trim(), nationality: $('nationality').value, arrivalNote: $('arrival').value.trim() })
        persist()
        const bad = !d.fullName || d.fullName.length < 3 ? ['fullName', L('Enter your full name as it appears on your ID.', 'Andika jina lako kamili kama lilivyo kwenye kitambulisho.')]
          : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email) ? ['email', L('Enter a valid email — your access details are sent there.', 'Andika barua pepe sahihi — maelezo ya kuingia yatatumwa huko.')]
          : !validPhone(d.phone) ? ['phone', L('Enter a Tanzanian mobile number, e.g. 0712 345 678.', 'Andika namba ya simu ya Tanzania, mf. 0712 345 678.')] : null
        if (bad) { draft.error = bad[1]; draw(); document.getElementById(bad[0]).classList.add('bad'); document.getElementById(bad[0]).focus(); return }
        if (d.nationality !== 'Tanzania' && draft.kyc.idType === 'nida') draft.kyc.idType = 'passport'
        draft.error = ''; draft.step = 2; draw(); scrollTo({ top: 0 })
      }
    }
    if (draft.step === 2) {
      const k = draft.kyc
      const keep = () => Object.assign(k, { idNumber: $('idNumber').value.trim(), dateOfBirth: $('dob').value, consent: $('consent').checked })
      $('idtype').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; keep(); k.idType = b.dataset.v; draw() }
      for (const name of ['idFront', 'selfie']) {
        const zone = document.querySelector(`[data-zone="${name}"]`), input = zone.querySelector('input')
        input.onchange = async () => {
          const f = input.files[0]; if (!f) return
          keep()
          try { k[name] = name === 'idFront' && isPdf(f) ? await readPdf(f) : await resizeImage(f); draft.error = '' } catch (e) { draft.error = e.message }
          draw()
        }
        zone.ondragover = e => { e.preventDefault(); zone.classList.add('over') }
        zone.ondragleave = () => zone.classList.remove('over')
      }
      $('next').onclick = () => {
        keep()
        const age = k.dateOfBirth ? nightsBetween(k.dateOfBirth, config.today) / 365.25 : 0
        const bad = (k.idNumber || '').length < 5 ? L('Enter your ID number.', 'Andika namba ya kitambulisho.') : !k.dateOfBirth ? L('Enter your date of birth.', 'Weka tarehe ya kuzaliwa.') : age < 18 ? L('The lead guest must be 18 or older.', 'Mgeni mkuu lazima awe na miaka 18 au zaidi.')
          : !k.idFront ? L('Add a photo of your ID.', 'Weka picha ya kitambulisho.') : !k.selfie ? L('Add a selfie so we can match it to your ID.', 'Weka selfie ili tuilinganishe na kitambulisho.') : !k.consent ? L('Please tick the consent box.', 'Tafadhali weka alama kwenye kisanduku cha ridhaa.') : ''
        draft.error = bad
        if (!bad) { draft.step = 3; scrollTo({ top: 0 }) }
        draw()
      }
    }
    if (draft.step === 3) {
      $('pay').onclick = async () => {
        draft.payPhone = $('payPhone').value.trim(); draft.rules = $('rules').checked
        if (!draft.rules) { draft.error = L('Please agree to the house rules: no smoking and no parties.', 'Tafadhali kubali sheria za nyumba: hakuna kuvuta sigara wala sherehe.'); return draw() }
        if (!validPhone(draft.payPhone)) { draft.error = L('Enter the Tanzanian mobile money number to charge, e.g. 0712 345 678.', 'Andika namba ya pesa ya simu ya Tanzania itakayolipa, mf. 0712 345 678.'); return draw() }
        const btn = $('pay'); btn.disabled = true; btn.innerHTML = `${spin} ${L('Holding your dates…', 'Tunashikilia tarehe zako…')}`
        try {
          if (!draft.created) {
            const d = draft.details
            draft.created = await api('/api/bookings', { method: 'POST', body: {
              propertyId: p.id, checkIn, checkOut, guests, fullName: d.fullName, email: d.email, phone: d.phone, nationality: d.nationality, arrivalNote: d.arrivalNote, kyc: draft.kyc, rulesAccepted: true, lang, offer: offerId ? { id: offerId, token: offerToken } : undefined } })
            store.save({ ref: draft.created.ref, token: draft.created.token, property: p.name, checkIn, checkOut })
          }
          btn.innerHTML = `${spin} ${L('Sending request to your phone…', 'Tunatuma ombi kwenye simu yako…')}`
          const { ref, token } = draft.created
          await api(`/api/bookings/${ref}/pay`, { method: 'POST', body: { token, phone: draft.payPhone } })
          draft = null; sessionStorage.removeItem('heritagia.draft')
          location.hash = `#/booking/${ref}?t=${encodeURIComponent(token)}`
        } catch (e) {
          if (draft.created && e.code !== 'dates_taken') { // booking exists; continue payment from the booking page
            const { ref, token } = draft.created; draft = null
            location.hash = `#/booking/${ref}?t=${encodeURIComponent(token)}&e=${encodeURIComponent(e.message)}`; return
          }
          draft.error = e.message; draw()
        }
      }
    }
  }
  draw()
}

const validPhone = raw => { const d = String(raw || '').replace(/\D/g, ''); const n = d.startsWith('255') ? d : d.startsWith('0') ? '255' + d.slice(1) : d.length === 9 ? '255' + d : d; return /^255[67]\d{8}$/.test(n) }

const dropZone = (name, value, ic, title, hint, capture, pdf) => {
  const input = `<input type="file" accept="${pdf ? 'image/*,application/pdf,.pdf' : 'image/*'}" ${capture ? `capture="${capture}"` : ''}>`
  if (!value) return `<label class="drop" data-zone="${name}"><span class="ic">${icon(ic, 26)}</span><b>${title}</b><small>${hint}</small>${input}</label>`
  const preview = value.startsWith('data:application/pdf')
    ? `<span class="pdf-tile"><b>PDF</b><small>${esc(value.fileName || L('ID document', 'Hati ya kitambulisho'))}</small></span>`
    : `<img src="${value}" alt="">`
  return `<label class="drop has" data-zone="${name}">${preview}<span class="chip ink redo">${icon('camera', 14)} ${L('Replace', 'Badilisha')}</span>${input}</label>`
}

/** An ID scan as a PDF: kept as-is (max 2 MB). */
function readPdf(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) return reject(new Error(L('That PDF is too large (max 2 MB). Try a photo of your ID instead.', 'PDF hiyo ni kubwa mno (isizidi MB 2). Jaribu picha ya kitambulisho badala yake.')))
    const r = new FileReader()
    r.onload = () => resolve(Object.assign(new String(String(r.result).replace(/^data:[^;]*;/, 'data:application/pdf;')), { fileName: file.name }))
    r.onerror = () => reject(new Error(L('We couldn’t read that PDF. Please try again.', 'Hatukuweza kusoma PDF hiyo. Tafadhali jaribu tena.')))
    r.readAsDataURL(file)
  })
}
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

function resizeImage(file, max = 1400) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error(L('Please choose a photo (JPG or PNG).', 'Tafadhali chagua picha (JPG au PNG).')))
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height))
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * s), height: Math.round(img.height * s) })
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(L('We couldn’t read that photo. Try a JPG or PNG (iPhone: Settings › Camera › Formats › Most Compatible).', 'Hatukuweza kusoma picha hiyo. Jaribu JPG au PNG (iPhone: Settings › Camera › Formats › Most Compatible).'))) }
    img.src = url
  })
}

// ------------------------------------------------------------------ booking status
async function bookingPage(ref, q) {
  const token = q.get('t')
  if (!token) { location.hash = '#/find'; return }
  let initialErr = q.get('e') || '', celebrated = false, timer = null, tick = null, shown = ''
  setCleanup(() => { clearTimeout(timer); clearInterval(tick) })

  async function load() {
    const b = await api(`/api/bookings/${ref}?t=${encodeURIComponent(token)}`)
    store.save({ ref: b.ref, token, property: b.property.name, checkIn: b.checkIn, checkOut: b.checkOut })
    draw(b)
    clearTimeout(timer)
    const waiting = b.status === 'awaiting_payment' && b.payment?.status === 'pending'
    if (waiting || (b.status === 'paid' && !b.access && b.kycStatus === 'pending')) timer = setTimeout(load, waiting ? 3000 : 15000)
  }

  function draw(b) {
    clearInterval(tick)
    const p = b.property
    const head = `<div class="crumbs"><a href="#/find">${icon('back', 18)} ${L('My bookings', 'Uhifadhi wangu')}</a><span class="mute">/</span><span>${esc(b.ref)}</span></div>`
    if (b.status === 'paid' && b.access) return drawConfirmed(b, head)
    let main = ''
    if (b.status === 'paid') main = `
      <span class="stamp green" style="transform:rotate(-4deg)">${L('Paid', 'Imelipwa')}</span>
      <h1 class="display" style="margin-top:20px">${L('We’re checking <span class="hl">your ID</span>', 'Tunahakiki <span class="hl">kitambulisho</span>')}</h1>
      <p class="sub" style="margin-top:10px">${L('Payment received — thank you! Our team is verifying your ID now. Your door code and Wi-Fi details will appear here and in your email as soon as that’s done.', 'Malipo yamepokelewa — asante! Timu yetu inahakiki kitambulisho chako sasa. Namba ya mlango na maelezo ya Wi-Fi yataonekana hapa na kwenye barua pepe mara tu tukimaliza.')}</p>
      ${b.kycStatus === 'rejected' ? errBox(L('We couldn’t verify your ID. Our team will contact you on ', 'Hatukuweza kuhakiki kitambulisho chako. Timu yetu itawasiliana nawe kupitia ') + b.phone + '.') : ''}`
    else if (b.status === 'cancelled') main = `<span class="stamp">${L('Cancelled', 'Imeghairiwa')}</span><h1 class="display" style="margin-top:20px">${L('This booking was cancelled', 'Uhifadhi huu ulighairiwa')}</h1><p class="sub">${L('Questions? Reply to your booking email and we’ll help.', 'Maswali? Jibu barua pepe ya uhifadhi wako tutakusaidia.')}</p><a class="btn gold" href="#/stays">${L('Find another stay', 'Tafuta malazi mengine')}</a>`
    else {
      const pending = b.payment?.status === 'pending'
      const failed = b.payment?.status === 'failed'
      const expired = b.status === 'expired'
      main = pending ? `
        <div class="phone-anim"><div class="ring"></div><div class="ph"><div class="pin"><i></i><i></i><i></i><i></i></div></div></div>
        <h1 class="display" style="text-align:center">${L('Check your <span class="hl">phone</span>', 'Angalia <span class="hl">simu yako</span>')}</h1>
        <p class="sub" style="text-align:center;margin:12px auto 20px">${lang === 'sw' || !b.payment.instructions ? L('Approve the mobile money prompt with your PIN.', 'Idhinisha ombi la malipo kwa PIN yako.') : esc(b.payment.instructions)}<br>${L(`Sent to <b>+${esc(b.payment.phone)}</b> for <b>${tzs(b.amountTzs)}</b>.`, `Limetumwa kwa <b>+${esc(b.payment.phone)}</b> kwa <b>${tzs(b.amountTzs)}</b>.`)}</p>
        <div class="note">${icon('clock', 18)}<span>${L('The prompt can take <b>up to 30 seconds</b> to reach your phone — please wait for it and don’t pay twice. This page updates by itself once you approve. No prompt after a minute? Dial your network’s USSD menu to check pending approvals.', 'Ombi linaweza kuchukua <b>hadi sekunde 30</b> kufika kwenye simu yako — tafadhali subiri na usilipe mara mbili. Ukurasa huu unajisasisha wenyewe ukishaidhinisha. Hakuna ombi baada ya dakika moja? Piga menyu ya USSD ya mtandao wako kuangalia maombi yanayosubiri.')}</span></div>`
        : `
        <h1 class="display">${expired ? L('Your hold <span class="hl red">expired</span>', 'Muda wa kushikilia <span class="hl red">umeisha</span>') : failed ? L('Payment <span class="hl red">didn’t go through</span>', 'Malipo <span class="hl red">hayakufanikiwa</span>') : L('Complete your <span class="hl">payment</span>', 'Kamilisha <span class="hl">malipo</span>')}</h1>
        <p class="sub" style="margin-top:10px">${expired ? L('The 30-minute hold on your dates ran out. If the dates are still free, paying now re-holds them.', 'Dakika 30 za kushikilia tarehe zako zimeisha. Kama tarehe bado ziko wazi, ukilipa sasa zitashikiliwa tena.') : failed ? L('The request was declined, cancelled or timed out. You can try again — with the same or another number.', 'Ombi lilikataliwa, lilighairiwa au muda uliisha. Unaweza kujaribu tena — kwa namba ileile au nyingine.') : L('Your dates are held. Pay by mobile money to confirm.', 'Tarehe zako zimeshikiliwa. Lipa kwa pesa ya simu kuthibitisha.')}
          ${!expired && b.holdUntil ? `<br>${L('Dates held for', 'Tarehe zimeshikiliwa kwa')} <span class="countdown" id="cd"></span>` : ''}</p>
        ${errBox(initialErr)}
        <div class="paybox card" style="margin-top:18px">
          <div><label class="label" for="payPhone">${L('Mobile money number', 'Namba ya pesa ya simu')}</label><div class="prefix"><span>+255</span><input class="field" id="payPhone" type="tel" inputmode="tel" value="${esc(b.payment?.phone?.replace(/^255/, '0') || b.phone.replace(/^255/, '0'))}"></div></div>
          <div class="nets"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
          <button class="btn green block" id="pay">${icon('lock', 18)} ${L('Pay', 'Lipa')} ${tzs(b.amountTzs)}</button>
        </div>`
    }
    const anim = shown !== b.status + (b.payment?.status || '') ? 'fade-in' : ''; shown = b.status + (b.payment?.status || '')
    $app.innerHTML = `<div class="wrap ${anim}">${head}<div class="flow"><div>${main}</div>${bookingTicket(b)}</div></div>`
    initialErr = ''
    const cd = document.getElementById('cd')
    if (cd) {
      const upd = () => { const ms = b.holdUntil - Date.now(); if (ms <= 0) { clearInterval(tick); return load() } cd.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` }
      upd(); tick = setInterval(upd, 1000)
    }
    const pay = document.getElementById('pay')
    if (pay) pay.onclick = async () => {
      const phone = document.getElementById('payPhone').value
      if (!validPhone(phone)) { initialErr = L('Enter a Tanzanian mobile money number, e.g. 0712 345 678.', 'Andika namba ya pesa ya simu ya Tanzania, mf. 0712 345 678.'); return draw(b) }
      pay.disabled = true; pay.innerHTML = `${spin} ${L('Sending request…', 'Tunatuma ombi…')}`
      try { draw(await api(`/api/bookings/${b.ref}/pay`, { method: 'POST', body: { token, phone } })); timer = setTimeout(load, 3000) }
      catch (e) { initialErr = e.message; draw(b) }
    }
  }

  function drawConfirmed(b, head) {
    const a = b.access, p = b.property
    $app.innerHTML = `<div class="wrap confirmed fade-in">${head}
      <div class="conf-head"><span class="stamp green" style="transform:rotate(-8deg);font-size:34px">${L('Paid', 'Imelipwa')}</span><div><span class="kicker"><i></i> ${L('Booking', 'Uhifadhi')} ${esc(b.ref)}</span><h1 class="display" style="margin-top:10px">Karibu, <span class="hl">${esc(b.fullName.split(' ')[0])}</span></h1></div></div>
      <div class="access">
        <div style="display:grid;gap:22px">
          <div class="key-card">
            <small>${L('Your door code', 'Namba ya siri ya mlango')}</small>
            <div class="flap big flip">${String(a.doorCode).split('').map(c => `<i>${esc(c)}</i>`).join('')}</div>
            <button class="copy" data-copy="${esc(a.doorCode)}" data-what="${L('Door code', 'Namba ya mlango')}">${icon('copy', 15)} ${L('Copy code', 'Nakili namba')}</button>
            <div class="wifi">
              <div><small style="margin:0">${L('Wi-Fi network', 'Mtandao wa Wi-Fi')}</small><b>${esc(a.wifiSsid)}</b><button class="copy" data-copy="${esc(a.wifiSsid)}" data-what="${L('Network name', 'Jina la mtandao')}">${icon('copy', 14)} ${L('Copy', 'Nakili')}</button></div>
              <div><small style="margin:0">${L('Wi-Fi password', 'Nenosiri la Wi-Fi')}</small><b>${esc(a.wifiPassword)}</b><button class="copy" data-copy="${esc(a.wifiPassword)}" data-what="${L('Password', 'Nenosiri')}">${icon('copy', 14)} ${L('Copy', 'Nakili')}</button></div>
            </div>
          </div>
          <div class="info-list">
            <div class="info"><span class="ic">${icon('pin')}</span><div class="grow"><small>${L('Address', 'Anwani')}</small><b>${esc(a.address)}</b>${a.mapsUrl ? `<p><a href="${esc(a.mapsUrl)}" target="_blank" rel="noopener">${L('Open in Maps', 'Fungua ramani')}</a></p>` : ''}</div></div>
            <div class="info"><span class="ic" style="background:var(--sky)">${icon('door')}</span><div><small>${L('How to get in', 'Jinsi ya kuingia')}</small><p>${esc(lang === 'sw' && a.notesSw || a.notes)}</p></div></div>
          </div>
        </div>
        <div style="display:grid;gap:18px">
          ${bookingTicket(b, true)}
          <div class="dl-row"><button class="btn gold" id="dl-pdf">${icon('download', 18)} ${L('Download PDF', 'Pakua PDF')}</button><button class="btn" id="dl-png">${icon('camera', 18)} ${L('Save image', 'Hifadhi picha')}</button></div>
          <div class="info"><span class="ic" style="background:var(--mint)">${icon('clock')}</span><div><small>${L('Check-in / out', 'Kuingia / kutoka')}</small><b>${L(`${fmt(b.checkIn)} from ${esc(a.checkinTime)}`, `${fmt(b.checkIn)} kuanzia ${esc(a.checkinTime)}`)}</b><p>${L(`Check out ${fmt(b.checkOut)} by ${esc(a.checkoutTime)}`, `Toka ${fmt(b.checkOut)} kabla ya ${esc(a.checkoutTime)}`)}</p></div></div>
          <div class="info"><span class="ic" style="background:var(--pink)">${icon('chat')}</span><div class="grow"><small>${L('Support · call or WhatsApp', 'Msaada · piga simu au WhatsApp')}</small><b>${esc(a.hostPhone || supportPhone())}</b><p>${L('Anything at all, day or night.', 'Lolote lile, mchana au usiku.')}</p>
            <div class="row" style="margin-top:10px;flex-wrap:wrap"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/${esc((a.hostPhone || supportPhone()).replace(/\D/g, ''))}?text=${encodeURIComponent(L(`Hi, this is ${b.fullName} — booking ${b.ref} at ${p.name}.`, `Habari, mimi ni ${b.fullName} — uhifadhi ${b.ref} ${p.name}.`))}">${icon('chat', 16)} WhatsApp</a>
            <a class="btn small" href="tel:${esc((a.hostPhone || supportPhone()).replace(/[^\d+]/g, ''))}">${icon('phone', 16)} ${L('Call', 'Piga')}</a></div></div></div>
          <div class="info"><span class="ic" style="background:color-mix(in srgb,var(--red) 18%,var(--paper))">${icon('nosmoke')}</span><div><small>${L('House rules', 'Sheria za nyumba')}</small><p>${rules().map(r => r[1]).join(' · ')}</p></div></div>
          <p class="mute" style="font-size:13.5px;font-weight:600">${L(`We’ve also emailed these details to <b>${esc(b.email)}</b>. Keep this page private — anyone with the link can see your door code.`, `Tumetuma pia maelezo haya kwa <b>${esc(b.email)}</b>. Weka ukurasa huu siri — yeyote mwenye kiungo anaweza kuona namba yako ya mlango.`)}</p>
        </div>
      </div></div>`
    document.querySelectorAll('[data-copy]').forEach(el => el.onclick = () => copy(el.dataset.copy, el.dataset.what))
    for (const kind of ['pdf', 'png']) document.getElementById('dl-' + kind).onclick = async e => {
      const btn = e.currentTarget, label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `${spin} ${L('Preparing…', 'Inaandaa…')}`
      try {
        const { downloadConfirmation } = await import('./confirmation.js')
        await downloadConfirmation(b, kind, { support: supportPhone(), host: location.host, lang })
        toast(kind === 'pdf' ? L('Confirmation downloaded', 'Uthibitisho umepakuliwa') : L('Image saved', 'Picha imehifadhiwa'))
      } catch (err) { console.error(err); toast(L('Could not create the file. Please try again.', 'Imeshindikana kutengeneza faili. Tafadhali jaribu tena.')) }
      btn.disabled = false; btn.innerHTML = label
    }
    if (!celebrated && b.paidAt && Date.now() - b.paidAt < 5 * 60_000) { celebrated = true; confetti() }
  }

  await load()
}

const bookingTicket = (b, compact) => {
  const p = b.property
  const status = { paid: ['green', L('Confirmed', 'Imethibitishwa')], awaiting_payment: ['gold', L('Awaiting payment', 'Inasubiri malipo')], expired: ['red', L('Hold expired', 'Muda umeisha')], cancelled: ['red', L('Cancelled', 'Imeghairiwa')] }[b.status] || ['', b.status]
  return `<aside class="${compact ? '' : 'summary'}">
    ${compact ? '' : `<div class="summary-art">${art(p)}</div>`}
    <div class="ticket"><div class="t-side">Heritagia</div><div class="t-body">
      <div class="row" style="justify-content:space-between"><small class="mute" style="font-weight:800">${esc(p.area)}, ${esc(p.city)}</small><span class="chip ${status[0]}">${status[1]}</span></div>
      <h3 class="display" style="font-size:30px">${esc(p.name)}</h3>
      <div class="mini-rows"><div><span>${L('Check-in', 'Kuingia')}</span><b>${fmtLong(b.checkIn)}</b></div><div><span>${L('Check-out', 'Kutoka')}</span><b>${fmtLong(b.checkOut)}</b></div>
        <div><span>${L('Guests', 'Wageni')}</span><b>${b.guests}</b></div><div><span>${L('Nights', 'Usiku')}</span><b>${b.nights}</b></div>${b.offer ? `<div><span>${L('Price', 'Bei')}</span><b>${L('Agreed offer', 'Ofa mliyokubaliana')}</b></div>` : b.discountPct ? `<div><span>${L('Long-stay discount', 'Punguzo la muda mrefu')}</span><b>−${b.discountPct}%</b></div>` : ''}<div><span>${L('Total', 'Jumla')}</span><b>${tzs(b.amountTzs)}</b></div></div>
      <div class="barcode" style="margin-top:8px"></div>
    </div><div class="t-no">${esc(b.ref)}</div></div>
  </aside>`
}

// ------------------------------------------------------------------ find booking
async function findPage() {
  const mine = store.bookings
  $app.innerHTML = `<div class="narrow fade-in">
    <h1 class="display" style="font-size:clamp(52px,8vw,80px)">${L('Find your <span class="hl">booking</span>', 'Tafuta <span class="hl">uhifadhi</span>')}</h1>
    <p class="mute" style="font-weight:600;margin:12px 0 26px">${L('Enter the reference from your email (it starts with HRT-) and the email you booked with.', 'Andika namba ya uhifadhi kutoka kwenye barua pepe yako (inaanza na HRT-) na barua pepe uliyotumia.')}</p>
    <form class="card" id="f" style="display:grid;gap:16px">
      <div><label class="label" for="ref">${L('Booking reference', 'Namba ya uhifadhi')}</label><input class="field" id="ref" placeholder="HRT-XXXXXX" autocapitalize="characters" style="text-transform:uppercase"></div>
      <div><label class="label" for="em">${L('Email', 'Barua pepe')}</label><input class="field" id="em" type="email" autocomplete="email"></div>
      <div id="e"></div>
      <button class="btn gold block">${icon('search', 18)} ${L('Find booking', 'Tafuta uhifadhi')}</button>
    </form>
    ${mine.length ? `<h3 class="h3">${L('On this device', 'Kwenye kifaa hiki')}</h3><div style="display:grid;gap:12px">${mine.map(m => `
      <a class="info" style="text-decoration:none" href="#/booking/${esc(m.ref)}?t=${encodeURIComponent(m.token)}"><span class="ic">${icon('key')}</span><div class="grow"><small>${esc(m.ref)}</small><b>${esc(m.property)}</b><p>${fmt(m.checkIn)} → ${fmt(m.checkOut)}</p></div>${icon('right')}</a>`).join('')}</div>` : ''}
  </div>`
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault()
    const btn = e.target.querySelector('button'); btn.disabled = true
    try {
      const r = await api('/api/bookings/find', { method: 'POST', body: { ref: document.getElementById('ref').value.trim(), email: document.getElementById('em').value.trim() } })
      location.hash = `#/booking/${r.ref}?t=${encodeURIComponent(r.token)}`
    } catch (err) { document.getElementById('e').innerHTML = errBox(err.message); btn.disabled = false }
  }
}

// ------------------------------------------------------------------ confetti
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const c = Object.assign(document.createElement('canvas'), { className: 'confetti', width: innerWidth, height: innerHeight })
  document.body.append(c)
  const ctx = c.getContext('2d'), colors = ['#f5b800', '#e5452b', '#12805c', '#8ec1ff', '#ff9fb6', '#141414']
  const parts = Array.from({ length: 160 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35, vx: (Math.random() - .5) * 16, vy: -Math.random() * 14 - 4, s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: colors[Math.random() * colors.length | 0] }))
  let f = 0
  ;(function step() {
    ctx.clearRect(0, 0, c.width, c.height)
    for (const p of parts) { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.strokeStyle = '#141414'; ctx.lineWidth = 1.5; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.5); ctx.strokeRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.5); ctx.restore() }
    if (++f < 170) requestAnimationFrame(step); else c.remove()
  })()
}

// ------------------------------------------------------------------ boot
api('/api/config').then(c => { config = c }).catch(() => {}).finally(() => {
  const wa = document.getElementById('support-fab'), ft = document.getElementById('support-footer')
  const helpLink = () => { if (wa) wa.href = waLink(L('Hi Heritagia, I need some help.', 'Habari Heritagia, naomba msaada.')) }
  helpLink()
  if (ft) { ft.href = 'tel:' + supportPhone().replace(/[^\d+]/g, ''); ft.textContent = supportPhone() }
  const switchTo = l => { if (l === lang) return; setLang(l); helpLink(); render() }
  document.getElementById('lang-btn')?.addEventListener('click', () => switchTo(lang === 'sw' ? 'en' : 'sw'))
  document.querySelectorAll('[data-lang]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); switchTo(a.dataset.lang); scrollTo({ top: 0 }) }))
  render()
})
