// Light / dark theme. Loaded in <head> (not deferred) so the page never flashes the wrong colours.
// Follows the device setting until the visitor picks one with the toggle; then their choice is remembered.
(function () {
  var KEY = 'heritagia.theme', root = document.documentElement
  var media = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null
  var saved = function () { try { return localStorage.getItem(KEY) } catch (e) { return null } }
  function apply(t) {
    root.dataset.theme = t
    var m = document.querySelector('meta[name="theme-color"]')
    if (m) m.setAttribute('content', t === 'dark' ? '#12110f' : '#f5b800')
    var b = document.getElementById('theme-btn')
    if (b) b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')
  }
  apply(saved() || (media && media.matches ? 'dark' : 'light'))
  if (media && media.addEventListener) media.addEventListener('change', function (e) { if (!saved()) apply(e.matches ? 'dark' : 'light') })
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('theme-btn')
    if (!b) return
    apply(root.dataset.theme)
    b.addEventListener('click', function () {
      var t = root.dataset.theme === 'dark' ? 'light' : 'dark'
      try { localStorage.setItem(KEY, t) } catch (e) {}
      apply(t)
    })
  })
})()
