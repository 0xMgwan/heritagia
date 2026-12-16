import { icon, illustration } from './art.js'
import { quote, DISCOUNTS, MAX_ONLINE_NIGHTS } from './pricing.js'
import { POLICIES, UPDATED, CANCEL } from './policies.js'

// Shareable links (/stay/kawe) carry link-preview tags from the server; the app itself runs on #/ routes.
{ const m = /^\/stay\/([\w-]+)\/?$/.exec(location.pathname); if (m) history.replaceState(null, '', `/${location.search}#/stay/${m[1]}`) }

const $app = document.getElementById('app')
document.getElementById('yr').textContent = new Date().getFullYear()

// ------------------------------------------------------------------ utils
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const tzs = n => 'TZS ' + Number(n).toLocaleString('en-US')
const usd = n => '$' + Number(n).toLocaleString('en-US')
const D = s => new Date(s + 'T00:00:00Z')
const iso = d => d.toISOString().slice(0, 10)
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000))
const nightsBetween = (a, b) => Math.round((D(b) - D(a)) / 86400000)
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => D(s).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' })
const fmtLong = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong. Please try again.'); e.code = data.code; e.status = res.status; throw e }
  return data
}

function toast(msg) {
  document.querySelector('.toast')?.remove()
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg })
  document.body.append(t); setTimeout(() => t.remove(), 2600)
}
async function copy(text, what) { try { await navigator.clipboard.writeText(text); toast(`${what} copied`) } catch { toast(text) } }

/** A stay's first photo (themed frame) or, until photos exist, its illustration. */
const art = (p, { hover = false } = {}) => p.photos?.length
  ? `<div class="photo${hover && p.photos[1] ? ' swap' : ''}"><img src="${esc(p.photos[0].src)}" alt="${esc(p.photos[0].alt)}" loading="lazy">${hover && p.photos[1] ? `<img class="alt" src="${esc(p.photos[1].src)}" alt="" loading="lazy">` : ''}</div>`
  : illustration(p.id, p.color)
const supportPhone = () => config.support || '+255 693 758 590'
const waLink = text => `https://wa.me/${supportPhone().replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`
const RULES = [['nosmoke', 'No smoking anywhere in the apartment'], ['noparty', 'No parties or events'], ['guests', 'Only registered guests stay overnight']]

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
      try { await fn(...m.slice(1), q) } catch (e) { console.error(e); $app.innerHTML = `<div class="narrow empty">${errBox(e.message)}<p style="margin-top:20px"><a class="btn" href="#/">Back home</a></p></div>` }
      return
    }
  }
  $app.innerHTML = `<div class="narrow empty"><h1 class="display" style="font-size:64px">Not found</h1><p class="mute" style="margin:12px 0 24px">That page doesn't exist.</p><a class="btn gold" href="#/">Back home</a></div>`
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
      <h1 class="display">Stay like you <span class="hl">belong</span> here.</h1>
      <p class="lead">Serviced apartments in Kawe and Dodoma — air conditioning, hot water, private parking and 24/7 security. Verify your ID once, pay by mobile money, and your door code lands in your inbox.</p>
      <div class="ctas">
        <a class="btn gold" href="#/stays">${icon('search')} See the stays</a>
        <a class="btn" href="#/how">How it works</a>
      </div>
      <div class="proof">
        <div><span>${icon('phone', 18)}</span> M-Pesa, Airtel, Mixx, HaloPesa</div>
        <div><span>${icon('key', 18)}</span> Self check-in</div>
        <div><span>${icon('security', 18)}</span> Gated & guarded</div>
      </div>
    </div>
    <div class="postcards">
      ${a ? postcard(a, 'a') : ''}${b ? postcard(b, 'b') : ''}
      ${a ? `<div class="price-tag"><span class="stamp">${tzs(a.priceTzs).replace('TZS ', 'TZS&nbsp;')}<small>per night · ${esc(a.area)}</small></span></div>` : ''}
    </div>
  </div>
  <div class="marquee"><div class="track">${Array(2).fill(['Air conditioning', 'Heaters', 'Private parking', '24/7 security', 'Fast Wi-Fi', 'Pay by mobile money', 'Instant door code', 'Kawe', 'Dodoma'].map(t => `<span>${t}</span>`).join('')).join('')}</div></div>

  <section class="block" id="stays"><div class="wrap">
    <div class="sec-head"><h2 class="display">Pick your <span class="hl">stay</span></h2><p>Two homes, one easy booking. Prices are per night and include every amenity listed.</p></div>
    <div class="stays">${props.map(stayCard).join('')}</div>
  </div></section>

  <section class="block calc-band" id="calc"><div class="wrap calc-wrap">
    <div>
      <span class="kicker"><i></i> Kikokotoo cha kukaa</span>
      <h2 class="display" style="font-size:clamp(46px,6vw,78px);margin:16px 0 14px">Stay longer, <span class="hl">pay less.</span></h2>
      <p class="mute" style="font-weight:600;max-width:460px">Every night you add brings the nightly price down. Dial in your stay and see exactly what you’d pay — the discount is applied automatically when you book.</p>
      <div class="tiers" id="tiers"></div>
    </div>
    <div id="calc-device"></div>
  </div></section>

  <section class="block" id="how" style="padding-top:20px"><div class="wrap">
    <div class="sec-head"><h2 class="display">Five steps to your <span class="hl red">keys</span></h2><p>No back-and-forth on WhatsApp. Everything happens here, in about three minutes.</p></div>
    <div class="steps">
      ${[['cal', 'Pick dates', 'Choose your stay and see which nights are free, live.', '#f5b800'],
         ['users', 'Your details', 'Name, email and the phone you’ll pay with.', '#8ec1ff'],
         ['id', 'Verify ID', 'A photo of your NIDA, passport or licence plus a quick selfie.', '#ff9fb6'],
         ['phone', 'Pay', 'Approve the mobile-money prompt on your phone. Paid in TZS via nTZS.', '#7ed6a8'],
         ['key', 'Get keys', 'Door code, Wi-Fi and directions arrive the moment payment clears.', '#e5452b']]
        .map(([ic, h, p, c], i) => `<div class="step"><div class="n" style="background:${c};${i === 4 ? 'color:#fff' : ''}">${icon(ic, 22)}</div><h4>${i + 1}. ${h}</h4><p>${p}</p></div>`).join('')}
    </div>
  </div></section>

  <section class="keys-band"><div class="wrap">
    <div>
      <span class="kicker" style="background:var(--gold)"><i></i> Released after payment</span>
      <h2 class="display" style="margin-top:18px">Your code. <span class="hl">Your door.</span></h2>
      <p>Access details stay locked until your payment is confirmed on nTZS. Then your door code, Wi-Fi password and directions appear on your booking and in your inbox — ready when you land.</p>
      <div class="pay-logos"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
    </div>
    <div style="display:grid;gap:18px;justify-items:start">
      <div class="key-card" style="width:100%"><small>Door code</small><div class="flap big">${'••••••'.split('').map(c => `<i>${c}</i>`).join('')}</div>
        <div class="wifi"><div><small style="margin:0">Wi-Fi</small><b>Heritagia-••••</b></div><div><small style="margin:0">Password</small><b>••••••••</b></div></div></div>
      <span class="stamp green" style="transform:rotate(-6deg);margin-left:20px">Unlocks on payment</span>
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
  const rows = [{ min: 1, pct: 0, label: '1–2 nights' }, ...DISCOUNTS]

  function draw() {
    const p = props[st.i], long = st.n > max
    const q = quote(p.priceTzs, Math.min(st.n, max), p.priceUsd)
    const tier = long ? null : q.tier
    tiersEl.innerHTML = rows.map((t, k) => {
      const next = rows[k + 1], on = !long && st.n >= t.min && (!next || st.n < next.min)
      return `<button class="tier${on ? ' on' : ''}" data-n="${t.min}"><b>${t.pct ? `−${t.pct}%` : 'Full'}</b><span>${t.min === 1 ? '1–2 nights' : t.label}</span><small>${tzs(quote(p.priceTzs, t.min).nightly)}/night</small></button>`
    }).join('') + `<button class="tier${long ? ' on' : ''}" data-n="${max + 1}"><b>Ask</b><span>${max + 1}+ nights</span><small>Monthly rate</small></button>`
    const nextTier = DISCOUNTS.find(t => t.min > st.n)
    const hint = long ? 'Monthly stays are priced by the host' : nextTier && nextTier.min - st.n <= 4 ? `+${nextTier.min - st.n} night${nextTier.min - st.n > 1 ? 's' : ''} → ${nextTier.pct}% off` : tier ? `${tier.pct}% off every night` : 'Add nights to save'
    dev.innerHTML = `
      <div class="device">
        <div class="dv-top"><span class="dv-brand">HERITAGIA <b>KIKOKOTOO</b></span><i class="dv-led${tier || long ? ' on' : ''}"></i></div>
        <div class="dv-stays">${props.map((x, k) => `<button data-i="${k}" class="${k === st.i ? 'on' : ''}">${esc(x.area)}</button>`).join('')}</div>
        <div class="lcd" aria-live="polite">
          <div class="lcd-row"><span>STAY: ${esc(p.area.toUpperCase())}</span><span>${long ? `${max + 1}+` : `${pad(st.n)}/${max}`}</span></div>
          ${long ? `<div class="lcd-big lcd-msg">CONTACT<br>HOST</div>` : `
          <div class="lcd-big"><span class="lcd-num${q.total >= 1e6 ? ' long' : ''}">${q.total.toLocaleString('en-US')}</span><span class="lcd-unit">TZS</span></div>`}
          <div class="lcd-slider"><span>◂ WIKENDI</span><input type="range" min="1" max="${max + 1}" value="${Math.min(st.n, max + 1)}" id="calc-range" aria-label="Number of nights"><span>MWEZI ▸</span></div>
          <div class="lcd-row lcd-small"><span>${long ? 'MONTHLY RATE ON REQUEST' : `${pad(st.n)} NIGHTS × ${q.nightly.toLocaleString('en-US')}`}</span><span>${long ? '' : q.save ? `SAVE ${q.save.toLocaleString('en-US')}` : 'FULL PRICE'}</span></div>
          <div class="lcd-row lcd-small"><span>${esc(hint.toUpperCase())}</span><span>${!long && p.priceUsd ? `≈ $${q.totalUsd.toLocaleString('en-US')}` : ''}</span></div>
        </div>
        <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button class="key" data-k="${k}">${k}</button>`).join('')}
          <button class="key" data-k="del" aria-label="Delete">${icon('back', 22)}</button><button class="key" data-k="0">0</button>
          <button class="key go" data-k="go" aria-label="${long ? 'Contact the host' : 'Book these nights'}">${icon('arrow', 22)}</button></div>
        ${long
          ? `<a class="dv-print" href="${waLink(`Hi Heritagia, I'd like a monthly rate for ${p.name} (${st.n}+ nights).`)}" target="_blank" rel="noopener">${icon('chat', 20)} WhatsApp for a monthly rate</a>`
          : `<a class="dv-print" href="#/stay/${p.id}?n=${st.n}">${icon('cal', 20)} Book ${st.n} night${st.n > 1 ? 's' : ''} — pick dates</a>`}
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

