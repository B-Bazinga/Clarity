// A small static server for the built site, the same way Vercel serves it:
// /boards finds boards.html. Used by `npm start` and by the browser tests.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.ico': 'image/x-icon' }
export function serve(folder, port, extra = {}) {
  const root = path.resolve(folder)
  let headers = {}
  try { for (const h of JSON.parse(fs.readFileSync('vercel.json', 'utf8')).headers) if (h.source === '/(.*)') for (const { key, value } of h.headers) headers[key] = value } catch { /* no headers yet */ }
  delete headers['Strict-Transport-Security']
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (extra[url]) { res.writeHead(200, { 'Content-Type': extra[url].type }); res.end(extra[url].body); return }
    const base = path.join(root, url)
    const file = base.startsWith(root) && [base, `${base}.html`, path.join(base, 'index.html')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile())
    const missing = path.join(root, '404.html')
    const found = file || (fs.existsSync(missing) ? missing : null)
    if (!found) { res.writeHead(404); res.end('Not found'); return }
    res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[path.extname(found)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', ...headers })
    fs.createReadStream(found).pipe(res)
  })
  return new Promise((ok, no) => { server.on('error', no); server.listen(port, '127.0.0.1', () => ok(server)) })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4300)
  await serve('out', port)
  console.log(`Clarity is at http://localhost:${port}`)
}
