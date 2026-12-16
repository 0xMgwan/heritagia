// Custom icons and illustrations (paper & ink). No photos needed.
const S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"'
const P = {
  ac: '<rect x="3" y="5" width="18" height="8" rx="2"/><path d="M7 10h10M8 17l-1 3M12 17v3M16 17l1 3"/>',
  heater: '<path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a5 5 0 0 1 6.4 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>',
  parking: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 16.5v-9h3.5a2.7 2.7 0 0 1 0 5.4H9.5"/>',
  security: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.4-4.4"/>',
  hot_water: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  workspace: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  linen: '<path d="M4 7h16v4H4zM4 11v8M20 11v8M4 15h16"/>',
  kitchen: '<path d="M4 10h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM2 10h2M20 10h2M9 6c0-1 1-1 1-2M13 6c0-1 1-1 1-2"/>',
  sitting_room: '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM5 18v2M19 18v2"/>',
  tv: '<rect x="2.5" y="5" width="19" height="12" rx="2"/><path d="M8 21h8M9 2l3 3 3-3"/>',
  bed: '<path d="M3 18V6M3 13h18v5M21 18v-3a2 2 0 0 0-2-2M7 13v-2.5a1.5 1.5 0 0 1 1.5-1.5H11"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5.5 5.5 0 0 1 3.5 6"/>',
  bath: '<path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M6 19l-1 2M18 19l1 2"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.6"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  arrow: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  id: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5.5 16a3 3 0 0 1 6 0M14 10h4.5M14 13.5h3"/>',
  camera: '<path d="M3 8.5a2 2 0 0 1 2-2h2l1.5-2.5h7L17 6.5h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  alert: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v6M12 16.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.5"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
  copy: '<rect x="8" y="8" width="12.5" height="12.5" rx="2.5"/><path d="M16 8V5.5A2 2 0 0 0 14 3.5H5.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H8"/>',
  door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="15" cy="12.5" r="1.2" fill="currentColor"/>',
  chat: '<path d="M20.5 12a8.5 8.5 0 0 1-12.4 7.5L3.5 21l1.5-4.4A8.5 8.5 0 1 1 20.5 12z"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.3M8.3 13.2l7.4 4.3"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  nosmoke: '<path d="M3 15h13v3H3zM19 15v3M19 11c0-2-2-2-2-4M3 3l18 18"/>',
  noparty: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M3 3l18 18"/>',
  guests: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/><path d="M19 4v4M17 6h4"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
}
export const icon = (name, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${S} aria-hidden="true">${P[name] || P.star}</svg>`

const K = 'stroke="#141414" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"'
const win = (x, y, lit) => `<rect x="${x}" y="${y}" width="30" height="34" rx="5" fill="${lit ? '#f5b800' : '#8ec1ff'}" ${K}/><path d="M${x + 15} ${y}v34" stroke="#141414" stroke-width="3"/>`

function kawe(bg) {
  let w = ''
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) w += win(232 + c * 48, 92 + r * 52, (r * 3 + c) % 4 === 1 || (r === 2 && c === 2))
  return `<svg viewBox="0 0 600 360" role="img" aria-label="Illustration of Mama Samia Apartments in Kawe">
  <rect width="600" height="360" fill="${bg}"/>
  <circle cx="500" cy="80" r="44" fill="#fffdf8" ${K}/><path d="M500 18v-8M545 36l6-6M455 36l-6-6M562 80h8" ${K}/>
  <path d="M-10 270q40-14 80 0t80 0 80 0" fill="none" ${K}/>
  <path d="M-10 258h200v120H-10z" fill="#8ec1ff" ${K}/><path d="M10 290q20-10 40 0t40 0 40 0M30 320q20-10 40 0t40 0" fill="none" ${K}/>
  <path d="M110 300c-6-70 6-120 24-160" fill="none" stroke="#141414" stroke-width="10" stroke-linecap="round"/><path d="M110 300c-6-70 6-120 24-160" fill="none" stroke="#c47a3a" stroke-width="4" stroke-linecap="round"/>
  <path d="M134 140c-30-24-62-20-80-4 26-4 46 2 80 4zM134 140c10-34 40-48 66-40-24 6-44 18-66 40zM134 140c-34 0-52 22-58 46 16-20 34-34 58-46zM134 140c34-6 60 12 68 36-20-16-40-28-68-36z" fill="#12805c" ${K}/>
  <rect x="212" y="62" width="186" height="262" rx="10" fill="#fffdf8" ${K}/>
  <rect x="200" y="50" width="210" height="26" rx="8" fill="#e5452b" ${K}/>
  ${w}
  <rect x="404" y="120" width="34" height="22" rx="4" fill="#e9e2d3" ${K}/><path d="M410 136h22" ${K}/>
  <rect x="404" y="226" width="34" height="22" rx="4" fill="#e9e2d3" ${K}/><path d="M410 242h22" ${K}/>
  <path d="M280 324v-34a25 25 0 0 1 50 0v34" fill="#e5452b" ${K}/>
  <path d="M440 324v-70h48v70" fill="#fffdf8" ${K}/><path d="M440 254h48l-6-16h-36z" fill="#141414" ${K}/><rect x="452" y="270" width="24" height="18" rx="3" fill="#8ec1ff" ${K}/>
  <path d="M488 300h120" ${K}/><path d="M500 300v24M530 300v24M560 300v24M590 300v24" ${K}/>
  <path d="M-10 324h620" ${K}/><rect x="-10" y="324" width="620" height="40" fill="#e9e2d3"/><path d="M-10 324h620" ${K}/>
</svg>`
}

function dodoma(bg) {
  let w = ''
  for (let c = 0; c < 5; c++) w += win(168 + c * 56, 126, c % 2 === 0) + win(168 + c * 56, 206, c === 1 || c === 4)
  return `<svg viewBox="0 0 600 360" role="img" aria-label="Illustration of the Heritagia Dodoma apartment">
  <rect width="600" height="360" fill="${bg}"/>
  <circle cx="96" cy="76" r="40" fill="#f5b800" ${K}/>
  <path d="M-10 250q90-90 190-40t200-30 230 20v160H-10z" fill="#12805c" ${K}/>
  <path d="M-10 280q120-50 240-10t380-20v130H-10z" fill="#e9e2d3" ${K}/>
  <rect x="150" y="96" width="300" height="196" rx="10" fill="#fffdf8" ${K}/>
  <path d="M136 104l164-58 164 58z" fill="#e5452b" ${K}/>
  ${w}
  <path d="M150 190h300" ${K}/><path d="M156 190v-8h288v8" fill="#141414" ${K}/>
  <path d="M276 292v-40a24 24 0 0 1 48 0v40" fill="#f5b800" ${K}/>
  <path d="M520 300c0-40-4-70-12-96M520 300c2-40 8-70 20-96" fill="#c47a3a" ${K}/>
  <path d="M470 210c-6-30 14-48 36-44 2-24 34-30 48-12 22-4 38 18 28 38 10 18-8 34-28 28-14 14-40 10-48-4-20 10-40 4-36-6z" fill="#7ed6a8" ${K}/>
  <rect x="40" y="262" width="84" height="34" rx="10" fill="#e5452b" ${K}/><path d="M56 262l12-20h40l12 20" fill="#8ec1ff" ${K}/><circle cx="62" cy="298" r="9" fill="#141414"/><circle cx="104" cy="298" r="9" fill="#141414"/>
  <path d="M-10 306h620" ${K}/>
</svg>`
}

export const illustration = (id, bg) => (id === 'dodoma' ? dodoma : kawe)(bg || (id === 'dodoma' ? '#7ed6a8' : '#f5b800'))
