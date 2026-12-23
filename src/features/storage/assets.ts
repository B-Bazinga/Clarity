// Photos. The original file is kept as it came; small copies are made for the screen.
import type { Id } from '@/features/document/types'
import { makeCanvas, type Picture } from '@/features/scene/canvas'
import { db, type AssetRow } from './db'
import { PlainError } from './errors'

export type AssetInfo = Omit<AssetRow, 'blob'>
export const MAX_FILE = 100 * 1024 * 1024
const SMALL = 320, MEDIUM = 1280, LARGE = 4096

/** Pictures that come with Clarity. They are files of the app, not of the person. */
export const ART: Record<string, string> = {
  sea: 'Sailing boat at sea', cabin: 'Cabin in the mountains', lemons: 'Bowl of lemons', road: 'Desert road', plant: 'House plant',
  track: 'Running track', bike: 'Bicycle with flowers', books: 'Books and a cup', chair: 'Green armchair', city: 'City at night',
  desk: 'Desk by a window', jar: 'Jar of coins', kayak: 'Kayak from above', tent: 'Tent under the stars', window: 'View from a plane',
}
export const isArt = (id: Id) => id.startsWith('art:')
export const artId = (name: string) => `art:${name}`

export async function hashOf(data: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('')
}

function drawTo(src: CanvasImageSource, w: number, h: number, longest: number): HTMLCanvasElement {
  const k = Math.min(1, longest / Math.max(w, h)), c = makeCanvas(w * k, h * k), g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, c.width, c.height)
  return c
}
const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), type, q))

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' })
}

/** SVG files are turned into a plain picture, so nothing inside them can run. */
async function svgToPng(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([await file.arrayBuffer()], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url), k = 2400 / Math.max(img.naturalWidth || 800, img.naturalHeight || 600)
    const c = makeCanvas((img.naturalWidth || 800) * k, (img.naturalHeight || 600) * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await toBlob(c, 'image/png')
  } finally { URL.revokeObjectURL(url) }
}
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('No picture')); i.src = src })
}

export async function readPhoto(file: Blob, name: string): Promise<{ asset: AssetRow; small: Blob; medium: Blob }> {
  if (file.size > MAX_FILE) throw new PlainError(`${name} is larger than 100 MB.`)
  const heic = /hei[cf]$/i.test(name) || /hei[cf]/i.test(file.type)
  let blob: Blob = file, bitmap: ImageBitmap
  try {
    if (/svg/i.test(file.type) || /\.svg$/i.test(name)) blob = await svgToPng(file)
    bitmap = await decode(blob)
  } catch {
    throw new PlainError(heic ? `${name} is in Apple’s HEIC format, which this browser cannot open. Save it as JPEG first.` : `${name} is not a picture this browser can open.`)
  }
  const { width: w, height: h } = bitmap
  const alpha = /png|webp|gif|avif/i.test(blob.type)
  const save = (longest: number) => toBlob(drawTo(bitmap, w, h, longest), alpha ? 'image/webp' : 'image/jpeg', 0.86)
  const [small, medium, id] = await Promise.all([save(SMALL), save(MEDIUM), blob.arrayBuffer().then(hashOf)])
  bitmap.close()
  return { asset: { id, blob, mime: blob.type || 'image/jpeg', w, h, size: blob.size, name, added: Date.now() }, small, medium }
}

/** Stores a photo. The same photo twice takes no extra room. */
export async function addPhoto(file: Blob, name: string): Promise<AssetInfo> {
  const { asset, small, medium } = await readPhoto(file, name)
  const old = await db.assets.get(asset.id)
  if (old) return info(old)
  held.set(asset.id, info(asset))
  try {
    await db.transaction('rw', db.assets, db.thumbs, async () => { await db.assets.put(asset); await db.thumbs.put({ id: asset.id, small, medium }) })
  } catch (e) {
    // no room: the photo still works until the page is closed
    unsaved.set(asset.id, asset)
    throw Object.assign(new Error('not stored', { cause: e }), { asset: info(asset) })
  }
  return info(asset)
}
const info = (a: AssetRow): AssetInfo => { const { blob, ...rest } = a; void blob; return rest }
const held = new Map<Id, AssetInfo>()
/** Photos that could not be written because the device is full. */
export const unsaved = new Map<Id, AssetRow>()

export async function retryUnsaved() {
  for (const a of [...unsaved.values()]) { unsaved.delete(a.id); await addPhoto(a.blob, a.name) }
}

export async function getAsset(id: Id): Promise<AssetRow | null> {
  return unsaved.get(id) ?? (await db.assets.get(id)) ?? null
}
export async function assetInfo(id: Id): Promise<AssetInfo | null> {
  if (isArt(id)) return { id, mime: 'image/svg+xml', w: 800, h: 600, size: 0, name: ART[id.slice(4)] ?? 'Picture', added: 0 }
  const known = held.get(id)
  if (known) return known
  const a = await getAsset(id)
  if (!a) return null
  const i = info(a)
  held.set(id, i)
  return i
}
export async function listPhotos(): Promise<AssetInfo[]> {
  const out: AssetInfo[] = []
  await db.assets.orderBy('added').reverse().each((a) => { out.push(info(a)); held.set(a.id, info(a)) })
  return out
}
export async function thumbBlob(id: Id): Promise<Blob | null> {
  const t = await db.thumbs.get(id)
  return t?.small ?? unsaved.get(id)?.blob ?? null
}

