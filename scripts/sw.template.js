// Clarity's service worker: keeps the whole app on the device so it works offline.
// Built by scripts/build-sw.mjs, which fills in the version and the list of files.
const VERSION = '__VERSION__', CORE = __CORE__, LATER = __LATER__, NAME = `clarity-${VERSION}`

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(NAME), old = await caches.keys()
    // files with a hash in their name never change, so an update takes them from the version before
    await Promise.all(CORE.map(async (u) => { const had = u.includes('/_next/static/') && (await fromAny(old, u)); if (had) await c.put(u, had); else { const r = await fetch(u, { cache: 'reload' }); if (!r.ok) throw new Error(u); await c.put(u, r) } }))
    await self.skipWaiting()
  })())
})
async function fromAny(names, u) { for (const n of names) { if (!n.startsWith('clarity-') || n === NAME) continue; const r = await (await caches.open(n)).match(u); if (r) return r } }

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    await self.clients.claim()
    const c = await caches.open(NAME)
    // the larger files (fonts for printing, drawings) follow without holding anything up
    for (const u of LATER) { if (await c.match(u)) continue; try { const r = await fetch(u); if (r.ok) await c.put(u, r) } catch { return } }
    for (const n of await caches.keys()) if (n.startsWith('clarity-') && n !== NAME) await caches.delete(n)
  })())
})

const PAGES = new Set(CORE.filter((u) => !/\.\w+$/.test(u)))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // the newest page when there is a connection, the kept one when there is not
    const path = u.pathname.replace(/(.)\/$/, '$1').replace(/\.html$/, ''), kept = () => caches.match(PAGES.has(path) ? path : '/404.html')
    e.respondWith((async () => { const slow = new Promise((ok) => setTimeout(ok, 3000)).then(kept); try { return await Promise.race([fetch(e.request), slow.then((r) => r ?? new Promise(() => {}))]) } catch { return (await kept()) ?? Response.error() } })())
    return
  }
  e.respondWith((async () => {
    const had = await caches.match(e.request, { ignoreSearch: true })
    if (had) return had
    const r = await fetch(e.request)
    if (r.ok && /^\/(_next\/static|fonts|art|previews|icons)\//.test(u.pathname)) (await caches.open(NAME)).put(e.request, r.clone())
    return r
  })())
})
