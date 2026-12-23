// Turns elements into a short list of drawing steps. The board on screen, the
// thumbnails, the pictures and the PDF are all drawn from these same steps.
import type { Element, ImageElement, Placement, Project, Surface, TextElement, NoteElement } from '@/features/document/types'
import { hasText } from '@/features/document/types'
import { connectorCurve, connectorEnds, isFrame, pageBox } from '@/features/document/geometry'
import { readable } from '@/features/document/styles'
import { face, type Face } from './fonts'
import { arch, ellipse, parse, rect, transform, type Path } from './path'
import { STICKERS, shapePath, stickerPath, ticketPath, tornPath } from './library'
import { layoutText, type Layout, type Measurer } from './text'

export type Op =
  | { op: 'path'; d: Path; fill?: string; stroke?: string; sw?: number; dash?: number[]; cap?: 'round' | 'butt'; alpha?: number }
  | { op: 'text'; text: string; x: number; y: number; w: number; face: Face; size: number; ls: number; color: string }
  | { op: 'image'; asset: string; x: number; y: number; w: number; h: number; clip: Path; zoom: number; fx: number; fy: number; flipX: boolean; flipY: boolean; grey: boolean }
  | { op: 'shadow'; d: Path; blur: number; dy: number; alpha: number }
  | { op: 'gradient'; box: [number, number, number, number]; from: string; to: string }
  | { op: 'grain'; box: [number, number, number, number]; dark: boolean }
  | { op: 'group'; ops: Op[]; x: number; y: number; r: number; k: number; alpha: number; clip?: Path; w: number; h: number }

const LINK_ICON = parse('M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71')
const NIGHT = '#142238', NAVY = '#1D3557'

const seedOf = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h }

function textOps(l: Layout, x: number, y: number, color: string): Op[] {
  const ops: Op[] = []
  for (const p of l.pieces) {
    ops.push({ op: 'text', text: p.text, x: x + p.x, y: y + p.y, w: p.w, face: p.face, size: p.size, ls: p.ls, color })
    if (p.underline) ops.push({ op: 'path', d: rect(x + p.x, y + p.y + p.size * 0.12, p.w, Math.max(0.6, p.size * 0.055)), fill: color })
  }
  return ops
}

export const notePad = (w: number) => w * 0.09
export const textPad = (e: TextElement | NoteElement, s: number, w: number) => (e.type === 'note' ? notePad(w) : e.bg ? e.size * s * 0.35 : 0)

/** The height a text box needs for its words. */
export function textHeight(e: TextElement | NoteElement, w: number, s: number, m: Measurer): number {
  const pad = textPad(e, s, w)
  return layoutText(e, w - pad * 2, s, m).height + pad * 2
}

function words(e: TextElement | NoteElement, w: number, h: number, s: number, m: Measurer): Op[] {
  const pad = textPad(e, s, w), l = layoutText(e, w - pad * 2, s, m)
  const free = h - pad * 2 - l.height
  const y = pad + (e.valign === 'middle' ? free / 2 : e.valign === 'bottom' ? free : 0)
  return textOps(l, pad, y, e.color)
}

