const $app = document.getElementById('app')
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const tzs = n => 'TZS ' + Number(n).toLocaleString('en-US')
const when = ms => ms ? new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'
let key = sessionStorage.getItem('heritagia.admin') || ''
let tab = 'bookings', data = null

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: opts.body ? JSON.stringify(opts.body) : undefined })
  const out = await res.json().catch(() => ({}))
  if (res.status === 401) { key = ''; sessionStorage.removeItem('heritagia.admin'); login(out.error); throw new Error(out.error) }
  if (!res.ok) throw new Error(out.error || 'Request failed')
  return out
}
const toast = msg => { const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg }); document.body.append(t); setTimeout(() => t.remove(), 2400) }

function login(err) {
  document.getElementById('logout').hidden = true
  $app.innerHTML = `<form class="card narrow" id="lf" style="display:grid;gap:14px"><h1 class="display" style="font-size:54px">Host <span class="hl">admin</span></h1>
    <label class="label" for="k">Admin key</label><input class="field" id="k" type="password" autocomplete="current-password" autofocus>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}<button class="btn gold">Unlock</button></form>`
  document.getElementById('lf').onsubmit = e => { e.preventDefault(); key = document.getElementById('k').value; sessionStorage.setItem('heritagia.admin', key); load() }
}
document.getElementById('logout').onclick = () => { key = ''; sessionStorage.removeItem('heritagia.admin'); login() }

async function load() {
  data = await api('/api/admin/overview')
  document.getElementById('logout').hidden = false
  draw()
}

const statusChip = s => `<span class="chip ${{ paid: 'green', awaiting_payment: 'gold', expired: '', cancelled: 'red' }[s] ?? ''}">${esc(s.replace('_', ' '))}</span>`
const kycChip = s => `<span class="chip ${{ approved: 'green', rejected: 'red', pending: 'gold' }[s] ?? ''}">ID ${esc(s || 'missing')}</span>`

function draw() {
  const s = data.stats, pay = data.payments
  $app.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Revenue (paid)</small><b>${tzs(s.revenue)}</b></div>
      <div class="stat"><small>Paid bookings</small><b>${s.paid}</b></div>
      <div class="stat"><small>Nights sold</small><b>${s.nights}</b></div>
      <div class="stat"><small>Awaiting payment</small><b>${s.awaiting}</b></div>
      <div class="stat" style="background:${s.pendingKyc ? 'var(--gold)' : 'var(--paper)'}"><small>IDs to review</small><b>${s.pendingKyc}</b></div>
    </div>
    <div class="row" style="flex-wrap:wrap;margin-bottom:18px">
      <span class="chip ${pay.provider === 'ntzs' ? (pay.livemode ? 'green' : 'gold') : 'red'}">Payments: ${pay.provider ? (pay.provider === 'ntzs' ? 'nTZS ' + (pay.livemode ? 'LIVE' : 'test') : 'demo') : 'off'}</span>
      <span class="chip">Access released: ${data.requireKycApproval ? 'after payment + ID approval' : 'on payment'}</span>
      ${pay.provider === 'ntzs' && !pay.livemode ? '<button class="btn small" id="advance">Settle test payments now</button>' : ''}
      <span class="grow"></span><button class="btn small" id="refresh">Refresh</button>
    </div>
    <div class="tabs seg">${[['bookings', 'Bookings'], ['stays', 'Stays & access'], ['outbox', 'Emails']].map(([v, l]) => `<button data-tab="${v}" class="${tab === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div id="panel"></div>`
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw() })
  document.getElementById('refresh').onclick = load
  const adv = document.getElementById('advance')
  if (adv) adv.onclick = async () => { try { await api('/api/admin/testmode/advance', { method: 'POST', body: {} }); toast('Test payments advanced'); load() } catch (e) { toast(e.message) } }
  ;({ bookings, stays, outbox })[tab]()
}