const postcard = (p, cls) => `<a class="postcard ${cls}" href="#/stay/${p.id}">${art(p)}<div class="pc-foot"><b>${esc(p.area)}</b><span class="chip">${p.bedrooms} bed · ${usd(p.priceUsd)}</span></div></a>`

const stayCard = p => `
  <a class="stay-card" href="#/stay/${p.id}">
    <div class="art">${art(p, { hover: true })}<span class="chip ink">${icon('pin', 14)} ${esc(p.area)}, ${esc(p.city)}</span></div>
    <div class="body">
      <h3 class="display">${esc(p.name)}</h3>
      <div class="facts"><span>${icon('bed', 18)} ${p.bedrooms} bedroom${p.bedrooms > 1 ? 's' : ''}</span><span>${icon('bath', 18)} ${p.bathrooms} bath</span><span>${icon('users', 18)} Up to ${p.maxGuests}</span></div>
      <p class="mute" style="font-weight:600">${esc(p.tagline)}</p>
      <div class="amen">${p.amenities.slice(0, 6).map(a => `<span class="chip">${icon(a.key, 14)} ${esc(a.label)}</span>`).join('')}${p.amenities.length > 6 ? `<span class="chip gold">+${p.amenities.length - 6} more</span>` : ''}</div>
      <div class="foot"><div class="price"><b>${tzs(p.priceTzs)}</b> <span>/ night</span><small>about ${usd(p.priceUsd)} a night · up to ${DISCOUNTS.at(-1).pct}% off long stays</small></div><span class="btn gold small">View & book ${icon('arrow', 16)}</span></div>
    </div>
  </a>`