function image(e: ImageElement, w: number, h: number, m: Measurer): Op[] {
  const ops: Op[] = []
  const pic = (x: number, y: number, iw: number, ih: number, clip: Path): Op => ({ op: 'image', asset: e.asset, x, y, w: iw, h: ih, clip, zoom: e.zoom, fx: e.fx, fy: e.fy, flipX: !!e.flipX, flipY: !!e.flipY, grey: !!e.grey })
  const shade = (d: Path) => { if (e.shadow) ops.push({ op: 'shadow', d, blur: 14, dy: 4, alpha: 0.24 }) }
  const edge = (d: Path) => { if (e.borderW) ops.push({ op: 'path', d, stroke: e.borderColor ?? '#FFFFFF', sw: e.borderW }) }
  if (e.frame === 'polaroid') {
    const p = w * 0.045, foot = w * 0.17, ih = Math.max(4, h - p - foot), sheet = rect(0, 0, w, h, e.radius ?? 0)
    shade(sheet)
    ops.push({ op: 'path', d: sheet, fill: '#FFFFFF' })
    ops.push(pic(p, p, w - p * 2, ih, rect(p, p, w - p * 2, ih)))
    if (e.caption) {
      const look = { runs: [{ t: e.caption }], font: 'reenie' as const, size: w * 0.095, weight: 400 as const, color: NAVY, align: 'center' as const, ls: 0, lh: 1 }
      let l = layoutText(look, 1e6, 1, m)
      const fit = Math.min(1, (w - p * 1.4) / Math.max(1, l.width))
      l = layoutText({ ...look, size: look.size * fit, align: 'left' }, 1e6, 1, m)
      ops.push(...textOps(l, (w - l.width) / 2, p + ih + (foot - l.height) / 2, NAVY))
    }
  } else if (e.frame === 'border') {
    const p = Math.min(w, h) * 0.05, sheet = rect(0, 0, w, h, e.radius ?? 0)
    shade(sheet)
    ops.push({ op: 'path', d: sheet, fill: '#FFFFFF' })
    ops.push(pic(p, p, w - p * 2, h - p * 2, rect(p, p, w - p * 2, h - p * 2, Math.max(0, (e.radius ?? 0) - p))))
    if (!e.borderW) ops.push({ op: 'path', d: sheet, stroke: '#8391A3', sw: 1 })
    edge(sheet)
  } else {
    const d = e.frame === 'circle' ? ellipse(0, 0, w, h) : e.frame === 'arch' ? arch(0, 0, w, h) : rect(0, 0, w, h, e.radius ?? 0)
    shade(d)
    ops.push(pic(0, 0, w, h, d))
    edge(d)
  }
  if (e.tape) {
    const tw = Math.min(w * 0.32, 220), th = tw * 0.28
    ops.push({ op: 'group', x: w / 2, y: 0, r: -4, k: 1, alpha: 0.82, w: tw, h: th, ops: [{ op: 'path', d: rect(-tw / 2, -th * 0.55, tw, th), fill: '#F0B429' }] })
  }
  return ops
}

function tape(pattern: string, color: string, w: number, h: number): Op[] {
  const ops: Op[] = [{ op: 'path', d: rect(0, 0, w, h), fill: color }]
  const light = '#FFFFFF', a = 0.42
  if (pattern === 'stripes') for (let x = h * 0.7; x < w; x += h) ops.push({ op: 'path', d: rect(x, 0, Math.min(h * 0.3, w - x), h), fill: light, alpha: a })
  if (pattern === 'diagonal') {
    const inner: Op[] = []
    for (let x = -h; x < w; x += h * 0.8) inner.push({ op: 'path', d: [['M', x, h], ['L', x + h, 0], ['L', x + h * 1.4, 0], ['L', x + h * 0.4, h], ['Z']], fill: light, alpha: a })
    ops.push({ op: 'group', x: 0, y: 0, r: 0, k: 1, alpha: 1, clip: rect(0, 0, w, h), ops: inner, w, h })
  }
  if (pattern === 'dots') for (let x = h * 0.5; x < w - h * 0.2; x += h * 0.9) ops.push({ op: 'path', d: ellipse(x - h * 0.14, h * 0.36, h * 0.28, h * 0.28), fill: light, alpha: 0.9 })
  return ops
}

function arrowHead(x: number, y: number, dx: number, dy: number, size: number): Path {
  const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l
  const p = (a: number): [number, number] => [x - (ux * Math.cos(a) - uy * Math.sin(a)) * size, y - (uy * Math.cos(a) + ux * Math.sin(a)) * size]
  const [ax, ay] = p(0.55), [bx, by] = p(-0.55)
  return [['M', ax, ay], ['L', x, y], ['L', bx, by]]
}

