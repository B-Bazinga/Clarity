// Draws the steps from compose.ts on a canvas.
import { cssFont, faceFile, type Face } from './fonts'
import type { Op } from './compose'
import type { Measurer } from './text'
import type { Path } from './path'

type Ctx = CanvasRenderingContext2D
export type Picture = { image: CanvasImageSource; w: number; h: number }
/** Gives the picture for a photo at about this many pixels across, or null while it loads. */
export type PictureSource = (asset: string, px: number, grey: boolean) => Picture | null

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  return c
}

let probe: Ctx | null = null
const widths = new Map<string, number>()
const metrics = new Map<string, { up: number; down: number }>()
export const forgetMeasurements = () => { widths.clear(); metrics.clear() }

/** Measures at a fixed size, so lines break the same way at every zoom and in print. */
export const measurer: Measurer = {
  width(text, face, size) {
    const key = `${faceFile(face)}|${text}`
    let w = widths.get(key)
    if (w === undefined) {
      probe ??= makeCanvas(1, 1).getContext('2d')!
      probe.font = cssFont(face, 100)
      w = probe.measureText(text).width / 100
      if (widths.size > 20000) widths.clear()
      widths.set(key, w)
    }
    return w * size
  },
  metrics(face) {
    const key = faceFile(face)
    let m = metrics.get(key)
    if (!m) {
      probe ??= makeCanvas(1, 1).getContext('2d')!
      probe.font = cssFont(face, 100)
      const t = probe.measureText('Hg')
      m = { up: (t.fontBoundingBoxAscent ?? 90) / 100, down: (t.fontBoundingBoxDescent ?? 25) / 100 }
      metrics.set(key, m)
    }
    return m
  },
}

/** Where each letter starts, with kerning. Used when letters are spaced by hand. */
export function letterPositions(text: string, face: Face, size: number, ls: number): number[] {
  const out: number[] = []
  let i = 0
  for (const ch of text) { out.push(i ? measurer.width(text.slice(0, i) + ch, face, size) - measurer.width(ch, face, size) + ls * out.length : 0); i += ch.length }
  return out
}

export function trace(ctx: Ctx, d: Path) {
  ctx.beginPath()
  for (const s of d) {
    if (s[0] === 'M') ctx.moveTo(s[1], s[2])
    else if (s[0] === 'L') ctx.lineTo(s[1], s[2])
    else if (s[0] === 'C') ctx.bezierCurveTo(s[1], s[2], s[3], s[4], s[5], s[6])
    else ctx.closePath()
  }
}

/** The part of the picture that fills the box, given zoom and the point kept in the middle. */
export function cropRect(pw: number, ph: number, w: number, h: number, zoom: number, fx: number, fy: number) {
  const k = Math.max(w / pw, h / ph) * zoom
  const sw = w / k, sh = h / k
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max))
  return { sx: clamp(fx * pw - sw / 2, pw - sw), sy: clamp(fy * ph - sh / 2, ph - sh), sw: Math.min(sw, pw), sh: Math.min(sh, ph) }
}

const grains = new Map<string, HTMLCanvasElement>()
export function grainTile(dark: boolean): HTMLCanvasElement {
  const key = dark ? 'd' : 'l'
  let c = grains.get(key)
  if (!c) {
    c = makeCanvas(256, 256)
    const g = c.getContext('2d')!, d = g.createImageData(256, 256)
    let s = 9973
    for (let i = 0; i < d.data.length; i += 4) {
      s = (s * 16807) % 2147483647
      const v = s / 2147483647
      d.data[i] = d.data[i + 1] = d.data[i + 2] = dark ? 255 : 40
      d.data[i + 3] = v * v * 34
    }
    g.putImageData(d, 0, 0)
    grains.set(key, c)
  }
  return c
}

const scaleOf = (ctx: Ctx) => { const t = ctx.getTransform(); return Math.hypot(t.a, t.b) }

