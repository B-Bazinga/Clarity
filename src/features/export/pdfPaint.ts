// Draws the steps from compose.ts into a PDF. Words stay words, shapes stay
// shapes, and photos go in at up to 300 dots an inch.
import type { Op } from '@/features/scene/compose'
import { cssFont, faceFile, type Face } from '@/features/scene/fonts'
import type { Path } from '@/features/scene/path'
import { cropRect, grainTile, letterPositions, makeCanvas, trace } from '@/features/scene/canvas'
import { UNITS_PER_MM } from '@/features/document/types'
import { num, type Pdf } from './pdf'

/** Inches in one board unit. */
export const INCH = 1 / UNITS_PER_MM / 25.4
export type Original = { image: CanvasImageSource; w: number; h: number; alpha: boolean; flat: boolean; close(): void }
export type Tools = { fonts: Map<string, Uint8Array>; original(asset: string, px: number): Promise<Original | null>; grey(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement; check(): void; dpi: number }
type State = { alpha: number; k: number }

const rgb = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }
const pen = (hex: string, op: 'rg' | 'RG') => `${rgb(hex).map(num).join(' ')} ${op}\n`

export function pathData(d: Path): string {
  let s = ''
  for (const p of d) {
    if (p[0] === 'Z') s += 'h\n'
    else if (p[0] === 'C') s += `${num(p[1])} ${num(p[2])} ${num(p[3])} ${num(p[4])} ${num(p[5])} ${num(p[6])} c\n`
    else s += `${num(p[1])} ${num(p[2])} ${p[0] === 'M' ? 'm' : 'l'}\n`
  }
  return s
}
const bounds = (d: Path) => { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const p of d) for (let i = 1; i < p.length; i += 2) { const x = p[i] as number, y = p[i + 1] as number; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); e = Math.max(e, y) } return { x: a, y: b, w: c - a, h: e - b } }

const toBytes = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Uint8Array>((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), no) : no(new Error('The picture could not be made.'))), type, q))

/** Splits a canvas into colour and, when any of it is see-through, opacity. */
function pixels(c: HTMLCanvasElement, wantRgb: boolean) {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height), n = c.width * c.height, out = wantRgb ? new Uint8Array(n * 3) : null, a = new Uint8Array(n)
  let clear = false
  for (let i = 0; i < n; i++) { if (out) { out[i * 3] = data[i * 4]; out[i * 3 + 1] = data[i * 4 + 1]; out[i * 3 + 2] = data[i * 4 + 2] } a[i] = data[i * 4 + 3]; if (a[i] < 255) clear = true }
  return { rgb: out, alpha: clear ? a : null }
}