/** Drawing steps for one element in its own box, from 0,0 to w,h. */
export function composeElement(e: Element, w: number, h: number, s: number, m: Measurer): Op[] {
  switch (e.type) {
    case 'image': return image(e, w, h, m)
    case 'text': {
      const ops: Op[] = e.bg ? [{ op: 'path', d: rect(0, 0, w, h, e.size * s * 0.12), fill: e.bg }] : []
      return [...ops, ...words(e, w, h, s, m)]
    }
    case 'note': {
      const c = e.curl ? Math.min(w, h) * 0.13 : 0
      const sheet: Path = c ? [['M', 0, 0], ['L', w, 0], ['L', w, h - c], ['L', w - c, h], ['L', 0, h], ['Z']] : rect(0, 0, w, h)
      const ops: Op[] = []
      if (e.shadow) ops.push({ op: 'shadow', d: sheet, blur: 12, dy: 4, alpha: 0.2 })
      ops.push({ op: 'path', d: sheet, fill: e.paper })
      if (e.lined) {
        const step = e.size * s * e.lh, pad = notePad(w)
        for (let y = pad + step; y < h - pad * 0.4; y += step) ops.push({ op: 'path', d: rect(pad * 0.6, y, w - pad * 1.2, 1), fill: readable(e.paper), alpha: 0.16 })
      }
      if (c) ops.push({ op: 'path', d: [['M', w, h - c], ['L', w - c, h], ['L', w - c * 0.92, h - c * 0.92], ['Z']], fill: e.paper }, { op: 'path', d: [['M', w, h - c], ['L', w - c, h], ['L', w - c * 0.92, h - c * 0.92], ['Z']], fill: '#14223B', alpha: 0.16 })
      return [...ops, ...words(e, w, h, s, m)]
    }
    case 'shape': {
      const d = shapePath(e.shape, w, h, e.radius)
      return [{ op: 'path', d, fill: e.fill, stroke: e.strokeW ? e.stroke : undefined, sw: e.strokeW, dash: e.dash ? [e.strokeW * 2.5, e.strokeW * 2] : undefined }]
    }
    case 'line': {
      const y = h / 2, sw = e.strokeW, ops: Op[] = [], head = sw * 3.4 + 7
      const a = e.start ? sw * 0.5 : 0, b = w - (e.end ? sw * 0.5 : 0)
      const line = (yy: number, dash?: number[]): Op => ({ op: 'path', d: [['M', a, yy], ['L', b, yy]], stroke: e.stroke, sw, dash, cap: 'round' })
      if (e.style === 'wavy') {
        const step = Math.max(12, sw * 7), n = Math.max(1, Math.round((b - a) / step)), q = (b - a) / n, up = Math.min(h / 2, step * 0.36)
        const d: Path = [['M', a, y]]
        for (let i = 0; i < n; i++) { const x = a + i * q, v = i % 2 ? up : -up; d.push(['C', x + q * 0.36, y + v * 1.35, x + q * 0.64, y + v * 1.35, x + q, y]) }
        ops.push({ op: 'path', d, stroke: e.stroke, sw, cap: 'round' })
      } else if (e.style === 'double') ops.push(line(y - sw * 1.3), line(y + sw * 1.3))
      else ops.push(line(y, e.style === 'dashed' ? [sw * 3.4, sw * 3] : e.style === 'dots' ? [0.01, sw * 2.6] : undefined))
      if (e.end) ops.push({ op: 'path', d: arrowHead(b, y, 1, 0, head), stroke: e.stroke, sw, cap: 'round' })
      if (e.start) ops.push({ op: 'path', d: arrowHead(a, y, -1, 0, head), stroke: e.stroke, sw, cap: 'round' })
      return ops
    }
    case 'sticker': {
      const st = STICKERS[e.ref]
      if (!st) return [{ op: 'path', d: ellipse(0, 0, w, h), fill: e.color ?? '#F0B429' }]
      const color = e.color ?? st.color ?? '#14223B', k = Math.min(w, h) / 100
      return st.pieces.map((p): Op => ({ op: 'path', d: transform(stickerPath(p.d), w / 100, h / 100), fill: p.fill === 'ink' ? color : p.fill, stroke: p.stroke === 'ink' ? color : p.stroke, sw: p.sw ? p.sw * k : undefined, cap: 'round' }))
    }
    case 'tape': return [{ op: 'group', x: 0, y: 0, r: 0, k: 1, alpha: e.pattern === 'plain' ? 0.82 : 0.94, w, h, ops: tape(e.pattern, e.color, w, h) }]
    case 'paper': {
      const d = e.paper === 'torn' ? tornPath(w, h, seedOf(e.id)) : e.paper === 'ticket' ? ticketPath(w, h) : rect(0, 0, w, h)
      const ops: Op[] = []
      if (e.shadow) ops.push({ op: 'shadow', d, blur: 14, dy: 4, alpha: 0.2 })
      ops.push({ op: 'path', d, fill: e.color })
      const ink = readable(e.color)
      if (e.paper === 'lined') { for (let y = 44; y < h - 8; y += 30) ops.push({ op: 'path', d: rect(0, y, w, 1), fill: '#2B5BE3', alpha: 0.22 }); ops.push({ op: 'path', d: rect(Math.min(46, w * 0.14), 0, 1.2, h), fill: '#E2604A', alpha: 0.5 }) }
      if (e.paper === 'grid') { for (let y = 20; y < h; y += 20) ops.push({ op: 'path', d: rect(0, y, w, 0.8), fill: ink, alpha: 0.12 }); for (let x = 20; x < w; x += 20) ops.push({ op: 'path', d: rect(x, 0, 0.8, h), fill: ink, alpha: 0.12 }) }
      if (e.paper === 'ticket') ops.push({ op: 'path', d: [['M', w * 0.72, h * 0.12], ['L', w * 0.72, h * 0.88]], stroke: ink, sw: 1.6, dash: [5, 5], alpha: 0.4 })
      return ops
    }
    case 'palette': {
      const n = e.colors.length, down = h > w, r = Math.min(w, h) * 0.12
      return [{ op: 'group', x: 0, y: 0, r: 0, k: 1, alpha: 1, w, h, clip: rect(0, 0, w, h, r), ops: e.colors.map((c, i): Op => ({ op: 'path', d: down ? rect(0, (h * i) / n, w, h / n + (i < n - 1 ? 0.6 : 0)) : rect((w * i) / n, 0, w / n + (i < n - 1 ? 0.6 : 0), h), fill: c })) }]
    }
    case 'link': {
      const box = rect(0, 0, w, h, 8 * s), size = 15 * s, icon = 20 * s, pad = 16 * s
      let host = e.url
      try { host = new URL(e.url).hostname.replace(/^www\./, '') } catch { /* shown as typed */ }
      const tw = w - pad * 2 - icon - 12 * s
      const look = { font: 'worksans' as const, size, align: 'left' as const, ls: 0, lh: 1.35, italic: false }
      const oneLine = (t: string, weight: 400 | 600): Layout => {
        const f = face({ font: 'worksans', weight, italic: false })
        if (m.width(t, f, size) > tw) { while (t.length > 1 && m.width(`${t}…`, f, size) > tw) t = t.slice(0, -1); t = `${t.trimEnd()}…` }
        return layoutText({ ...look, runs: [{ t }], weight, color: NIGHT }, 1e6, 1, m)
      }
      const a = oneLine(e.title || host, 600), b = oneLine(host, 400), total = e.title ? a.height + b.height : a.height
      const top = (h - total) / 2, tx = pad + icon + 12 * s
      return [
        { op: 'path', d: box, fill: '#FFFFFF' }, { op: 'path', d: box, stroke: '#D5D9DE', sw: 1 },
        { op: 'path', d: transform(LINK_ICON, icon / 24, icon / 24, pad, (h - icon) / 2), stroke: NIGHT, sw: 1.7 * s, cap: 'round' },
        ...textOps(a, tx, top, NIGHT), ...(e.title ? textOps(b, tx, top + a.height, '#5B616C') : []),
      ]
    }
    default: return []
  }
}

