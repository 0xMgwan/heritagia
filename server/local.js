// Local dev / self-hosting: serves public/ and hands /api/* to the same handler Vercel runs.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import handler from './app.js'
import { paymentsInfo, refreshAllPending } from './payments.js'

const PORT = Number(process.env.PORT || 8080)
const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json' }

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname)
  if (rel === '/') rel = '/index.html'
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html'
  let file = path.join(PUBLIC_DIR, path.normalize(rel))
  if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(PUBLIC_DIR, 'index.html')
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' })
  fs.createReadStream(file).pipe(res)
}

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x')
  if (pathname.startsWith('/api/') || /^\/stay\/[\w-]+\/?$/.test(pathname)) return handler(req, res)
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
  serveStatic(res, pathname)
}).listen(PORT, () => {
  const p = paymentsInfo()
  console.log(`Heritagia on http://localhost:${PORT}  ·  admin: /admin  ·  payments: ${p.provider ?? 'OFF'}${p.provider === 'ntzs' ? (p.livemode ? ' (LIVE)' : ' (test)') : ''}`)
})

// Release lapsed holds and poll in-flight payments once a minute (on Vercel a cron does this; the webhook is the fast path).
setInterval(() => refreshAllPending().catch(e => console.error('[sweep]', e)), 60_000).unref()