// ------------------------------------------------------------------ gallery (stay page)
function gallery(p) {
  if (!p.photos?.length) return `<div class="stay-hero">${illustration(p.id, p.color)}</div>`
  return `<div class="gallery">
    <button class="g-main" id="g-main" aria-label="View photo full size">
      <div class="photo">${p.photos.map((ph, i) => `<img src="${esc(ph.src)}" alt="${esc(ph.alt)}" class="${i ? '' : 'on'}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>
      <span class="chip g-count"><span id="g-i">1</span> / ${p.photos.length} ${icon('expand', 14)}</span>
    </button>
    ${p.photos.length > 1 ? `<div class="g-thumbs">${p.photos.map((ph, i) => `<button class="g-thumb${i ? '' : ' on'}" data-g="${i}" aria-label="Photo ${i + 1}"><img src="${esc(ph.src)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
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
      ${p.photos.length > 1 ? `<button class="icon-btn lb-prev" aria-label="Previous">${icon('left')}</button><button class="icon-btn lb-next" aria-label="Next">${icon('right')}</button>` : ''}` }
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
    <button type="button" class="icon-btn sheet-x" aria-label="Close">${icon('close', 18)}</button>
    <span class="kicker">${icon('tag', 14)} Make an offer</span>
    <h2 class="display" style="font-size:44px;margin:12px 0 6px">Name your <span class="hl">price</span></h2>
    <p class="mute" style="font-weight:600">${esc(p.name)} · ${fmt(state.start)} – ${fmt(state.end)} · ${n} night${n > 1 ? 's' : ''}, ${state.guests} guest${state.guests > 1 ? 's' : ''}</p>
    <div class="offer-compare"><div><small>Our price</small><b>${tzs(list)}</b><small>per night · ${tzs(list * n)} total</small></div>
      <div class="you"><small>Your offer</small><b id="o-total">—</b><small id="o-sub">per night</small></div></div>
    <label class="label" for="o-price">Your price per night</label>
    <div class="prefix"><span>TZS</span><input class="field" id="o-price" inputmode="numeric" autocomplete="off" placeholder="${(Math.round(list * 0.85 / 1000) * 1000).toLocaleString('en-US')}"></div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${[10, 15, 20].map(d => `<button type="button" class="chip o-quick" data-v="${Math.max(floor, Math.floor(list * (1 - d / 100) / 1000) * 1000)}">−${d}%</button>`).join('')}
      <small class="mute" style="font-weight:700;align-self:center">Offers from ${tzs(floor)}</small></div>
    <div class="form-grid" style="margin-top:18px">
      <div><label class="label" for="o-name">Your name</label><input class="field" id="o-name" autocomplete="name" value="${esc(saved.fullName || '')}"></div>
      <div><label class="label" for="o-phone">WhatsApp / phone</label><div class="prefix"><span>+255</span><input class="field" id="o-phone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(saved.phone || '')}"></div></div>
      <div class="full"><label class="label" for="o-email">Email</label><input class="field" id="o-email" type="email" autocomplete="email" value="${esc(saved.email || '')}"></div>
      <div class="full"><label class="label" for="o-note">Anything we should know? <span class="mute">(optional)</span></label><textarea class="field" id="o-note" rows="2" maxlength="500" placeholder="e.g. I'm in Dar for work every month"></textarea></div>
    </div>
    <div id="o-err"></div>
    <button class="btn gold block" id="o-send" style="margin-top:16px">${icon('arrow', 18)} Send offer</button>
    <p class="mute" style="font-size:13px;font-weight:600;margin-top:10px;text-align:center">We usually reply within a few hours, by email and WhatsApp. Your dates aren’t held until the offer is accepted and paid.</p>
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
    $('o-sub').textContent = v ? `per night · ${tzs(v * n)} total · ${v < list ? Math.round((1 - v / list) * 100) + '% less' : 'not below our price'}` : 'per night'
  }
  price.oninput = () => { const v = val(); price.value = v ? v.toLocaleString('en-US') : ''; sync() }
  back.querySelectorAll('.o-quick').forEach(b => b.onclick = () => { price.value = Number(b.dataset.v).toLocaleString('en-US'); sync() })
  setTimeout(() => price.focus(), 50)
  back.querySelector('form').onsubmit = async e => {
    e.preventDefault()
    const v = val(), err = m => { $('o-err').innerHTML = errBox(m) }
    if (!v) return err('Enter the price per night you would like to pay.')
    if (v >= list) return err(`That isn't below our price of ${tzs(list)} — you can book directly.`)
    if (v < floor) return err(`The lowest offer we can consider is ${tzs(floor)} a night.`)
    const btn = $('o-send'); btn.disabled = true; btn.innerHTML = `${spin} Sending…`
    try {
      const r = await api('/api/offers', { method: 'POST', body: { propertyId: p.id, checkIn: state.start, checkOut: state.end, guests: state.guests, nightlyTzs: v,
        fullName: $('o-name').value, email: $('o-email').value, phone: $('o-phone').value, note: $('o-note').value } })
      close(); location.hash = `#/offer/${r.id}?t=${r.token}`
    } catch (ex) { err(ex.message); btn.disabled = false; btn.innerHTML = `${icon('arrow', 18)} Send offer` }
  }
  sync()
}

