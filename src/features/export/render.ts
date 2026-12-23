// Makes the files. Always drawn again from the board's own data at full size,
// never from what is on the screen.
import { zipSync } from 'fflate'
import { contentBox, grow, outline, pageBox, isFrame } from '@/features/document/geometry'
import type { Box, PrintFrame, Project, Surface } from '@/features/document/types'
import { BOARD, UNITS_PER_MM } from '@/features/document/types'
import { composeSurface, facesNeeded, type Op } from '@/features/scene/compose'
import { forgetMeasurements, makeCanvas, measurer, paint, type Picture } from '@/features/scene/canvas'
import { faceFile, loadFaces } from '@/features/scene/fonts'
import { isArt, openOriginal, toGrey } from '@/features/storage/assets'
import { PlainError } from '@/features/storage/errors'
import { fileName } from '@/lib/format'
import { Pdf } from './pdf'
import { INCH, paintPdf } from './pdfPaint'
import { jpegDensity, writePng } from './png'

export const DPI = 300
export type Kind = 'pdf' | 'png' | 'jpeg'
export type Options = { kind: Kind; pages: string[]; bleed: boolean; marks: boolean }
export type Progress = (done: number, words: string) => void
export type Result = { blob: Blob; name: string; dpi: number }
export class Cancelled extends Error {}

/** The space outside the paper that holds the crop marks, in mm. */
export const MARKS = 9

/** A page, or the whole board as if it were one. Sizes in board units. */
export type Sheet = { id: string; name: string; surface: Surface | PrintFrame; box: Box; bleed: number }
export function sheet(project: Project, id: string, bleed: boolean): Sheet | null {
  if (id === BOARD) {
    const b = contentBox(project, project.board.items)
    return b && { id, name: 'Board', surface: project.board, box: grow(b, Math.max(24, Math.max(b.w, b.h) * 0.03)), bleed: 0 }
  }
  const f = project.frames.find((q) => q.id === id)
  return f ? { id, name: f.name, surface: f, box: pageBox(f), bleed: bleed ? f.bleed * UNITS_PER_MM : 0 } : null
}
/** Where the crop marks go, for a box and the gap to leave next to it. */
export function cropMarks(b: Box, gap: number, long: number): [number, number, number, number][] {
  const r = b.x + b.w, d = b.y + b.h, out: [number, number, number, number][] = []
  for (const x of [b.x, r]) out.push([x, b.y - gap, x, b.y - gap - long], [x, d + gap, x, d + gap + long])
  for (const y of [b.y, d]) out.push([b.x - gap, y, b.x - gap - long, y], [r + gap, y, r + gap + long, y])
  return out
}
const markGap = (s: Sheet) => Math.max(s.bleed, 2 * UNITS_PER_MM) + UNITS_PER_MM

const breathe = () => new Promise<void>((r) => setTimeout(r))

export async function render(project: Project, o: Options, progress: Progress, signal: AbortSignal): Promise<Result> {
  const check = () => { if (signal.aborted) throw new Cancelled() }
  const sheets = o.pages.map((id) => sheet(project, id, o.bleed)).filter((s) => !!s)
  if (!sheets.length) throw new PlainError('There is nothing to export yet.')
  progress(0, 'Getting the fonts')
  if (await loadFaces(facesNeeded(project))) forgetMeasurements()
  check()
  const base = (s?: Sheet) => fileName([project.name, s && s.id !== BOARD ? s.name : '', s && isFrame(s.surface) && /^A\d$/.test(s.surface.preset) ? s.surface.preset : ''].filter(Boolean).join(' '))

  if (o.kind === 'pdf') {
    const blob = await makePdf(project, sheets, o, progress, check)
    return { blob, name: `${sheets.length === 1 ? base(sheets[0]) : base()}.pdf`, dpi: DPI }
  }
  const files: { name: string; blob: Blob; dpi: number }[] = [], ext = o.kind === 'png' ? 'png' : 'jpg'
  for (const [i, s] of sheets.entries()) {
    const part: Progress = (d, w) => progress((i + d) / sheets.length, w)
    const made = await makePicture(project, s, o.kind, part, check)
    let name = `${base(s)}.${ext}`
    for (let n = 2; files.some((f) => f.name === name); n++) name = `${base(s)} ${n}.${ext}`
    files.push({ name, ...made })
  }
  if (files.length === 1) return files[0]
  const parts: Record<string, Uint8Array> = {}
  for (const f of files) parts[f.name] = new Uint8Array(await f.blob.arrayBuffer())
  return { blob: new Blob([zipSync(parts, { level: 0 }) as BlobPart], { type: 'application/zip' }), name: `${base()} ${ext.toUpperCase()}.zip`, dpi: Math.min(...files.map((f) => f.dpi)) }
}