const cache = new WeakMap<Element, { key: string; ops: Op[] }>()
/** Drops remembered drawings. Needed once fonts have arrived. */
export let fontsVersion = 0
export const fontsChanged = () => { fontsVersion++ }

function elementOps(e: Element, p: Placement, m: Measurer): Op[] {
  const key = `${p.w}|${p.h}|${p.s}|${fontsVersion}`
  const hit = cache.get(e)
  if (hit?.key === key) return hit.ops
  const ops = composeElement(e, p.w, p.h, p.s, m)
  cache.set(e, { key, ops })
  return ops
}

/** What a placement shows, inside its own box from 0,0 to w,h. */
export function composeContents(project: Project, p: Placement, m: Measurer, depth = 0): Op[] {
  const e = project.elements[p.el]
  if (!e || e.type === 'connector') return []
  if (e.type !== 'page') return elementOps(e, p, m)
  const f = project.frames.find((q) => q.id === e.frame)
  if (!f || depth > 0) return []
  const page = pageBox(f)
  return [
    { op: 'shadow', d: rect(0, 0, p.w, p.h), blur: 20, dy: 6, alpha: 0.2 },
    { op: 'group', x: 0, y: 0, r: 0, k: p.w / page.w, alpha: 1, clip: rect(0, 0, page.w, page.h), w: page.w, h: page.h, ops: composeSurface(project, f, m, depth + 1) },
  ]
}