async function offerPage(id, q) {
  const t = q.get('t') || ''
  const draw = async () => {
    const o = await api(`/api/offers/${id}?t=${encodeURIComponent(t)}`), p = o.property
    const price = o.finalNightly || o.offerNightly
    const bookHref = `#/book/${p.id}?in=${o.checkIn}&out=${o.checkOut}&g=${o.guests}&offer=${o.id}&ot=${encodeURIComponent(t)}`
    const until = o.expiresAt ? new Date(o.expiresAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
    const wa = waLink(`Hi Heritagia, about my offer ${o.id} for ${p.name}.`)
    const view = {
      pending: ['Offer <span class="hl">sent</span>', 'gold', 'Pending', `Thanks, ${esc(o.fullName.split(' ')[0])}. We’ll reply by email and WhatsApp, usually within a few hours. This page updates by itself.`,
        `<a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} WhatsApp us</a>`],
      accepted: ['Offer <span class="hl">accepted!</span>', 'green', 'Accepted', `Book at your price before <b>${until}</b>. Your dates are held once you finish booking and pay.`,
        `<a class="btn gold" href="${bookHref}">Book at ${tzs(price)} / night ${icon('arrow', 18)}</a>`],
      countered: [`We can do <span class="hl">${tzs(price)}</span>`, 'gold', 'Counter-offer', `We couldn’t quite do ${tzs(o.offerNightly)}, but we can do ${tzs(price)} a night. Book before <b>${until}</b>.`,
        `<a class="btn gold" href="${bookHref}">Book at ${tzs(price)} / night ${icon('arrow', 18)}</a><a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} Talk to us</a>`],
      declined: ['Not this <span class="hl red">time</span>', 'red', 'Declined', `We can’t accept ${tzs(o.offerNightly)} a night for these dates. You can still book at our price — stays of 3+ nights get a discount automatically.`,
        `<a class="btn gold" href="#/stay/${p.id}?in=${o.checkIn}&out=${o.checkOut}&g=${o.guests}">See the price ${icon('arrow', 18)}</a><a class="btn" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} Talk to us</a>`],
      expired: ['Offer <span class="hl red">expired</span>', 'red', 'Expired', `This offer was valid for 48 hours. Message us and we’ll see what we can do.`,
        `<a class="btn gold" href="${wa}" target="_blank" rel="noopener">${icon('chat', 18)} WhatsApp us</a>`],
      booked: ['All <span class="hl">booked</span>', 'green', 'Booked', `This offer has been booked and paid. Your booking link is in your email.`,
        `<a class="btn gold" href="#/find">Find my booking ${icon('arrow', 18)}</a>`],
    }[o.status] || ['Offer', '', o.status, '', '']
    const anim = offerPage.shown !== o.status ? 'fade-in' : ''; offerPage.shown = o.status
    $app.innerHTML = `<div class="wrap ${anim}"><div class="crumbs"><a href="#/stay/${p.id}">${icon('back', 18)} ${esc(p.name)}</a><span class="mute">/</span><span>${esc(o.id)}</span></div>
      <div class="flow"><div>
        <div class="row" style="gap:12px;flex-wrap:wrap"><span class="stamp ${view[1]}" style="transform:rotate(-4deg)">${view[2]}</span><span class="kicker">${icon('tag', 14)} Offer ${esc(o.id)}</span></div>
        <h1 class="display" style="font-size:clamp(48px,7vw,84px);margin:18px 0 12px">${view[0]}</h1>
        <p class="lead" style="max-width:560px">${view[3]}</p>
        ${o.adminNote ? `<div class="note" style="margin-top:16px">${icon('chat', 18)}<span><b>From your host:</b> ${esc(o.adminNote)}</span></div>` : ''}
        <div class="row" style="gap:12px;margin-top:24px;flex-wrap:wrap">${view[4]}</div>
        ${o.status === 'pending' ? `<div class="offer-wait"><span class="spin"></span> Waiting for the host…</div>` : ''}
      </div>
      <aside class="summary"><div class="summary-art">${art(p)}</div>
        <div class="ticket"><div class="t-side">Offer</div><div class="t-body">
          <small class="mute" style="font-weight:800">${esc(p.area)}, ${esc(p.city)}</small><h3>${esc(p.name)}</h3>
          <div class="mini-rows" style="margin-top:6px">
            <div><span>Dates</span><b>${fmt(o.checkIn)} – ${fmt(o.checkOut)}</b></div><div><span>Guests</span><b>${o.guests}</b></div>
            <div><span>Our price</span><b style="text-decoration:line-through;opacity:.6">${tzs(o.listNightly)}</b></div>
            <div><span>Your offer</span><b>${tzs(o.offerNightly)}</b></div>
            ${o.finalNightly && o.finalNightly !== o.offerNightly ? `<div><span>Our counter</span><b>${tzs(o.finalNightly)}</b></div>` : ''}
          </div>
          <div style="border-top:2.5px dashed var(--ink);margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;align-items:end">
            <span style="font-weight:800">${o.nights} night${o.nights > 1 ? 's' : ''}</span><b class="display" style="font-size:30px">${tzs(price * o.nights)}</b></div>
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
  const pol = POLICIES[slug]
  if (!pol) throw new Error('Page not found.')
  const fill = h => h.replaceAll('{support}', `<a href="${waLink()}" target="_blank" rel="noopener"><b>${esc(supportPhone())}</b></a>`)
  $app.innerHTML = `<div class="wrap fade-in policy">
    <div class="policy-tabs">${Object.entries(POLICIES).map(([k, v]) => `<a href="#/policies/${k}" class="${k === slug ? 'on' : ''}">${icon(v.icon, 16)} ${v.short}</a>`).join('')}</div>
    <div class="policy-layout"><article>
      <span class="kicker"><i></i> Updated ${UPDATED}</span>
      <h1 class="display">${pol.title.replace(/(\S+)$/, '<span class="hl">$1</span>')}</h1>
      <p class="lead">${pol.intro}</p>
      ${pol.sections.map((sec, i) => `<section class="pol-sec"><h2><span>${i + 1}</span>${sec.h}</h2>
        ${sec.body.map(b => Array.isArray(b) ? `<ul>${b.map(li => `<li>${fill(li)}</li>`).join('')}</ul>` : `<p>${fill(b)}</p>`).join('')}</section>`).join('')}
    </article>
    <aside class="card pol-aside">
      <b class="display" style="font-size:30px">Questions?</b>
      <p class="mute" style="font-weight:600;margin:8px 0 16px">Call or WhatsApp us any time — a real person answers.</p>
      <a class="btn green block" href="${waLink('Hi Heritagia, I have a question about your ' + pol.short.toLowerCase() + ' policy.')}" target="_blank" rel="noopener">${icon('chat', 18)} WhatsApp</a>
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
      cells += `<button type="button" class="${cls}" data-d="${d}" ${disabled ? 'disabled' : ''} aria-label="${fmtLong(d)}${isBooked ? ', booked' : ''}">${D(d).getUTCDate()}</button>`
    }
    const prevMonth = iso(new Date(Date.UTC(first.getUTCFullYear(), month - 1, 1))), nextMonth = iso(new Date(Date.UTC(first.getUTCFullYear(), month + 1, 1)))
    el.innerHTML = `
      <div class="cal-head"><button type="button" class="icon-btn" data-m="${prevMonth}" ${view <= minMonth ? 'disabled' : ''} aria-label="Previous month">${icon('left', 18)}</button>
        <b>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button type="button" class="icon-btn" data-m="${nextMonth}" aria-label="Next month">${icon('right', 18)}</button></div>
      <div class="cal-grid">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => `<span class="dow">${x}</span>`).join('')}${cells}</div>
      <div class="cal-legend"><span><i style="background:var(--ink)"></i>Selected</span><span><i style="background:repeating-linear-gradient(-45deg,transparent 0 3px,rgba(0,0,0,.2) 3px 5px)"></i>Booked</span>
        ${choosingEnd ? '<span style="color:var(--ink);font-weight:800">Now pick check-out</span>' : ''}</div>`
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
    <div class="crumbs"><a href="#/stays">${icon('back', 18)} All stays</a><span class="mute">/</span><span>${esc(p.area)}</span></div>
    <div class="stay-layout">
      <div>
        ${gallery(p)}
        <span class="kicker" style="margin-top:28px">${icon('pin', 14)} ${esc(p.area)}, ${esc(p.city)}</span>
        <div class="title-row"><h1 class="display stay-title" style="margin-top:14px">${esc(p.name)}</h1>
          <button class="btn small share-btn" id="share" aria-label="Share this stay">${icon('share', 16)} Share</button></div>
        <div class="facts-row">
          <div class="fact">${icon('bed')} <b>${p.bedrooms}</b> bedroom${p.bedrooms > 1 ? 's' : ''}</div>
          <div class="fact">${icon('bath')} <b>${p.bathrooms}</b> bathroom${p.bathrooms > 1 ? 's' : ''}</div>
          <div class="fact">${icon('users')} Sleeps <b>${p.maxGuests}</b></div>
        </div>
        <p class="stay-desc">${esc(p.description)}</p>
        <h3 class="h3">What’s included</h3>
        <div class="amen-grid">${p.amenities.map((a, i) => `<div class="amen-item"><span style="background:${['#f5b800', '#8ec1ff', '#7ed6a8', '#ff9fb6'][i % 4]}">${icon(a.key)}</span>${esc(a.label)}</div>`).join('')}</div>
        <h3 class="h3">Good to know</h3>
        <div class="rules">
          <div>${icon('clock')} Check-in from ${esc(p.checkinTime)} · check-out by ${esc(p.checkoutTime)}</div>
          <div>${icon('id')} Lead guest 18+ with a valid photo ID</div>
          <div>${icon('key')} Self check-in with a private door code</div>
          <div>${icon('lock')} Address and codes shared after payment</div>
          ${RULES.map(([ic, t]) => `<div class="rule-no">${icon(ic)} ${t}</div>`).join('')}
          <div>${icon('cal')} <span>Free cancellation up to ${CANCEL.fullRefundDays} days before check-in · <a href="#/policies/cancellation">policy</a></span></div>
          <div>${icon('security')} <span>No deposit — see our <a href="#/policies/damage">damage terms</a></span></div>
        </div>
        <a class="support-line" href="${waLink(`Hi Heritagia, I have a question about ${p.name}.`)}" target="_blank" rel="noopener">${icon('chat', 20)}<span>Questions before you book? <b>WhatsApp or call ${esc(supportPhone())}</b></span>${icon('right', 18)}</a>
        ${p.map ? `<h3 class="h3">Where you’ll be</h3>
        <div class="map-card"><div class="map-frame"><span>${icon('pin', 26)} ${esc(p.area)}, ${esc(p.city)}</span><iframe src="https://maps.google.com/maps?q=${p.map.lat},${p.map.lng}&z=15&output=embed" loading="lazy" title="Map showing ${esc(p.name)}"></iframe></div>
          <div class="map-foot"><span>${icon('pin', 18)} <span><b>${esc(p.name)}, ${esc(p.area)}</b><br><small class="mute">Your unit number and directions arrive after payment.</small></span></span>
          <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${p.map.lat},${p.map.lng}">Open in Maps ${icon('arrow', 14)}</a></div></div>` : ''}
      </div>
      <aside class="card book-box" id="book-box">
        <div class="bb-price"><b>${tzs(p.priceTzs)}</b><span class="mute" style="font-weight:700">/ night${p.priceUsd ? ` · ≈ ${usd(p.priceUsd)}` : ''}</span></div>
        <div class="disc-strip">${DISCOUNTS.map(t => `<span>${t.min}+ nights <b>−${t.pct}%</b></span>`).join('')}</div>
        ${state.preset ? `<div class="note" style="margin-bottom:14px">${icon('cal', 18)}<span>Pick your check-in date and we’ll select <b>${state.preset} nights</b>.</span></div>` : ''}
        <div class="dates-pill"><div><small>Check-in</small><b id="d-in">Add date</b></div><div><small>Check-out</small><b id="d-out">Add date</b></div></div>
        <div id="cal"></div>
        <div class="stepper" style="margin-top:16px"><span>${icon('users', 18)} Guests</span><div class="ctr">
          <button class="icon-btn" id="g-minus" aria-label="Fewer guests">${icon('minus', 16)}</button><b id="g-n">${state.guests}</b><button class="icon-btn" id="g-plus" aria-label="More guests">${icon('plus', 16)}</button></div></div>
        <div id="bd"></div>
        <button class="btn gold block" id="reserve" disabled>Select dates</button>
        <button class="btn block offer-btn" id="offer-btn" disabled>${icon('tag', 18)} Make an offer</button>
        <p class="mute" style="text-align:center;font-size:13px;font-weight:600;margin-top:12px">Dates are held for 30 minutes while you finish.</p>
      </aside>
    </div>
  </div>
  <div class="mobile-bar"><div><b id="mb-price">${tzs(p.priceTzs)}</b><small id="mb-sub">per night · ≈ ${usd(p.priceUsd)}</small></div><button class="btn gold small" id="mb-go">Check dates</button></div>`
  document.getElementById('mb-go').onclick = () => {
    if (state.start && state.end) document.getElementById('reserve').click()
    else document.getElementById('book-box').scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const update = () => {
    document.getElementById('d-in').textContent = state.start ? fmt(state.start) : 'Add date'
    document.getElementById('d-out').textContent = state.end ? fmt(state.end) : 'Add date'
    document.getElementById('g-n').textContent = state.guests
    document.getElementById('g-minus').disabled = state.guests <= 1
    document.getElementById('g-plus').disabled = state.guests >= p.maxGuests
    const n = state.start && state.end ? nightsBetween(state.start, state.end) : 0
    const qt = quote(p.priceTzs, n, p.priceUsd), tooLong = n > max
    const next = DISCOUNTS.find(t => t.min > n)
    document.getElementById('bd').innerHTML = tooLong ? `<div class="note" style="margin:16px 0">${icon('info', 18)}<span>${n} nights is longer than we book online. WhatsApp us for a monthly rate.</span></div>`
      : n ? `<div class="breakdown"><div><span>${tzs(p.priceTzs)} × ${n} night${n > 1 ? 's' : ''}</span><span>${tzs(qt.full)}</span></div>
      ${qt.save ? `<div class="save"><span>${icon('tag', 15)} Long-stay discount (${qt.pct}%)</span><span>−${tzs(qt.save)}</span></div>` : ''}
      <div class="tot"><span>Total</span><span>${tzs(qt.total)}</span></div><div class="mute" style="font-size:13px"><span>${p.priceUsd ? `≈ ${usd(qt.totalUsd)}` : ''}</span><span>No extra fees</span></div>
      ${next && next.min - n <= 3 ? `<div class="nudge">${icon('tag', 15)} Add ${next.min - n} more night${next.min - n > 1 ? 's' : ''} to get ${next.pct}% off every night</div>` : ''}</div>` : ''
    const r = document.getElementById('reserve')
    r.disabled = !n && !tooLong
    r.innerHTML = tooLong ? `${icon('chat', 18)} WhatsApp for a monthly rate` : n ? `Reserve ${n} night${n > 1 ? 's' : ''} ${icon('arrow', 18)}` : state.start ? 'Pick check-out' : 'Select dates'
    const ob = document.getElementById('offer-btn')
    ob.disabled = !n || tooLong; ob.title = n ? '' : 'Pick your dates first'
    document.getElementById('mb-price').textContent = n && !tooLong ? tzs(qt.total) : tzs(p.priceTzs)
    document.getElementById('mb-sub').textContent = n ? `${n} night${n > 1 ? 's' : ''}${qt.pct && !tooLong ? ` · ${qt.pct}% off` : ''} · ${fmt(state.start)} – ${fmt(state.end)}` : `per night${p.priceUsd ? ` · ≈ ${usd(p.priceUsd)}` : ''}`
    document.getElementById('mb-go').textContent = n ? 'Reserve' : 'Check dates'
  }
  calendar(document.getElementById('cal'), { booked: p.booked, today: config.today, state, onChange: update })
  document.getElementById('g-minus').onclick = () => { state.guests--; update() }
  document.getElementById('g-plus').onclick = () => { state.guests++; update() }
  document.getElementById('reserve').onclick = () => {
    const n = nightsBetween(state.start, state.end)
    if (n > max) return window.open(waLink(`Hi Heritagia, I'd like a monthly rate for ${p.name}: ${fmt(state.start)} – ${fmt(state.end)} (${n} nights).`), '_blank', 'noopener')
    location.hash = `#/book/${p.id}?in=${state.start}&out=${state.end}&g=${state.guests}`
  }
  document.getElementById('offer-btn').onclick = () => offerSheet(p, state)
  document.getElementById('share').onclick = async () => {
    const url = `${location.origin}/stay/${p.id}`
    if (navigator.share) { try { await navigator.share({ title: `${p.name}, ${p.area} — Heritagia`, text: `${p.name} in ${p.area}: ${tzs(p.priceTzs)} a night`, url }) } catch {} }
    else copy(url, 'Link')
  }
  bindGallery(p)
  update()
}