export async function paintPdf(pdf: Pdf, ops: Op[], t: Tools, st: State = { alpha: 1, k: 1 }): Promise<string> {
  let out = ''
  const gs = (a: number) => `/${pdf.opacity(a)} gs\n`
  for (const o of ops) {
    t.check()
    switch (o.op) {
      case 'path': {
        const d = pathData(o.d), a = st.alpha * (o.alpha ?? 1)
        if (o.fill && o.fill !== 'transparent') out += `${gs(a)}${pen(o.fill, 'rg')}${d}f\n`
        if (o.stroke && o.sw && o.stroke !== 'transparent') out += `${gs(a)}${pen(o.stroke, 'RG')}${num(o.sw)} w ${o.cap === 'round' ? '1 J 1 j' : '0 J 0 j'} [${(o.dash ?? []).map(num).join(' ')}] 0 d\n${d}S\n`
        break
      }
      case 'text': out += await words(pdf, o, t, st); break
      case 'image': out += await photo(pdf, o, t, st); break
      case 'shadow': {
        const b = bounds(o.d), m = o.blur * 1.6 + Math.abs(o.dy), w = b.w + m * 2, h = b.h + m * 2
        // blurred edges need few dots: about 100 an inch, and never a huge picture
        const s = Math.min(100 * INCH * st.k, 1400 / Math.max(w, h)), key = `shadow|${o.blur}|${o.dy}|${o.alpha}|${num(s)}|${pathData(o.d)}`
        if (!pdf.hasImage(key)) {
          const c = makeCanvas(Math.ceil(w * s), Math.ceil(h * s)), g = c.getContext('2d', { willReadFrequently: true })!, far = c.width + 100
          g.shadowColor = `rgba(20,34,56,${o.alpha})`; g.shadowBlur = o.blur * s; g.shadowOffsetX = far; g.shadowOffsetY = o.dy * s
          g.setTransform(s, 0, 0, s, (m - b.x) * s - far, (m - b.y) * s)
          trace(g, o.d); g.fill()
          const { data } = g.getImageData(0, 0, c.width, c.height), a = new Uint8Array(c.width * c.height)
          for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3]
          await pdf.addImage(key, 1, 1, { rgb: new Uint8Array([20, 34, 56]) }, { w: c.width, h: c.height, data: a })
        }
        out += `q ${gs(st.alpha)}${num(w)} 0 0 ${num(-h)} ${num(b.x - m)} ${num(b.y - m + h)} cm /${pdf.image(key)} Do Q\n${gs(st.alpha)}1 1 1 rg\n${pathData(o.d)}f\n`
        break
      }
      case 'gradient': {
        const [x, y, w, h] = o.box
        out += `q ${gs(st.alpha)}${num(x)} ${num(y)} ${num(w)} ${num(h)} re W n /${pdf.shade([0, y, 0, y + h], rgb(o.from), rgb(o.to))} sh Q\n`
        break
      }
      case 'grain': {
        const [x, y, w, h] = o.box, key = `grain|${o.dark}`, size = 256 * 0.68, v = o.dark ? 255 : 40
        if (!pdf.hasImage(key)) await pdf.addImage(key, 1, 1, { rgb: new Uint8Array([v, v, v]) }, { w: 256, h: 256, data: pixels(grainTile(o.dark), false).alpha! })
        out += `q ${gs(st.alpha)}${num(x)} ${num(y)} ${num(w)} ${num(h)} re W n\n`
        for (let i = Math.floor(x / size); i * size < x + w; i++) for (let j = Math.floor(y / size); j * size < y + h; j++) out += `q ${num(size)} 0 0 ${num(-size)} ${num(i * size)} ${num((j + 1) * size)} cm /${pdf.image(key)} Do Q\n`
        out += 'Q\n'
        break
      }
      case 'group': {
        if (o.alpha <= 0) break
        const together = o.alpha < 1 && !(o.ops.length === 1 && o.ops[0].op !== 'group'), a = (o.r * Math.PI) / 180, c = Math.cos(a) * o.k, s = Math.sin(a) * o.k
        const inner = await paintPdf(pdf, o.ops, t, { alpha: together ? 1 : st.alpha * o.alpha, k: st.k * o.k })
        out += `q ${num(c)} ${num(s)} ${num(-s)} ${num(c)} ${num(o.x)} ${num(o.y)} cm\n`
        if (o.clip) out += `${pathData(o.clip)}W n\n`
        out += together ? `${gs(st.alpha * o.alpha)}/${await pdf.form(inner, [-20000, -20000, 20000, 20000])} Do\n` : inner
        out += 'Q\n'
      }
    }
  }
  return out
}

async function words(pdf: Pdf, o: Extract<Op, { op: 'text' }>, t: Tools, st: State): Promise<string> {
  const file = t.fonts.get(faceFile(o.face)), f = file && pdf.font(faceFile(o.face), () => file), chars = [...o.text]
  // emoji and scripts the font does not have are drawn by the browser, as a sharp picture
  if (!f || chars.some((c) => !f.font.gid(c.codePointAt(0)!))) return drawnWords(pdf, o, t, st)
  const at = letterPositions(o.text, o.face, o.size, o.ls), hex = (g: number) => g.toString(16).toUpperCase().padStart(4, '0')
  let run = '<'
  chars.forEach((c, i) => {
    const code = c.codePointAt(0)!, g = f.font.gid(code)
    if (!f.used.has(g)) f.used.set(g, code)
    run += hex(g)
    if (i < chars.length - 1) { const off = ((f.font.advance(g) / f.font.units) * o.size - (at[i + 1] - at[i])) * (1000 / o.size); if (Math.abs(off) > 0.5) run += `> ${num(off)} <` }
  })
  return `/${pdf.opacity(st.alpha)} gs\nBT /${f.name} ${num(o.size)} Tf ${pen(o.color, 'rg')}1 0 0 -1 ${num(o.x)} ${num(o.y)} Tm [${run}>] TJ ET\n`
}