/** One placed element, turned and moved to where it belongs. */
export function composePlacement(project: Project, surface: Surface, p: Placement, m: Measurer, depth = 0): Op | null {
  const e = project.elements[p.el]
  if (!e) return null
  const alpha = e.opacity ?? 1
  if (e.type === 'connector') {
    const ends = connectorEnds(surface.items, e)
    return ends ? { op: 'group', x: 0, y: 0, r: 0, k: 1, alpha, w: 0, h: 0, ops: connectorOps(e, ends[0], ends[1]) } : null
  }
  const ops = composeContents(project, p, m, depth)
  // turned around the middle: the group starts there and its contents start at the corner
  return { op: 'group', x: p.x + p.w / 2, y: p.y + p.h / 2, r: p.r, k: 1, alpha, w: p.w, h: p.h, ops: [{ op: 'group', x: -p.w / 2, y: -p.h / 2, r: 0, k: 1, alpha: 1, w: p.w, h: p.h, ops }] }
}

export function connectorOps(e: Extract<Element, { type: 'connector' }>, a: Placement, b: Placement): Op[] {
  const c = connectorCurve(a, b, e.straight), sw = e.strokeW, head = sw * 3 + 7
  const ops: Op[] = [{ op: 'path', d: [['M', c.a.x, c.a.y], ['C', c.c1.x, c.c1.y, c.c2.x, c.c2.y, c.b.x, c.b.y]], stroke: e.stroke, sw, cap: 'round', dash: e.dash ? [sw * 2.4, sw * 2.8] : undefined }]
  if (e.end) ops.push({ op: 'path', d: arrowHead(c.b.x, c.b.y, c.b.x - c.c2.x, c.b.y - c.c2.y, head), stroke: e.stroke, sw, cap: 'round' })
  if (e.start) ops.push({ op: 'path', d: arrowHead(c.a.x, c.a.y, c.a.x - c.c1.x, c.a.y - c.c1.y, head), stroke: e.stroke, sw, cap: 'round' })
  return ops
}

export function composeBackground(s: Surface, box: { x: number; y: number; w: number; h: number }): Op[] {
  const { color, color2, pattern } = s.bg, d = rect(box.x, box.y, box.w, box.h)
  const b: [number, number, number, number] = [box.x, box.y, box.w, box.h]
  const ops: Op[] = [color2 ? { op: 'gradient', box: b, from: color, to: color2 } : { op: 'path', d, fill: color }]
  const ink = readable(color), gap = 32
  if (pattern === 'dots' || pattern === 'grid') {
    const x0 = Math.ceil(box.x / gap) * gap, y0 = Math.ceil(box.y / gap) * gap
    if (pattern === 'grid') {
      for (let x = x0; x <= box.x + box.w; x += gap) ops.push({ op: 'path', d: rect(x, box.y, 1, box.h), fill: ink, alpha: 0.1 })
      for (let y = y0; y <= box.y + box.h; y += gap) ops.push({ op: 'path', d: rect(box.x, y, box.w, 1), fill: ink, alpha: 0.1 })
    } else {
      const dots: Path = []
      for (let x = x0; x <= box.x + box.w; x += gap) for (let y = y0; y <= box.y + box.h; y += gap) dots.push(...rect(x - 1.3, y - 1.3, 2.6, 2.6, 1.3))
      if (dots.length) ops.push({ op: 'path', d: dots, fill: ink, alpha: 0.22 })
    }
  }
  if (pattern === 'grain') ops.push({ op: 'grain', box: b, dark: ink === '#FFFFFF' })
  return ops
}

/** A whole surface: its background over `box` (a page's own size by default) and everything on it. */
export function composeSurface(project: Project, s: Surface, m: Measurer, depth = 0, box?: { x: number; y: number; w: number; h: number }): Op[] {
  const area = box ?? (isFrame(s) ? pageBox(s) : null)
  const ops: Op[] = area ? composeBackground(s, area) : []
  for (const p of s.items) { const o = composePlacement(project, s, p, m, depth); if (o) ops.push(o) }
  return ops
}

export function facesNeeded(project: Project): Face[] {
  const out: Face[] = []
  for (const e of Object.values(project.elements)) {
    if (hasText(e)) for (const r of e.runs) out.push(face(e, r))
    else if (e.type === 'image' && e.frame === 'polaroid') out.push({ font: 'reenie', weight: 400, italic: false })
    else if (e.type === 'link') out.push({ font: 'worksans', weight: 400, italic: false }, { font: 'worksans', weight: 600, italic: false })
  }
  return out
}