// ------------------------------------------------------------------ booking flow
const NATIONALITIES = ['Tanzania', 'Kenya', 'Uganda', 'Rwanda', 'Burundi', 'DR Congo', 'Zambia', 'Malawi', 'Mozambique', 'South Africa', 'Nigeria', 'Ethiopia', 'Somalia', 'Zimbabwe',
  'United Kingdom', 'United States', 'Canada', 'Germany', 'France', 'Italy', 'Netherlands', 'Sweden', 'China', 'India', 'United Arab Emirates', 'Oman', 'Other']
const ID_TYPES = [['nida', 'NIDA card'], ['passport', 'Passport'], ['driving_licence', 'Driving licence'], ['voter_id', 'Voter ID']]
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
          <div><span>Check-in</span><b>${fmt(checkIn)}</b></div><div><span>Check-out</span><b>${fmt(checkOut)}</b></div>
          <div><span>Guests</span><b>${guests}</b></div><div><span>${nights} night${nights > 1 ? 's' : ''} × ${tzs(qt.nightly)}</span><b></b></div>${qt.offer ? `<div><span>Price</span><b>Your agreed offer</b></div>` : qt.save ? `<div><span>Long-stay discount</span><b>−${qt.pct}%</b></div>` : ''}
        </div>
        <div style="border-top:2.5px dashed var(--ink);margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;align-items:end">
          <span style="font-weight:800">Total</span><span><b class="display" style="font-size:30px">${tzs(total)}</b>${p.priceUsd ? `<br><small style="font-weight:700">≈ ${usd(qt.totalUsd)}</small>` : ''}${qt.save ? `<br><small style="font-weight:800;color:var(--green)">You save ${tzs(qt.save)}</small>` : ''}</span></div>
        <div class="barcode" style="margin-top:6px"></div>
      </div></div>
      <p style="margin-top:14px;font-size:13px;font-weight:700" class="row"><a href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">${icon('cal', 16)}</a><a href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">Change dates</a></p>
    </aside>`

  const progress = s => `<div class="progress">${['Your details', 'Verify ID', 'Review & pay'].map((t, i) =>
    `<div class="${i + 1 === s ? 'on' : i + 1 < s ? 'done' : ''}"><span>${i + 1 < s ? icon('check', 14) : i + 1}</span>${t}</div>`).join('')}</div>`

  function draw() {
    const s = draft.step, d = draft.details, k = draft.kyc
    let body = ''
    if (s === 1) body = `
      <h1 class="display">Who’s <span class="hl">staying?</span></h1>
      <p class="sub">The lead guest’s details. Your door code and directions will be sent to this email.</p>
      <form id="f" class="form-grid" novalidate>
        <div class="full"><label class="label" for="fullName">Full name <small>(as on your ID)</small></label><input class="field" id="fullName" autocomplete="name" value="${esc(d.fullName)}" required></div>
        <div><label class="label" for="email">Email</label><input class="field" id="email" type="email" autocomplete="email" value="${esc(d.email)}" required></div>
        <div><label class="label" for="phone">Mobile number <small>(for payment)</small></label><div class="prefix"><span>+255</span><input class="field" id="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="712 345 678" value="${esc(d.phone)}" required></div></div>
        <div><label class="label" for="nationality">Nationality</label><select class="field" id="nationality">${NATIONALITIES.map(n => `<option ${n === d.nationality ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label class="label" for="arrival">Arrival time <small>(optional)</small></label><input class="field" id="arrival" placeholder="e.g. around 8pm, flight from Arusha" value="${esc(d.arrivalNote)}"></div>
      </form>
      ${errBox(draft.error)}
      <div class="actions"><a class="btn" href="#/stay/${p.id}?in=${checkIn}&out=${checkOut}&g=${guests}">${icon('back', 18)} Back</a><button class="btn gold" id="next">Continue ${icon('arrow', 18)}</button></div>`
    if (s === 2) body = `
      <h1 class="display">Verify your <span class="hl">ID</span></h1>
      <p class="sub">Required for every stay for the safety of guests and neighbours. Your documents are stored privately and only seen by our host team.</p>
      <div class="form-grid">
        <div class="full"><span class="label">ID type</span><div class="seg" id="idtype">${ID_TYPES.map(([v, l]) => `<button type="button" data-v="${v}" class="${k.idType === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div><label class="label" for="idNumber">${k.idType === 'nida' ? 'NIDA number' : 'ID number'}</label><input class="field" id="idNumber" value="${esc(k.idNumber)}" placeholder="${k.idType === 'nida' ? '19900101-12345-00001-23' : 'e.g. AB1234567'}" autocomplete="off"></div>
        <div><label class="label" for="dob">Date of birth</label><input class="field" id="dob" type="date" max="${addDays(config.today, -365 * 18)}" value="${esc(k.dateOfBirth)}"></div>
        <div><span class="label">Photo of your ID <small>(front)</small></span>${dropZone('idFront', k.idFront, 'id', 'Upload ID photo', 'All four corners visible, no glare')}</div>
        <div><span class="label">Selfie <small>(face clearly visible)</small></span>${dropZone('selfie', k.selfie, 'camera', 'Take or upload a selfie', 'On phones this opens your camera', 'user')}</div>
        <label class="check full"><input type="checkbox" id="consent" ${k.consent ? 'checked' : ''}><span>I confirm these documents are mine and consent to Heritagia storing them to verify my identity for this booking, as set out in the <a href="#/policies/privacy" target="_blank">privacy notice</a>.</span></label>
      </div>
      ${errBox(draft.error)}
      <div class="actions"><button class="btn" id="prev">${icon('back', 18)} Back</button><button class="btn gold" id="next">Continue ${icon('arrow', 18)}</button></div>`
    if (s === 3) body = `
      <h1 class="display">Review & <span class="hl">pay</span></h1>
      <p class="sub">We’ll send a payment request to your phone. Approve it with your PIN and your stay is confirmed.</p>
      <div class="review">
        <div><span>Lead guest</span><b>${esc(d.fullName)}</b></div><div><span>Email</span><b>${esc(d.email)}</b></div>
        <div><span>Nationality</span><b>${esc(d.nationality)}</b></div>
        <div><span>ID</span><b>${esc(ID_TYPES.find(x => x[0] === k.idType)?.[1])} · ${esc(k.idNumber)}</b></div>
        <div><span>Stay</span><b>${esc(p.name)} · ${nights} night${nights > 1 ? 's' : ''}, ${guests} guest${guests > 1 ? 's' : ''}</b></div>
        <div><span>Dates</span><b>${fmtLong(checkIn)} → ${fmtLong(checkOut)}</b></div>
        ${qt.save ? `<div><span>${qt.offer ? 'Agreed offer' : 'Long-stay discount'}</span><b style="color:var(--green)">${qt.offer ? `${tzs(qt.nightly)}/night` : `−${qt.pct}%`} · you save ${tzs(qt.save)}</b></div>` : ''}
        <div style="background:color-mix(in srgb,var(--gold) 25%,var(--paper))"><span style="color:var(--ink);font-weight:800">Total to pay</span><b style="font-size:18px">${tzs(total)}</b></div>
      </div>
      <div style="margin-top:22px"><label class="label" for="payPhone">Pay with mobile money number</label>
        <div class="prefix"><span>+255</span><input class="field" id="payPhone" type="tel" inputmode="tel" value="${esc(draft.payPhone ?? d.phone)}"></div>
        <div class="nets" style="margin-top:12px"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
      </div>
      <div class="house-rules"><b>House rules</b>
        <ul>${RULES.map(([ic, t]) => `<li>${icon(ic, 18)} ${t}</li>`).join('')}</ul>
        <label class="check"><input type="checkbox" id="rules" ${draft.rules ? 'checked' : ''}><span>I agree to the house rules, the <a href="#/policies/cancellation" target="_blank">cancellation policy</a> and the <a href="#/policies/damage" target="_blank">damage terms</a>. Breaking the rules can end the stay without a refund.</span></label>
      </div>
      ${config.payments.provider === 'demo' ? `<div class="note" style="margin-top:18px">${icon('info', 18)}<span>Demo mode: no real money moves; the payment confirms itself after a few seconds. Add an nTZS API key to take real payments.</span></div>` : ''}
      ${!config.payments.enabled ? `<div class="note" style="margin-top:18px">${icon('info', 18)}<span>Online payments are not switched on yet.</span></div>` : ''}
      ${errBox(draft.error)}
      <div class="actions"><button class="btn" id="prev">${icon('back', 18)} Back</button><button class="btn green" id="pay" ${config.payments.enabled ? '' : 'disabled'}>${icon('lock', 18)} Pay ${tzs(total)}</button></div>
      <p class="mute" style="font-size:13px;font-weight:600;margin-top:14px">Payments are processed in Tanzanian shillings through nTZS. Questions? <a href="${waLink('Hi Heritagia, I have a question about my booking.')}" target="_blank" rel="noopener">WhatsApp ${esc(supportPhone())}</a></p>`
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
        const bad = !d.fullName || d.fullName.length < 3 ? ['fullName', 'Enter your full name as it appears on your ID.']
          : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email) ? ['email', 'Enter a valid email — your access details are sent there.']
          : !validPhone(d.phone) ? ['phone', 'Enter a Tanzanian mobile number, e.g. 0712 345 678.'] : null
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
          try { k[name] = await resizeImage(f); draft.error = '' } catch (e) { draft.error = e.message }
          draw()
        }
        zone.ondragover = e => { e.preventDefault(); zone.classList.add('over') }
        zone.ondragleave = () => zone.classList.remove('over')
      }
      $('next').onclick = () => {
        keep()
        const age = k.dateOfBirth ? nightsBetween(k.dateOfBirth, config.today) / 365.25 : 0
        const bad = (k.idNumber || '').length < 5 ? 'Enter your ID number.' : !k.dateOfBirth ? 'Enter your date of birth.' : age < 18 ? 'The lead guest must be 18 or older.'
          : !k.idFront ? 'Add a photo of your ID.' : !k.selfie ? 'Add a selfie so we can match it to your ID.' : !k.consent ? 'Please tick the consent box.' : ''
        draft.error = bad
        if (!bad) { draft.step = 3; scrollTo({ top: 0 }) }
        draw()
      }
    }
    if (draft.step === 3) {
      $('pay').onclick = async () => {
        draft.payPhone = $('payPhone').value.trim(); draft.rules = $('rules').checked
        if (!draft.rules) { draft.error = 'Please agree to the house rules: no smoking and no parties.'; return draw() }
        if (!validPhone(draft.payPhone)) { draft.error = 'Enter the Tanzanian mobile money number to charge, e.g. 0712 345 678.'; return draw() }
        const btn = $('pay'); btn.disabled = true; btn.innerHTML = `${spin} Holding your dates…`
        try {
          if (!draft.created) {
            const d = draft.details
            draft.created = await api('/api/bookings', { method: 'POST', body: {
              propertyId: p.id, checkIn, checkOut, guests, fullName: d.fullName, email: d.email, phone: d.phone, nationality: d.nationality, arrivalNote: d.arrivalNote, kyc: draft.kyc, rulesAccepted: true, offer: offerId ? { id: offerId, token: offerToken } : undefined } })
            store.save({ ref: draft.created.ref, token: draft.created.token, property: p.name, checkIn, checkOut })
          }
          btn.innerHTML = `${spin} Sending request to your phone…`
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

const dropZone = (name, value, ic, title, hint, capture) => value
  ? `<label class="drop has" data-zone="${name}"><img src="${value}" alt=""><span class="chip ink redo">${icon('camera', 14)} Replace</span><input type="file" accept="image/*" ${capture ? `capture="${capture}"` : ''}></label>`
  : `<label class="drop" data-zone="${name}"><span class="ic">${icon(ic, 26)}</span><b>${title}</b><small>${hint}</small><input type="file" accept="image/*" ${capture ? `capture="${capture}"` : ''}></label>`

function resizeImage(file, max = 1400) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose a photo (JPG or PNG).'))
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height))
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * s), height: Math.round(img.height * s) })
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('We couldn’t read that photo. Try a JPG or PNG (iPhone: Settings › Camera › Formats › Most Compatible).')) }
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
    const head = `<div class="crumbs"><a href="#/find">${icon('back', 18)} My bookings</a><span class="mute">/</span><span>${esc(b.ref)}</span></div>`
    if (b.status === 'paid' && b.access) return drawConfirmed(b, head)
    let main = ''
    if (b.status === 'paid') main = `
      <span class="stamp green" style="transform:rotate(-4deg)">Paid</span>
      <h1 class="display" style="margin-top:20px">We’re checking <span class="hl">your ID</span></h1>
      <p class="sub" style="margin-top:10px">Payment received — thank you! Our team is verifying your ID now. Your door code and Wi-Fi details will appear here and in your email as soon as that’s done.</p>
      ${b.kycStatus === 'rejected' ? errBox('We couldn’t verify your ID. Our team will contact you on ' + b.phone + '.') : ''}`
    else if (b.status === 'cancelled') main = `<span class="stamp">Cancelled</span><h1 class="display" style="margin-top:20px">This booking was cancelled</h1><p class="sub">Questions? Reply to your booking email and we’ll help.</p><a class="btn gold" href="#/stays">Find another stay</a>`
    else {
      const pending = b.payment?.status === 'pending'
      const failed = b.payment?.status === 'failed'
      const expired = b.status === 'expired'
      main = pending ? `
        <div class="phone-anim"><div class="ring"></div><div class="ph"><div class="pin"><i></i><i></i><i></i><i></i></div></div></div>
        <h1 class="display" style="text-align:center">Check your <span class="hl">phone</span></h1>
        <p class="sub" style="text-align:center;margin:12px auto 20px">${esc(b.payment.instructions || 'Approve the mobile money prompt with your PIN.')}<br>Sent to <b>+${esc(b.payment.phone)}</b> for <b>${tzs(b.amountTzs)}</b>.</p>
        <div class="note">${icon('clock', 18)}<span>The prompt can take <b>up to 30 seconds</b> to reach your phone — please wait for it and don’t pay twice. This page updates by itself once you approve. No prompt after a minute? Dial your network’s USSD menu to check pending approvals.</span></div>`
        : `
        <h1 class="display">${expired ? 'Your hold <span class="hl red">expired</span>' : failed ? 'Payment <span class="hl red">didn’t go through</span>' : 'Complete your <span class="hl">payment</span>'}</h1>
        <p class="sub" style="margin-top:10px">${expired ? 'The 30-minute hold on your dates ran out. If the dates are still free, paying now re-holds them.' : failed ? 'The request was declined, cancelled or timed out. You can try again — with the same or another number.' : 'Your dates are held. Pay by mobile money to confirm.'}
          ${!expired && b.holdUntil ? `<br>Dates held for <span class="countdown" id="cd"></span>` : ''}</p>
        ${errBox(initialErr)}
        <div class="paybox card" style="margin-top:18px">
          <div><label class="label" for="payPhone">Mobile money number</label><div class="prefix"><span>+255</span><input class="field" id="payPhone" type="tel" inputmode="tel" value="${esc(b.payment?.phone?.replace(/^255/, '0') || b.phone.replace(/^255/, '0'))}"></div></div>
          <div class="nets"><span class="chip">M-Pesa</span><span class="chip">Airtel Money</span><span class="chip">Mixx by Yas</span><span class="chip">HaloPesa</span><span class="chip">TTCL Pesa</span></div>
          <button class="btn green block" id="pay">${icon('lock', 18)} Pay ${tzs(b.amountTzs)}</button>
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
      if (!validPhone(phone)) { initialErr = 'Enter a Tanzanian mobile money number, e.g. 0712 345 678.'; return draw(b) }
      pay.disabled = true; pay.innerHTML = `${spin} Sending request…`
      try { draw(await api(`/api/bookings/${b.ref}/pay`, { method: 'POST', body: { token, phone } })); timer = setTimeout(load, 3000) }
      catch (e) { initialErr = e.message; draw(b) }
    }
  }

  function drawConfirmed(b, head) {
    const a = b.access, p = b.property
    $app.innerHTML = `<div class="wrap confirmed fade-in">${head}
      <div class="conf-head"><span class="stamp green" style="transform:rotate(-8deg);font-size:34px">Paid</span><div><span class="kicker"><i></i> Booking ${esc(b.ref)}</span><h1 class="display" style="margin-top:10px">Karibu, <span class="hl">${esc(b.fullName.split(' ')[0])}</span></h1></div></div>
      <div class="access">
        <div style="display:grid;gap:22px">
          <div class="key-card">
            <small>Your door code</small>
            <div class="flap big flip">${String(a.doorCode).split('').map(c => `<i>${esc(c)}</i>`).join('')}</div>
            <button class="copy" data-copy="${esc(a.doorCode)}" data-what="Door code">${icon('copy', 15)} Copy code</button>
            <div class="wifi">
              <div><small style="margin:0">Wi-Fi network</small><b>${esc(a.wifiSsid)}</b><button class="copy" data-copy="${esc(a.wifiSsid)}" data-what="Network name">${icon('copy', 14)} Copy</button></div>
              <div><small style="margin:0">Wi-Fi password</small><b>${esc(a.wifiPassword)}</b><button class="copy" data-copy="${esc(a.wifiPassword)}" data-what="Password">${icon('copy', 14)} Copy</button></div>
            </div>
          </div>
          <div class="info-list">
            <div class="info"><span class="ic">${icon('pin')}</span><div class="grow"><small>Address</small><b>${esc(a.address)}</b>${a.mapsUrl ? `<p><a href="${esc(a.mapsUrl)}" target="_blank" rel="noopener">Open in Maps</a></p>` : ''}</div></div>
            <div class="info"><span class="ic" style="background:var(--sky)">${icon('door')}</span><div><small>How to get in</small><p>${esc(a.notes)}</p></div></div>
          </div>
        </div>
        <div style="display:grid;gap:18px">
          ${bookingTicket(b, true)}
          <div class="dl-row"><button class="btn gold" id="dl-pdf">${icon('download', 18)} Download PDF</button><button class="btn" id="dl-png">${icon('camera', 18)} Save image</button></div>
          <div class="info"><span class="ic" style="background:var(--mint)">${icon('clock')}</span><div><small>Check-in / out</small><b>${fmt(b.checkIn)} from ${esc(a.checkinTime)}</b><p>Check out ${fmt(b.checkOut)} by ${esc(a.checkoutTime)}</p></div></div>
          <div class="info"><span class="ic" style="background:var(--pink)">${icon('chat')}</span><div class="grow"><small>Support · call or WhatsApp</small><b>${esc(a.hostPhone || supportPhone())}</b><p>Anything at all, day or night.</p>
            <div class="row" style="margin-top:10px;flex-wrap:wrap"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/${esc((a.hostPhone || supportPhone()).replace(/\D/g, ''))}?text=${encodeURIComponent(`Hi, this is ${b.fullName} — booking ${b.ref} at ${p.name}.`)}">${icon('chat', 16)} WhatsApp</a>
            <a class="btn small" href="tel:${esc((a.hostPhone || supportPhone()).replace(/[^\d+]/g, ''))}">${icon('phone', 16)} Call</a></div></div></div>
          <div class="info"><span class="ic" style="background:color-mix(in srgb,var(--red) 18%,var(--paper))">${icon('nosmoke')}</span><div><small>House rules</small><p>${RULES.map(r => r[1]).join(' · ')}</p></div></div>
          <p class="mute" style="font-size:13.5px;font-weight:600">We’ve also emailed these details to <b>${esc(b.email)}</b>. Keep this page private — anyone with the link can see your door code.</p>
        </div>
      </div></div>`
    document.querySelectorAll('[data-copy]').forEach(el => el.onclick = () => copy(el.dataset.copy, el.dataset.what))
    for (const kind of ['pdf', 'png']) document.getElementById('dl-' + kind).onclick = async e => {
      const btn = e.currentTarget, label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `${spin} Preparing…`
      try {
        const { downloadConfirmation } = await import('./confirmation.js')
        await downloadConfirmation(b, kind, { support: supportPhone(), host: location.host })
        toast(kind === 'pdf' ? 'Confirmation downloaded' : 'Image saved')
      } catch (err) { console.error(err); toast('Could not create the file. Please try again.') }
      btn.disabled = false; btn.innerHTML = label
    }
    if (!celebrated && b.paidAt && Date.now() - b.paidAt < 5 * 60_000) { celebrated = true; confetti() }
  }

  await load()
}