export function paint(ctx: Ctx, ops: Op[], pictures: PictureSource) {
  for (const o of ops) {
    switch (o.op) {
      case 'path': {
        const before = ctx.globalAlpha
        if (o.alpha !== undefined) ctx.globalAlpha = before * o.alpha
        trace(ctx, o.d)
        if (o.fill && o.fill !== 'transparent') { ctx.fillStyle = o.fill; ctx.fill() }
        if (o.stroke && o.sw && o.stroke !== 'transparent') {
          ctx.strokeStyle = o.stroke; ctx.lineWidth = o.sw; ctx.lineCap = o.cap ?? 'butt'; ctx.lineJoin = o.cap === 'round' ? 'round' : 'miter'
          ctx.setLineDash(o.dash ?? [])
          ctx.stroke()
        }
        ctx.globalAlpha = before
        break
      }
      case 'text': {
        ctx.font = cssFont(o.face, o.size); ctx.fillStyle = o.color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
        if (Math.abs(o.ls) > 0.001) {
          const at = letterPositions(o.text, o.face, o.size, o.ls)
          let i = 0
          for (const ch of o.text) ctx.fillText(ch, o.x + at[i++], o.y)
        } else ctx.fillText(o.text, o.x, o.y)
        break
      }
      case 'image': {
        const k = scaleOf(ctx), pic = pictures(o.asset, Math.max(o.w, o.h) * k * o.zoom, o.grey)
        ctx.save()
        trace(ctx, o.clip)
        if (!pic) { ctx.fillStyle = '#D5DEE4'; ctx.fill(); ctx.restore(); break }
        ctx.clip()
        const c = cropRect(pic.w, pic.h, o.w, o.h, o.zoom, o.flipX ? 1 - o.fx : o.fx, o.flipY ? 1 - o.fy : o.fy)
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
        ctx.translate(o.x + o.w / 2, o.y + o.h / 2)
        ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1)
        ctx.drawImage(pic.image, c.sx, c.sy, c.sw, c.sh, -o.w / 2, -o.h / 2, o.w, o.h)
        ctx.restore()
        break
      }
      case 'shadow': {
        const k = scaleOf(ctx)
        if (o.blur * k < 1.2) break
        ctx.save()
        ctx.shadowColor = `rgba(20,34,56,${o.alpha})`; ctx.shadowBlur = o.blur * k; ctx.shadowOffsetY = o.dy * k
        trace(ctx, o.d); ctx.fillStyle = '#fff'; ctx.fill()
        ctx.restore()
        break
      }
      case 'gradient': {
        const [x, y, w, h] = o.box, g = ctx.createLinearGradient(0, y, 0, y + h)
        g.addColorStop(0, o.from); g.addColorStop(1, o.to)
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
        break
      }
      case 'grain': {
        const [x, y, w, h] = o.box, p = ctx.createPattern(grainTile(o.dark), 'repeat')!
        // about 150 grains an inch on paper
        p.setTransform(new DOMMatrix([0.68, 0, 0, 0.68, 0, 0]))
        ctx.fillStyle = p; ctx.fillRect(x, y, w, h)
        break
      }
      case 'group': {
        if (o.alpha <= 0) break
        // Several things that fade together are drawn first and faded once.
        if (o.alpha < 1 && !single(o.ops)) { fade(ctx, o, pictures); break }
        ctx.save()
        ctx.translate(o.x, o.y)
        if (o.r) ctx.rotate((o.r * Math.PI) / 180)
        if (o.k !== 1) ctx.scale(o.k, o.k)
        if (o.clip) { trace(ctx, o.clip); ctx.clip() }
        ctx.globalAlpha *= o.alpha
        paint(ctx, o.ops, pictures)
        ctx.restore()
      }
    }
  }
}

const single = (ops: Op[]): boolean => ops.length === 0 || (ops.length === 1 && (ops[0].op !== 'group' || single(ops[0].ops)))

function fade(ctx: Ctx, o: Extract<Op, { op: 'group' }>, pictures: PictureSource) {
  const c = makeCanvas(ctx.canvas.width, ctx.canvas.height), g = c.getContext('2d')!
  g.setTransform(ctx.getTransform())
  paint(g, [{ ...o, alpha: 1 }], pictures)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= o.alpha
  ctx.drawImage(c, 0, 0)
  ctx.restore()
}