function bookings() {
  const rows = data.bookings
  document.getElementById('panel').innerHTML = rows.length ? `<div class="scroll"><table>
    <tr><th>Booking</th><th>Guest</th><th>Stay</th><th>Status</th><th>ID check</th><th>Actions</th></tr>
    ${rows.map(b => `<tr>
      <td><b>${esc(b.ref)}</b><small>${when(b.created_at)}</small></td>
      <td><b>${esc(b.full_name)}</b><small>${esc(b.email)}</small><small>+${esc(b.phone)} · ${esc(b.nationality)}</small>${b.arrival_note ? `<small>Arrival: ${esc(b.arrival_note)}</small>` : ''}</td>
      <td><b>${esc(b.property_name)}</b><small>${esc(b.check_in)} → ${esc(b.check_out)}</small><small>${b.nights} nights · ${b.guests} guests · ${tzs(b.amount_tzs)}</small>${b.door_code ? `<small>Door code override: ${esc(b.door_code)}</small>` : ''}</td>
      <td>${statusChip(b.status)}<small style="margin-top:6px">payment: ${esc(b.pay_status || 'not started')}${b.pay_raw ? ' (' + esc(b.pay_raw) + ')' : ''}</small>${b.paid_at ? `<small>paid ${when(b.paid_at)}</small>` : ''}</td>
      <td>${kycChip(b.kyc_status)}<small style="margin-top:6px">${esc((b.id_type || '').replace('_', ' '))} ${esc(b.id_number)}</small><small>DOB ${esc(b.date_of_birth)}</small>
        <div class="kyc-imgs" data-kyc="${esc(b.ref)}"><img alt="ID"><img alt="Selfie"></div></td>
      <td><div class="acts">
        ${b.kyc_status !== 'approved' ? `<button class="btn small green" data-act="approve" data-ref="${esc(b.ref)}">Approve ID</button>` : ''}
        ${b.kyc_status !== 'rejected' ? `<button class="btn small" data-act="reject" data-ref="${esc(b.ref)}">Reject ID</button>` : ''}
        ${b.status === 'paid' ? `<button class="btn small" data-act="resend" data-ref="${esc(b.ref)}">Resend access</button><button class="btn small" data-act="code" data-ref="${esc(b.ref)}">Door code</button>` : ''}
        ${b.status !== 'cancelled' ? `<button class="btn small red" data-act="cancel" data-ref="${esc(b.ref)}">Cancel</button>` : ''}
      </div></td></tr>`).join('')}</table></div>` : '<div class="card empty"><b>No bookings yet.</b></div>'

  // KYC images need the admin header, so load them as blobs
  document.querySelectorAll('[data-kyc]').forEach(el => {
    const ref = el.dataset.kyc, imgs = el.querySelectorAll('img')
    ;['id', 'selfie'].forEach(async (w, i) => {
      const r = await fetch(`/api/admin/kyc/${ref}/${w}`, { headers: { 'x-admin-key': key } })
      if (r.ok) { imgs[i].src = URL.createObjectURL(await r.blob()); imgs[i].onclick = () => lightbox(imgs[i].src) } else imgs[i].remove()
    })
  })
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const ref = b.dataset.ref, act = b.dataset.act
    try {
      if (act === 'approve' || act === 'reject') await api(`/api/admin/bookings/${ref}/kyc`, { method: 'POST', body: { status: act === 'approve' ? 'approved' : 'rejected' } })
      if (act === 'resend') await api(`/api/admin/bookings/${ref}/resend`, { method: 'POST', body: {} })
      if (act === 'cancel') { if (!confirm(`Cancel ${ref}? This frees the dates. Refunds are handled outside the app.`)) return; await api(`/api/admin/bookings/${ref}/cancel`, { method: 'POST', body: {} }) }
      if (act === 'code') { const c = prompt('Door code for this booking only (leave empty to use the property code):'); if (c === null) return; await api(`/api/admin/bookings/${ref}/door-code`, { method: 'POST', body: { doorCode: c } }) }
      toast('Saved'); load()
    } catch (e) { toast(e.message) }
  })
}