async function makePdf(project: Project, sheets: Sheet[], o: Options, progress: Progress, check: () => void): Promise<Blob> {
  const pdf = new Pdf(), PT = INCH * 72, fonts = new Map<string, Uint8Array>()
  await Promise.all([...new Set(facesNeeded(project).map(faceFile))].map(async (f) => { const r = await fetch(`/fonts/${f}.ttf`).catch(() => null); if (r?.ok) fonts.set(f, new Uint8Array(await r.arrayBuffer())) }))
  const compose = (s: Sheet) => composeSurface(project, s.surface, measurer, 0, grow(s.box, s.bleed))
  const all = sheets.map(compose), total = Math.max(1, all.reduce((n, l) => n + l.length, 0))
  let done = 0
  for (const [i, s] of sheets.entries()) {
    const pad = o.marks && isFrame(s.surface) ? Math.max(MARKS * UNITS_PER_MM, markGap(s) + 6 * UNITS_PER_MM) : s.bleed
    const w = (s.box.w + pad * 2) * PT, h = (s.box.h + pad * 2) * PT, x = (pad - s.box.x) * PT, y = h - (pad - s.box.y) * PT
    const area = grow(s.box, s.bleed), box = (b: Box) => [b.x * PT + x, y - (b.y + b.h) * PT, (b.x + b.w) * PT + x, y - b.y * PT]
    let content = `q ${PT.toFixed(6)} 0 0 ${(-PT).toFixed(6)} ${x.toFixed(4)} ${y.toFixed(4)} cm\nq ${area.x} ${area.y} ${area.w} ${area.h} re W n\n`
    const tools = {
      fonts, check, dpi: DPI, grey: toGrey,
      original: async (id: string, px: number) => { const p = await openOriginal(id, px); return p && { ...p, flat: isArt(id) } },
    }
    for (const op of all[i]) {
      check()
      content += await paintPdf(pdf, [op], tools)
      progress((done++ / total) * 0.94, sheets.length > 1 ? `Drawing ${s.name}` : 'Drawing the page')
      if (done % 6 === 0) await breathe()
    }
    content += 'Q\n'
    if (o.marks && isFrame(s.surface)) content += `/${pdf.opacity(1)} gs 0 0 0 RG 1 w 0 J [] 0 d\n${cropMarks(s.box, markGap(s), 5 * UNITS_PER_MM).map((m) => `${m[0]} ${m[1]} m ${m[2]} ${m[3]} l S`).join('\n')}\n`
    content += 'Q\n'
    const links = s.surface.items.flatMap((p) => { const e = project.elements[p.el]; return e?.type === 'link' ? [{ box: box(outline(p)), url: e.url }] : [] })
    pdf.page({ media: [w, h], trim: box(s.box), bleed: box(area), content, links })
  }
  progress(0.96, 'Putting the file together')
  await breathe()
  check()
  return pdf.finish(sheets.length === 1 ? `${project.name}, ${sheets[0].name}` : project.name)
}

/** Every photo the steps use, with the most pixels any of them needs. */
export function photosIn(ops: Op[], k = 1, out = new Map<string, { asset: string; grey: boolean; px: number }>()) {
  for (const o of ops) {
    if (o.op === 'group') photosIn(o.ops, k * o.k, out)
    if (o.op === 'image') { const key = `${o.asset}|${o.grey}`, px = Math.max(o.w, o.h) * k * o.zoom; out.set(key, { asset: o.asset, grey: o.grey, px: Math.max(px, out.get(key)?.px ?? 0) }) }
  }
  return out
}