async function drawnWords(pdf: Pdf, o: Extract<Op, { op: 'text' }>, t: Tools, st: State): Promise<string> {
  const w = o.w + o.size, h = o.size * 2, s = Math.min(Math.max(t.dpi, 300) * INCH * st.k * 1.5, 5000 / w), key = `text|${faceFile(o.face)}|${o.size}|${o.ls}|${o.color}|${num(s)}|${o.text}`
  if (!pdf.hasImage(key)) {
    const c = makeCanvas(Math.ceil(w * s), Math.ceil(h * s)), g = c.getContext('2d', { willReadFrequently: true })!
    g.setTransform(s, 0, 0, s, 0, 0); g.font = cssFont(o.face as Face, o.size); g.fillStyle = o.color
    if (Math.abs(o.ls) > 0.001) { const at = letterPositions(o.text, o.face, o.size, o.ls); [...o.text].forEach((ch, i) => g.fillText(ch, o.size / 2 + at[i], o.size * 1.4)) } else g.fillText(o.text, o.size / 2, o.size * 1.4)
    const p = pixels(c, true)
    await pdf.addImage(key, c.width, c.height, { rgb: p.rgb! }, p.alpha ? { w: c.width, h: c.height, data: p.alpha } : undefined)
  }
  return `q /${pdf.opacity(st.alpha)} gs\n${num(w)} 0 0 ${num(-h)} ${num(o.x - o.size / 2)} ${num(o.y - o.size * 1.4 + h)} cm /${pdf.image(key)} Do Q\n`
}

async function photo(pdf: Pdf, o: Extract<Op, { op: 'image' }>, t: Tools, st: State): Promise<string> {
  // the size it has on paper decides how many dots are worth keeping
  const px = o.w * st.k * INCH * t.dpi, py = o.h * st.k * INCH * t.dpi, key = `photo|${o.asset}|${[o.w / o.h, o.zoom, o.fx, o.fy, o.flipX, o.flipY, o.grey, Math.round(px)].join('|')}`
  if (!pdf.hasImage(key)) {
    const src = await t.original(o.asset, Math.max(px, py) * o.zoom * 1.05)
    t.check()
    if (!src) return `/${pdf.opacity(st.alpha)} gs\n${pen('#D5DEE4', 'rg')}${pathData(o.clip)}f\n`
    const c = cropRect(src.w, src.h, o.w, o.h, o.zoom, o.flipX ? 1 - o.fx : o.fx, o.flipY ? 1 - o.fy : o.fy)
    // no canvas larger than an iPhone can hold
    const k = Math.min(1, px / c.sw, Math.sqrt(16e6 / (c.sw * c.sh)))
    let canvas = makeCanvas(Math.max(1, c.sw * k), Math.max(1, c.sh * k))
    const g = canvas.getContext('2d', { willReadFrequently: src.alpha || src.flat })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(src.image, c.sx, c.sy, c.sw, c.sh, 0, 0, canvas.width, canvas.height)
    src.close()
    if (o.grey) canvas = t.grey(canvas, canvas.width, canvas.height)
    const p = src.alpha || src.flat ? pixels(canvas, true) : null, mask = p?.alpha ? { w: canvas.width, h: canvas.height, data: p.alpha } : undefined
    if (mask && !src.flat) {
      // see-through photos: the colours go in without the black that a JPEG would mix into soft edges
      const d = g.createImageData(canvas.width, canvas.height)
      for (let i = 0; i < mask.data.length; i++) { d.data[i * 4] = p!.rgb![i * 3]; d.data[i * 4 + 1] = p!.rgb![i * 3 + 1]; d.data[i * 4 + 2] = p!.rgb![i * 3 + 2]; d.data[i * 4 + 3] = 255 }
      canvas.getContext('2d')!.putImageData(d, 0, 0)
    }
    // flat drawings stay exact and compress well as they are; photos are better as JPEG
    await pdf.addImage(key, canvas.width, canvas.height, src.flat ? { rgb: p!.rgb! } : { jpeg: await toBytes(canvas, 'image/jpeg', 0.93) }, mask)
    canvas.width = canvas.height = 0
  }
  const sx = o.flipX ? -1 : 1, sy = o.flipY ? -1 : 1
  return `q /${pdf.opacity(st.alpha)} gs\n${pathData(o.clip)}W n\n${num(o.w * sx)} 0 0 ${num(-o.h * sy)} ${num(o.x + (o.flipX ? o.w : 0))} ${num(o.y + (o.flipY ? 0 : o.h))} cm /${pdf.image(key)} Do Q\n`
}
