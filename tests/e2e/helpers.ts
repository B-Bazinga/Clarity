import { expect, type Page } from '@playwright/test'
import type { Element, Placement, Project } from '../../src/features/document/types'

/** Fails the test on any page error, console error or request to another site. */
export function watch(page: Page) {
  const bad: string[] = []
  page.on('pageerror', (e) => bad.push(`page: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text())) bad.push(`console: ${m.text()}`) })
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4300|blob:|data:)/.test(r.url())) bad.push(`left the device: ${r.url()}`); if (!['GET', 'HEAD'].includes(r.method())) bad.push(`sent something: ${r.method()} ${r.url()}`) })
  return bad
}

export async function newBoard(page: Page, name: string, from = 'blank') {
  await page.goto(`/new?from=${from}`)
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Make the board' }).locator('visible=true').click()
  await page.waitForURL(/\/board\?id=/)
  await page.waitForSelector('.canvas[data-view]')
  await page.waitForTimeout(500)
  return new URL(page.url()).searchParams.get('id')!
}

/** What is really in the browser's database. */
export const stored = (page: Page, id: string) => page.evaluate((id) => new Promise<Project>((ok, no) => {
  const r = indexedDB.open('clarity')
  r.onerror = () => no(r.error)
  r.onsuccess = () => { const g = r.result.transaction('documents').objectStore('documents').get(id); g.onsuccess = () => { r.result.close(); ok(g.result?.project) } }
}), id)
export const rows = (page: Page, store: string) => page.evaluate((store) => new Promise<number>((ok, no) => {
  const r = indexedDB.open('clarity')
  r.onerror = () => no(r.error)
  r.onsuccess = () => { const g = r.result.transaction(store).objectStore(store).count(); g.onsuccess = () => { r.result.close(); ok(g.result) } }
}), store)

/** Waits until the saved board looks the way it should. */
export const until = async (page: Page, id: string, what: (p: Project) => unknown) => { await expect.poll(async () => { const p = await stored(page, id); return p ? !!what(p) : false }, { timeout: 8000 }).toBe(true); return stored(page, id) }
export const settled = (page: Page) => expect(page.locator('[data-save]')).toHaveAttribute('data-save', 'saved')
export const things = (p: Project): { p: Placement; e: Element }[] => p.board.items.map((i) => ({ p: i, e: p.elements[i.el] }))

/** Where something on the board is on the screen. */
export async function spot(page: Page, p: Placement, fx = 0.5, fy = 0.5) {
  const c = page.locator('.canvas'), box = (await c.boundingBox())!, [s, x, y] = (await c.getAttribute('data-view'))!.split(',').map(Number)
  return { x: box.x + x + (p.x + p.w * fx) * s, y: box.y + y + (p.y + p.h * fy) * s, s }
}
export async function drag(page: Page, a: { x: number; y: number }, b: { x: number; y: number }, steps = 8) {
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps }); await page.mouse.up()
}

/** A real picture made on the spot, as a file. Transparent ones have clear corners. */
export async function photo(page: Page, name: string, w: number, h: number, o: { type?: string; clear?: boolean; hue?: number } = {}) {
  const b64 = await page.evaluate(async ({ w, h, type, clear, hue }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d')!
    if (clear) { g.fillStyle = 'rgb(20,120,60)'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.4, h * 0.4, 0, 0, 7); g.fill() } else {
      const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, `hsl(${hue},70%,60%)`); l.addColorStop(1, `hsl(${hue + 90},70%,35%)`); g.fillStyle = l; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 300; i++) { g.fillStyle = `hsla(${(hue + i * 7) % 360},60%,50%,.4)`; g.fillRect((i * 977) % w, (i * 613) % h, w / 12, h / 12) }
    }
    const b = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), type, 0.9)), u = new Uint8Array(await b.arrayBuffer())
    let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192))
    return btoa(s)
  }, { w, h, type: o.type ?? 'image/jpeg', clear: !!o.clear, hue: o.hue ?? 200 })
  return { name, mimeType: o.type ?? 'image/jpeg', buffer: Buffer.from(b64, 'base64') }
}