/** Photos on no board, thrown-away boards included. */
export async function unusedPhotos(): Promise<AssetInfo[]> {
  const used = new Set((await db.boards.toArray()).flatMap((b) => b.assets))
  return (await listPhotos()).filter((a) => !used.has(a.id))
}
export async function deletePhotos(ids: Id[]) {
  // checked again at the last moment, in case a board started using one
  const used = new Set((await db.boards.toArray()).flatMap((b) => b.assets))
  const go = ids.filter((id) => !used.has(id))
  await db.transaction('rw', db.assets, db.thumbs, () => Promise.all([db.assets.bulkDelete(go), db.thumbs.bulkDelete(go)]))
  for (const id of go) { held.delete(id); pictures.forget(id) }
  return go.length
}

// ---- pictures ready to draw

type Level = 's' | 'm' | 'l'
type Entry = { pic: Picture; px: number; used: number }
const ORDER: Level[] = ['s', 'm', 'l']

class Pictures {
  private ready = new Map<string, Entry>()
  private busy = new Map<string, Promise<Picture | null>>()
  private missing = new Set<Id>()
  private listeners = new Set<() => void>()
  private tick = 0
  private budget = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 70e6 : 260e6

  onChange(f: () => void) { this.listeners.add(f); return () => void this.listeners.delete(f) }
  isMissing(id: Id) { return this.missing.has(id) }

  /** The best picture at hand. A sharper one is fetched if it is needed. */
  get = (id: Id, px: number, grey: boolean): Picture | null => {
    const want: Level = px <= SMALL * 1.1 ? 's' : px <= MEDIUM * 1.15 ? 'm' : 'l'
    const key = (l: Level) => `${id}|${l}|${grey ? 'g' : ''}`
    const best = this.ready.get(key(want))
    if (best) { best.used = ++this.tick; return best.pic }
    void this.load(id, want, grey)
    for (const l of ['l', 'm', 's'] as Level[]) { const e = this.ready.get(key(l)); if (e) { e.used = ++this.tick; return e.pic } }
    return null
  }

  load(id: Id, level: Level, grey: boolean): Promise<Picture | null> {
    const key = `${id}|${level}|${grey ? 'g' : ''}`
    const hit = this.ready.get(key)
    if (hit) return Promise.resolve(hit.pic)
    let job = this.busy.get(key)
    if (!job) {
      job = this.make(id, level, grey).then((pic) => {
        this.busy.delete(key)
        if (!pic) { this.missing.add(id); for (const f of this.listeners) f(); return null }
        this.missing.delete(id)
        this.ready.set(key, { pic, px: pic.w * pic.h, used: ++this.tick })
        this.trim()
        for (const f of this.listeners) f()
        return pic
      }).catch(() => { this.busy.delete(key); this.missing.add(id); for (const f of this.listeners) f(); return null })
      this.busy.set(key, job)
    }
    return job
  }

  private async make(id: Id, level: Level, grey: boolean): Promise<Picture | null> {
    let src: CanvasImageSource, w: number, h: number
    if (isArt(id)) {
      const img = await loadImage(`/art/${id.slice(4)}.svg`), long = level === 's' ? 400 : level === 'm' ? 1280 : 3200
      // scaled from the drawing itself, so it is sharp at any size
      w = long; h = Math.round((long * img.naturalHeight) / img.naturalWidth)
      const c = makeCanvas(w, h)
      c.getContext('2d')!.drawImage(img, 0, 0, w, h)
      src = c
    } else {
      const row = level === 'l' ? null : await db.thumbs.get(id)
      const blob = level === 's' ? row?.small : level === 'm' ? row?.medium : null
      const b = await decode(blob ?? (await getAsset(id))?.blob ?? Promise.reject(new Error('missing')) as never)
      const top = this.budget < 100e6 ? 2600 : LARGE
      if (Math.max(b.width, b.height) > top) { const c = drawTo(b, b.width, b.height, top); b.close(); src = c; w = c.width; h = c.height }
      else { src = b; w = b.width; h = b.height }
    }
    if (grey) { src = toGrey(src, w, h) }
    return { image: src, w, h }
  }

  /** Forgets the least used pictures when memory runs high. */
  private trim() {
    let total = 0
    for (const e of this.ready.values()) total += e.px
    if (total <= this.budget) return
    for (const [k, e] of [...this.ready.entries()].sort((a, b) => a[1].used - b[1].used)) {
      if (total <= this.budget * 0.8) break
      if (k.includes('|s|') || this.tick - e.used < 60) continue
      this.ready.delete(k); total -= e.px
      if (e.pic.image instanceof ImageBitmap) e.pic.image.close()
    }
  }
  forget(id: Id) { for (const k of [...this.ready.keys()]) if (k.startsWith(`${id}|`)) this.ready.delete(k) }
  levels = ORDER
}

export function toGrey(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = makeCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(src, 0, 0, w, h)
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data
  for (let i = 0; i < p.length; i += 4) { const v = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114; p[i] = p[i + 1] = p[i + 2] = v }
  g.putImageData(d, 0, 0)
  return c
}

export const pictures = new Pictures()

/** The full picture, for printing. The caller closes it. */
export async function openOriginal(id: Id, px: number): Promise<{ image: CanvasImageSource; w: number; h: number; alpha: boolean; close(): void } | null> {
  if (isArt(id)) {
    const img = await loadImage(`/art/${id.slice(4)}.svg`), w = Math.min(6000, Math.max(800, Math.ceil(px))), h = Math.round((w * img.naturalHeight) / img.naturalWidth)
    const c = makeCanvas(w, h)
    c.getContext('2d')!.drawImage(img, 0, 0, w, h)
    return { image: c, w, h, alpha: false, close() { c.width = c.height = 0 } }
  }
  const a = await getAsset(id)
  if (!a) return null
  const b = await decode(a.blob)
  return { image: b, w: b.width, h: b.height, alpha: /png|webp|gif|avif/i.test(a.mime), close: () => b.close() }
}
