import type { Box } from '@/features/document/types'

export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number }
export type Targets = { x: { at: number; box: Box }[]; y: { at: number; box: Box }[] }

/** The lines other things offer: their edges and their middle. */
export function targets(boxes: Box[], page?: Box, margin = 0): Targets {
  const t: Targets = { x: [], y: [] }
  const add = (b: Box, m = 0) => {
    for (const at of [b.x + m, b.x + b.w / 2, b.x + b.w - m]) t.x.push({ at, box: b })
    for (const at of [b.y + m, b.y + b.h / 2, b.y + b.h - m]) t.y.push({ at, box: b })
  }
  boxes.forEach((b) => add(b))
  if (page) { add(page); if (margin) add(page, margin) }
  return t
}

/** How far to nudge a moving box so that it lines up, and which guides to show. */
export function snapBox(b: Box, t: Targets, reach: number, grid?: number): { dx: number; dy: number; guides: Guide[] } {
  const near = (own: number[], list: Targets['x']) => {
    let best: number | null = null
    for (const o of own) for (const c of list) { const d = c.at - o; if (Math.abs(d) <= reach && (best === null || Math.abs(d) < Math.abs(best))) best = d }
    return best
  }
  const xs = [b.x, b.x + b.w / 2, b.x + b.w], ys = [b.y, b.y + b.h / 2, b.y + b.h]
  const hx = near(xs, t.x), hy = near(ys, t.y)
  const toGrid = (v: number) => { if (!grid) return 0; const d = Math.round(v / grid) * grid - v; return Math.abs(d) <= reach ? d : 0 }
  const dx = hx ?? toGrid(b.x), dy = hy ?? toGrid(b.y), guides: Guide[] = []
  const m = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }
  if (hx !== null) for (const at of new Set(t.x.filter((c) => xs.some((x) => Math.abs(x + dx - c.at) < 0.01)).map((c) => c.at))) {
    const on = t.x.filter((c) => c.at === at).map((c) => c.box)
    guides.push({ axis: 'x', at, from: Math.min(m.y, ...on.map((o) => o.y)), to: Math.max(m.y + m.h, ...on.map((o) => o.y + o.h)) })
  }
  if (hy !== null) for (const at of new Set(t.y.filter((c) => ys.some((y) => Math.abs(y + dy - c.at) < 0.01)).map((c) => c.at))) {
    const on = t.y.filter((c) => c.at === at).map((c) => c.box)
    guides.push({ axis: 'y', at, from: Math.min(m.x, ...on.map((o) => o.x)), to: Math.max(m.x + m.w, ...on.map((o) => o.x + o.w)) })
  }
  return { dx, dy, guides }
}

/** The nearest line to a single edge, while resizing. */
export function snapEdge(v: number, list: Targets['x'], reach: number): number | null {
  let best: number | null = null
  for (const c of list) if (Math.abs(c.at - v) <= reach && (best === null || Math.abs(c.at - v) < Math.abs(best - v))) best = c.at
  return best
}
