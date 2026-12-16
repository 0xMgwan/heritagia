// English / Kiswahili. Every guest-facing string in the site is written as L('English', 'Kiswahili'),
// so both versions sit side by side. Starts in Kiswahili for phones set to Swahili; the header button switches.
const KEY = 'heritagia.lang'
export let lang = (() => {
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'sw') return s } catch {}
  return /^sw\b/i.test(navigator.language || '') ? 'sw' : 'en'
})()

/** Pick the text for the current language. */
export const L = (en, sw) => lang === 'sw' ? sw : en
export const locale = () => lang === 'sw' ? 'sw-TZ' : 'en-GB'

export function setLang(l) {
  lang = l === 'sw' ? 'sw' : 'en'
  try { localStorage.setItem(KEY, lang) } catch {}
  applyStatic()
}

/** The page shell (header, footer) marks translatable bits with data-sw="…". */
export function applyStatic() {
  document.documentElement.lang = lang
  document.querySelectorAll('[data-sw]').forEach(el => {
    if (el.dataset.en === undefined) el.dataset.en = el.innerHTML
    el.innerHTML = lang === 'sw' ? el.dataset.sw : el.dataset.en
  })
  document.querySelectorAll('[data-sw-label]').forEach(el => {
    if (el.dataset.enLabel === undefined) el.dataset.enLabel = el.getAttribute('aria-label') || ''
    el.setAttribute('aria-label', lang === 'sw' ? el.dataset.swLabel : el.dataset.enLabel)
  })
  const b = document.getElementById('lang-btn')
  if (b) { b.textContent = lang === 'sw' ? 'EN' : 'SW'; b.title = lang === 'sw' ? 'Switch to English' : 'Badili kwenda Kiswahili'; b.setAttribute('aria-label', b.title) }
  document.querySelectorAll('[data-lang]').forEach(a => a.classList.toggle('on', a.dataset.lang === lang))
}
