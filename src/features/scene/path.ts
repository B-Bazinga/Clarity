// Shapes as plain move/line/curve lists, which both the canvas and the PDF writer can draw.
export type Seg = ['M' | 'L', number, number] | ['C', number, number, number, number, number, number] | ['Z']
export type Path = Seg[]

const K = 0.5522847498

export function rect(x: number, y: number, w: number, h: number, r: number | [number, number, number, number] = 0): Path {
  const max = Math.min(w, h) / 2
  let [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r
  if (!a && !b && !c && !d) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]
  if (typeof r === 'number') a = b = c = d = Math.min(r, max)
  const o = 1 - K
  return [
    ['M', x + a, y], ['L', x + w - b, y], ['C', x + w - b * o, y, x + w, y + b * o, x + w, y + b],
    ['L', x + w, y + h - c], ['C', x + w, y + h - c * o, x + w - c * o, y + h, x + w - c, y + h],
    ['L', x + d, y + h], ['C', x + d * o, y + h, x, y + h - d * o, x, y + h - d],
    ['L', x, y + a], ['C', x, y + a * o, x + a * o, y, x + a, y], ['Z'],
  ]
}

export function ellipse(x: number, y: number, w: number, h: number): Path {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry
  return [
    ['M', cx, y], ['C', cx + rx * K, y, x + w, cy - ry * K, x + w, cy], ['C', x + w, cy + ry * K, cx + rx * K, y + h, cx, y + h],
    ['C', cx - rx * K, y + h, x, cy + ry * K, x, cy], ['C', x, cy - ry * K, cx - rx * K, y, cx, y], ['Z'],
  ]
}

/** A doorway: round on top, square below. */
export function arch(x: number, y: number, w: number, h: number): Path {
  const r = Math.min(w / 2, h)
  return rect(x, y, w, h, [r, r, 0, 0])
}

export const polygon = (pts: [number, number][]): Path => [...pts.map(([x, y], i): Seg => [i ? 'L' : 'M', x, y]), ['Z']]

export function transform(p: Path, sx: number, sy: number, dx = 0, dy = 0): Path {
  return p.map((s) => {
    if (s[0] === 'Z') return s
    if (s[0] === 'C') return ['C', s[1] * sx + dx, s[2] * sy + dy, s[3] * sx + dx, s[4] * sy + dy, s[5] * sx + dx, s[6] * sy + dy]
    return [s[0], s[1] * sx + dx, s[2] * sy + dy]
  })
}

function arcTo(x1: number, y1: number, rx: number, ry: number, phi: number, large: boolean, sweep: boolean, x2: number, y2: number): Seg[] {
  if (!rx || !ry) return [['L', x2, y2]]
  const a = (phi * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a)
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = ca * dx + sa * dy, yp = -sa * dx + ca * dy
  rx = Math.abs(rx); ry = Math.abs(ry)
  const l = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l) }
  const q = Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp))
  const f = (large === sweep ? -1 : 1) * Math.sqrt(q), cxp = (f * rx * yp) / ry, cyp = (-f * ry * xp) / rx
  const cx = ca * cxp - sa * cyp + (x1 + x2) / 2, cy = sa * cxp + ca * cyp + (y1 + y2) / 2
  const t1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
  let dt = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t1
  if (sweep && dt < 0) dt += Math.PI * 2
  if (!sweep && dt > 0) dt -= Math.PI * 2
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2 + 1e-6))), step = dt / n, k = (4 / 3) * Math.tan(step / 4)
  const at = (t: number): [number, number] => [cx + rx * Math.cos(t) * ca - ry * Math.sin(t) * sa, cy + rx * Math.cos(t) * sa + ry * Math.sin(t) * ca]
  const d = (t: number): [number, number] => [-rx * Math.sin(t) * ca - ry * Math.cos(t) * sa, -rx * Math.sin(t) * sa + ry * Math.cos(t) * ca]
  const out: Seg[] = []
  for (let i = 0; i < n; i++) {
    const s = t1 + i * step, e = s + step, p = at(s), r = at(e), dp = d(s), dr = d(e)
    out.push(['C', p[0] + k * dp[0], p[1] + k * dp[1], r[0] - k * dr[0], r[1] - k * dr[1], r[0], r[1]])
  }
  return out
}

/** Reads SVG path data. */
export function parse(d: string): Path {
  const out: Path = []
  const re = /([a-zA-Z])([^a-zA-Z]*)/g
  let m: RegExpExecArray | null, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = ''
  while ((m = re.exec(d))) {
    const cmd = m[1], up = cmd.toUpperCase(), rel = cmd !== up
    // arc flags may be written without spaces
    const src = up === 'A' ? m[2].replace(/([\d.-]+[\s,]+[\d.-]+[\s,]+[\d.-]+[\s,]*)([01])[\s,]*([01])[\s,]*/g, '$1 $2 $3 ') : m[2]
    const n = (src.match(/-?(?:\d*\.\d+|\d+\.?)(?:e-?\d+)?/gi) ?? []).map(Number)
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[up] ?? 0
    if (up === 'Z') { out.push(['Z']); x = sx; y = sy; last = up; continue }
    for (let i = 0; i + size <= n.length; i += size) {
      const a = n.slice(i, i + size), ox = rel ? x : 0, oy = rel ? y : 0
      if (up === 'M' && i === 0) { x = a[0] + ox; y = a[1] + oy; sx = x; sy = y; out.push(['M', x, y]) }
      else if (up === 'M' || up === 'L') { x = a[0] + ox; y = a[1] + oy; out.push(['L', x, y]) }
      else if (up === 'H') { x = a[0] + ox; out.push(['L', x, y]) }
      else if (up === 'V') { y = a[0] + oy; out.push(['L', x, y]) }
      else if (up === 'C' || up === 'S') {
        const s = up === 'S', c1x = s ? (/[CS]/.test(last) ? 2 * x - px : x) : a[0] + ox, c1y = s ? (/[CS]/.test(last) ? 2 * y - py : y) : a[1] + oy
        const b = s ? a : a.slice(2)
        px = b[0] + ox; py = b[1] + oy; x = b[2] + ox; y = b[3] + oy
        out.push(['C', c1x, c1y, px, py, x, y])
      } else if (up === 'Q' || up === 'T') {
        const t = up === 'T', qx = t ? (/[QT]/.test(last) ? 2 * x - px : x) : a[0] + ox, qy = t ? (/[QT]/.test(last) ? 2 * y - py : y) : a[1] + oy
        const ex = (t ? a[0] : a[2]) + ox, ey = (t ? a[1] : a[3]) + oy
        out.push(['C', x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey])
        px = qx; py = qy; x = ex; y = ey
      } else if (up === 'A') {
        const ex = a[5] + ox, ey = a[6] + oy
        out.push(...arcTo(x, y, a[0], a[1], a[2], !!a[3], !!a[4], ex, ey))
        x = ex; y = ey
      }
      last = up
    }
  }
  return out
}