async function makePicture(project: Project, s: Sheet, kind: 'png' | 'jpeg', progress: Progress, check: () => void): Promise<{ blob: Blob; dpi: number }> {
  const area = grow(s.box, s.bleed), ops = composeSurface(project, s.surface, measurer, 0, area)
  let dpi = DPI, w = 0, h = 0
  const size = () => { w = Math.max(1, Math.round(area.w * INCH * dpi)); h = Math.max(1, Math.round(area.h * INCH * dpi)) }
  size()
  // a JPEG needs the whole page on one canvas, which small devices may refuse
  if (kind === 'jpeg') while (!fits(w, h)) { dpi = Math.floor(dpi * 0.85); size(); if (dpi < 60) throw new PlainError('This device cannot make a picture this large. Try PDF or PNG.') }
  else if (w > 16000) { dpi = Math.floor((dpi * 16000) / w); size() }
  const k = INCH * dpi, ready = new Map<string, Picture>(), needs = [...photosIn(ops, k)]
  // one photo at a time is opened in full, then kept only as large as it will be printed
  for (const [i, [key, n]] of needs.entries()) {
    check()
    progress((i / needs.length) * 0.4, 'Opening the photos')
    const src = await openOriginal(n.asset, n.px)
    if (!src) continue
    const f = Math.min(1, n.px / Math.max(src.w, src.h) * Math.max(src.w / src.h, src.h / src.w), Math.sqrt(16e6 / (src.w * src.h)))
    let c = makeCanvas(src.w * f, src.h * f)
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(src.image, 0, 0, c.width, c.height)
    src.close()
    if (n.grey) c = toGrey(c, c.width, c.height)
    ready.set(key, { image: c, w: c.width, h: c.height })
  }
  const source = (asset: string, _: number, grey: boolean) => ready.get(`${asset}|${grey}`) ?? null
  const draw = (g: CanvasRenderingContext2D, y: number) => { g.setTransform(k, 0, 0, k, -area.x * k, -area.y * k - y); paint(g, ops, source) }
  try {
    if (kind === 'png') {
      const rows = Math.max(16, Math.min(512, Math.floor(8e6 / w))), c = makeCanvas(w, Math.min(rows, h)), g = c.getContext('2d', { willReadFrequently: true })!
      const blob = await writePng(w, h, dpi, c.height, async (y, n) => {
        check()
        progress(0.4 + (y / h) * 0.58, 'Drawing the picture')
        await breathe()
        g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, w, c.height)
        draw(g, y)
        return g.getImageData(0, 0, w, n).data
      })
      return { blob, dpi }
    }
    progress(0.5, 'Drawing the picture')
    await breathe()
    const c = makeCanvas(w, h), g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
    draw(g, 0)
    check()
    progress(0.8, 'Putting the file together')
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.93))
    c.width = c.height = 0
    if (!b) throw new PlainError('This device ran out of memory for that. Try PDF or PNG.')
    return { blob: await jpegDensity(b, dpi), dpi }
  } finally { for (const p of ready.values()) { const c = p.image as HTMLCanvasElement; c.width = c.height = 0 } }
}

function fits(w: number, h: number): boolean {
  try {
    const c = makeCanvas(w, h), g = c.getContext('2d')
    if (!g || c.width !== w || c.height !== h) return false
    g.fillStyle = '#f00'; g.fillRect(w - 1, h - 1, 1, 1)
    const ok = g.getImageData(w - 1, h - 1, 1, 1).data[0] === 255
    c.width = c.height = 0
    return ok
  } catch { return false }
}

/** A rough size in bytes, to show before the file is made. */
export function guessSize(project: Project, o: Options, find: (asset: string) => { w: number; h: number } | null): number {
  let total = 0
  for (const id of o.pages) {
    const s = sheet(project, id, o.bleed)
    if (!s) continue
    const k = INCH * DPI, paper = s.box.w * k * s.box.h * k
    let photos = 0, art = 0
    for (const p of s.surface.items) {
      const e = project.elements[p.el]
      if (e?.type !== 'image') continue
      const px = p.w * k * p.h * k, a = find(e.asset)
      if (isArt(e.asset)) art += px; else if (a) photos += Math.min(px, (a.w * a.h) / e.zoom ** 2)
    }
    total += o.kind === 'pdf' ? 120000 + photos * 0.35 + art * 0.03 : o.kind === 'png' ? 400000 + photos * 1.7 + art * 0.1 + paper * 0.02 : 200000 + photos * 0.4 + art * 0.12 + paper * 0.03
  }
  return total
}
