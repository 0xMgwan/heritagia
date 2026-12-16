// Renders the link-preview images (1200x630) into public/og/ with headless Chrome:
//   node scripts/make-og.mjs
// Edit the design in scripts/og/template.html and the text below, then re-run.
// When Dodoma photos arrive, add `photo` (and `photo2`) to its entry.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public'), OUT = path.join(PUBLIC, 'og')
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const KAWE = { id: 'kawe', area: 'Kawe', city: 'Dar es Salaam', where: 'Kawe, Dar es Salaam', name: 'Mama Samia Apartments', price: '100,000', beds: 1, color: '#f5b800',
  photo: '/img/kawe/building.jpg', photo2: '/img/kawe/room.jpg', facts: ['1 bedroom', 'AC + heater', 'Wi-Fi', 'Parking'] }
const DODOMA = { id: 'dodoma', area: 'Dodoma', city: 'Dodoma', where: 'Dodoma, Tanzania', name: 'Heritagia Dodoma', price: '250,000', beds: 3, color: '#7ed6a8',
  facts: ['3 bedrooms', 'Sleeps 6', 'Kitchen', 'AC + heater'] }
const IMAGES = { home: { kind: 'home', stays: [KAWE, DODOMA] }, kawe: { kind: 'stay', stay: KAWE }, dodoma: { kind: 'stay', stay: DODOMA } }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' }
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname
  const file = p === '/og.html' ? path.join(ROOT, 'scripts/og/template.html') : path.join(PUBLIC, path.normalize(p))
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end() }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(0)
const port = server.address().port

fs.mkdirSync(OUT, { recursive: true })
for (const [name, data] of Object.entries(IMAGES)) {
  const png = path.join(OUT, `${name}.png`), jpg = path.join(OUT, `${name}.jpg`)
  const url = `http://127.0.0.1:${port}/og.html?d=${encodeURIComponent(JSON.stringify(data))}`
  await new Promise((resolve, reject) => {
    // Chrome blocks this event loop's server if run synchronously, so spawn it async
    import('node:child_process').then(({ execFile }) => execFile(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=1200,630', '--virtual-time-budget=8000', `--screenshot=${png}`, url], { timeout: 60_000 }, e => e ? reject(e) : resolve()))
  })
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', png, '--out', jpg], { stdio: 'ignore' })
  fs.rmSync(png)
  console.log(`public/og/${name}.jpg  ${Math.round(fs.statSync(jpg).size / 1024)} KB`)
}
server.close()
