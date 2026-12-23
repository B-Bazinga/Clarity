import type { Box, Element, Id, Placement, PrintFrame, Project, Surface } from './types'
import { BOARD, UNITS_PER_MM } from './types'

export type Point = { x: number; y: number }
type Turned = Box & { r: number }

export const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

export function rotate(p: Point, around: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180
  const c = Math.cos(a), s = Math.sin(a), dx = p.x - around.x, dy = p.y - around.y
  return { x: around.x + dx * c - dy * s, y: around.y + dx * s + dy * c }
}

export function corners(b: Turned): Point[] {
  const c = center(b)
  return [
    { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h },
  ].map((p) => (b.r ? rotate(p, c, b.r) : p))
}

/** The upright box around a turned one. */
export function outline(b: Turned): Box {
  if (!b.r) return { x: b.x, y: b.y, w: b.w, h: b.h }
  const ps = corners(b), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity
  for (const b of boxes) {
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y)
    x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h)
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Is the point inside the turned box, allowing `slack` around it? */
export function inside(p: Point, b: Turned, slack = 0): boolean {
  const q = b.r ? rotate(p, center(b), -b.r) : p
  return q.x >= b.x - slack && q.x <= b.x + b.w + slack && q.y >= b.y - slack && q.y <= b.y + b.h + slack
}

export function getSurface(project: Project, id: Id): Surface | PrintFrame | undefined {
  return id === BOARD ? project.board : project.frames.find((f) => f.id === id)
}
export const isFrame = (s: Surface | PrintFrame | null | undefined): s is PrintFrame => !!s && 'preset' in s

export const pageBox = (f: PrintFrame): Box => ({ x: 0, y: 0, w: f.width * UNITS_PER_MM, h: f.height * UNITS_PER_MM })

export const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 })

/** Everything on a surface that has a place of its own (connectors follow others). */
export function placed(project: Project, items: Placement[]): Placement[] {
  return items.filter((p) => project.elements[p.el] && project.elements[p.el].type !== 'connector')
}

export function contentBox(project: Project, items: Placement[]): Box | null {
  return union(placed(project, items).map(outline))
}

// ---- connectors

export type Curve = { a: Point; c1: Point; c2: Point; b: Point }

/** Where a line from the middle of the box toward `to` leaves it. */
function edgePoint(b: Turned, to: Point): { p: Point; n: Point } {
  const c = center(b), q = b.r ? rotate(to, c, -b.r) : to
  const dx = q.x - c.x, dy = q.y - c.y
  const horizontal = Math.abs(dx) * b.h > Math.abs(dy) * b.w
  const gap = 8
  const p = horizontal ? { x: c.x + Math.sign(dx || 1) * (b.w / 2 + gap), y: c.y } : { x: c.x, y: c.y + Math.sign(dy || 1) * (b.h / 2 + gap) }
  const n = horizontal ? { x: Math.sign(dx || 1), y: 0 } : { x: 0, y: Math.sign(dy || 1) }
  return b.r ? { p: rotate(p, c, b.r), n: rotate(n, { x: 0, y: 0 }, b.r) } : { p, n }
}

export function connectorCurve(from: Turned, to: Turned, straight?: boolean): Curve {
  const s = edgePoint(from, center(to)), e = edgePoint(to, center(from))
  const d = straight ? 0 : Math.min(260, Math.hypot(e.p.x - s.p.x, e.p.y - s.p.y) * 0.42)
  if (straight) {
    const mix = (t: number) => ({ x: s.p.x + (e.p.x - s.p.x) * t, y: s.p.y + (e.p.y - s.p.y) * t })
    return { a: s.p, c1: mix(1 / 3), c2: mix(2 / 3), b: e.p }
  }
  return { a: s.p, c1: { x: s.p.x + s.n.x * d, y: s.p.y + s.n.y * d }, c2: { x: e.p.x + e.n.x * d, y: e.p.y + e.n.y * d }, b: e.p }
}

export function curveAt(c: Curve, t: number): Point {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t
  return { x: a * c.a.x + b * c.c1.x + d * c.c2.x + e * c.b.x, y: a * c.a.y + b * c.c1.y + d * c.c2.y + e * c.b.y }
}

export function curveDistance(c: Curve, p: Point): number {
  let best = Infinity
  for (let i = 0; i <= 40; i++) {
    const q = curveAt(c, i / 40)
    best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y))
  }
  return best
}

export function connectorEnds(items: Placement[], e: Element): [Placement, Placement] | null {
  if (e.type !== 'connector') return null
  const from = items.find((p) => p.el === e.from), to = items.find((p) => p.el === e.to)
  return from && to ? [from, to] : null
}
