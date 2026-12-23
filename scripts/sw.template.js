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

// The browser holds every request until this is done, so nothing slow may happen here.
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// The larger files (fonts for printing, drawings) follow when a page says it has finished loading.
let busy = null
self.addEventListener('message', (e) => { if (e.data === 'later') e.waitUntil((busy ??= later().finally(() => { busy = null }))) })
async function later() {
  const c = await caches.open(NAME), have = new Set((await c.keys()).map((r) => new URL(r.url).pathname)), todo = LATER.filter((u) => !have.has(u))
  const old = (await caches.keys()).filter((n) => n.startsWith('clarity-') && n !== NAME)
  try { await Promise.all([1, 2, 3, 4].map(async () => { for (let u; (u = todo.shift());) { const r = await fetch(u); if (r.ok) await c.put(u, r) } })) } catch { return }
  for (const n of old) await caches.delete(n)
}
/** This version first, then whatever an older one still has. */
const find = async (what, o) => (await (await caches.open(NAME)).match(what, o)) ?? caches.match(what, o)

const PAGES = new Set(CORE.filter((u) => !/\.\w+$/.test(u)))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // the newest page when there is a connection, the kept one when there is not
    const path = u.pathname.replace(/(.)\/$/, '$1').replace(/\.html$/, ''), kept = () => find(PAGES.has(path) ? path : '/404.html')
    e.respondWith((async () => { const slow = new Promise((ok) => setTimeout(ok, 3000)).then(kept); try { return await Promise.race([fetch(e.request), slow.then((r) => r ?? new Promise(() => {}))]) } catch { return (await kept()) ?? Response.error() } })())
    return
  }
  e.respondWith((async () => {
    const had = await find(e.request, { ignoreSearch: true })
    if (had) return had
    const r = await fetch(e.request)
    if (r.ok && /^\/(_next\/static|fonts|art|previews|icons)\//.test(u.pathname)) (await caches.open(NAME)).put(e.request, r.clone())
    return r
  })())
})