function lightbox(src) { const l = Object.assign(document.createElement('div'), { className: 'lightbox', innerHTML: `<img src="${src}" alt="">` }); l.onclick = () => l.remove(); document.body.append(l) }

const FIELDS = [
  ['name', 'Name'], ['area', 'Area'], ['city', 'City'], ['price_tzs', 'Price / night (TZS)', 'number'], ['price_usd', 'Price / night (USD, display)', 'number'], ['max_guests', 'Max guests', 'number'],
  ['bedrooms', 'Bedrooms', 'number'], ['bathrooms', 'Bathrooms', 'number'], ['active', 'Bookable (1 = yes, 0 = closed)', 'number'],
  ['listed', 'Shown on site (0 = link only)', 'number'],
  ['tagline', 'Tagline', 'text', 'wide'], ['description', 'Description', 'area', 'wide'],
  ['address', 'Address (private)', 'text', 'wide'], ['maps_url', 'Google Maps link (private)', 'text', 'wide'],
  ['door_code', 'Door code (private)'], ['wifi_ssid', 'Wi-Fi network (private)'], ['wifi_password', 'Wi-Fi password (private)'],
  ['checkin_time', 'Check-in from'], ['checkout_time', 'Check-out by'], ['host_phone', 'Host phone'], ['host_name', 'Host name'],
  ['checkin_notes', 'Check-in instructions (private)', 'area', 'wide'],
]
function stays() {
  document.getElementById('panel').innerHTML = data.properties.map(p => `
    <form class="card" data-prop="${esc(p.id)}" style="margin-bottom:22px">
      <h2 class="display" style="font-size:38px;margin-bottom:6px">${esc(p.name)}</h2>
      <p class="mute" style="font-weight:600;margin-bottom:16px">Link: <a href="/#/stay/${esc(p.id)}" target="_blank">/#/stay/${esc(p.id)}</a>${p.listed ? '' : ' · <b>hidden from the site</b>'}</p>
      <div class="prop-form">${FIELDS.map(([k, l, t = 'text', w = '']) => `<div class="${w}"><label class="label">${l}</label>${t === 'area'
        ? `<textarea class="field" name="${k}">${esc(p[k])}</textarea>` : `<input class="field" name="${k}" type="${t}" value="${esc(p[k])}">`}</div>`).join('')}</div>
      <button class="btn gold" style="margin-top:18px">Save ${esc(p.area)}</button>
    </form>`).join('')
  document.querySelectorAll('[data-prop]').forEach(f => f.onsubmit = async e => {
    e.preventDefault()
    try { await api(`/api/admin/properties/${f.dataset.prop}`, { method: 'PUT', body: Object.fromEntries(new FormData(f)) }); toast('Saved'); load() } catch (err) { toast(err.message) }
  })
}

function outbox() {
  document.getElementById('panel').innerHTML = data.outbox.length ? `<div class="scroll"><table><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr>
    ${data.outbox.map(o => `<tr><td>${when(o.created_at)}</td><td>${esc(o.recipient)}<small>${esc(o.booking_ref)}</small></td>
      <td><details><summary><b>${esc(o.subject)}</b></summary><pre style="white-space:pre-wrap;font-family:inherit;font-size:13px">${esc(o.body)}</pre></details></td>
      <td><span class="chip ${o.status === 'sent' ? 'green' : o.status === 'failed' ? 'red' : ''}">${esc(o.status)}</span>${o.error ? `<small>${esc(o.error)}</small>` : ''}</td></tr>`).join('')}</table></div>
    <p class="mute" style="margin-top:12px;font-size:13px;font-weight:600">“logged” = no email provider configured yet; set RESEND_API_KEY and EMAIL_FROM to send for real.</p>`
    : '<div class="card empty"><b>No emails yet.</b></div>'
}

key ? load().catch(() => {}) : login()