const bookingTicket = (b, compact) => {
  const p = b.property
  const status = { paid: ['green', 'Confirmed'], awaiting_payment: ['gold', 'Awaiting payment'], expired: ['red', 'Hold expired'], cancelled: ['red', 'Cancelled'] }[b.status] || ['', b.status]
  return `<aside class="${compact ? '' : 'summary'}">
    ${compact ? '' : `<div class="summary-art">${art(p)}</div>`}
    <div class="ticket"><div class="t-side">Heritagia</div><div class="t-body">
      <div class="row" style="justify-content:space-between"><small class="mute" style="font-weight:800">${esc(p.area)}, ${esc(p.city)}</small><span class="chip ${status[0]}">${status[1]}</span></div>
      <h3 class="display" style="font-size:30px">${esc(p.name)}</h3>
      <div class="mini-rows"><div><span>Check-in</span><b>${fmtLong(b.checkIn)}</b></div><div><span>Check-out</span><b>${fmtLong(b.checkOut)}</b></div>
        <div><span>Guests</span><b>${b.guests}</b></div><div><span>Nights</span><b>${b.nights}</b></div>${b.offer ? `<div><span>Price</span><b>Agreed offer</b></div>` : b.discountPct ? `<div><span>Long-stay discount</span><b>−${b.discountPct}%</b></div>` : ''}<div><span>Total</span><b>${tzs(b.amountTzs)}</b></div></div>
      <div class="barcode" style="margin-top:8px"></div>
    </div><div class="t-no">${esc(b.ref)}</div></div>
  </aside>`
}

// ------------------------------------------------------------------ find booking
async function findPage() {
  const mine = store.bookings
  $app.innerHTML = `<div class="narrow fade-in">
    <h1 class="display" style="font-size:clamp(52px,8vw,80px)">Find your <span class="hl">booking</span></h1>
    <p class="mute" style="font-weight:600;margin:12px 0 26px">Enter the reference from your email (it starts with HRT-) and the email you booked with.</p>
    <form class="card" id="f" style="display:grid;gap:16px">
      <div><label class="label" for="ref">Booking reference</label><input class="field" id="ref" placeholder="HRT-XXXXXX" autocapitalize="characters" style="text-transform:uppercase"></div>
      <div><label class="label" for="em">Email</label><input class="field" id="em" type="email" autocomplete="email"></div>
      <div id="e"></div>
      <button class="btn gold block">${icon('search', 18)} Find booking</button>
    </form>
    ${mine.length ? `<h3 class="h3">On this device</h3><div style="display:grid;gap:12px">${mine.map(m => `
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
  if (wa) wa.href = waLink('Hi Heritagia, I need some help.')
  if (ft) { ft.href = 'tel:' + supportPhone().replace(/[^\d+]/g, ''); ft.textContent = supportPhone() }
  render()
})
