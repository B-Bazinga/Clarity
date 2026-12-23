// Reads a TrueType font and cuts it down to the letters that are used, so a PDF
// carries its own fonts and stays small. Glyph numbers are kept as they are.
export type Font = { units: number; ascent: number; descent: number; box: [number, number, number, number]; italic: number; gid(ch: number): number; advance(gid: number): number; subset(gids: Iterable<number>): Uint8Array }

export function readFont(data: Uint8Array): Font {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), tables = new Map<string, { at: number; size: number }>()
  for (let i = 0, n = v.getUint16(4); i < n; i++) {
    const o = 12 + i * 16
    tables.set(String.fromCharCode(data[o], data[o + 1], data[o + 2], data[o + 3]), { at: v.getUint32(o + 8), size: v.getUint32(o + 12) })
  }
  const at = (t: string) => { const x = tables.get(t); if (!x) throw new Error(`font has no ${t}`); return x.at }
  const head = at('head'), hhea = at('hhea'), hmtx = at('hmtx'), glyf = at('glyf'), loca = at('loca')
  const units = v.getUint16(head + 18), long = v.getInt16(head + 50) === 1, count = v.getUint16(at('maxp') + 4), wide = v.getUint16(hhea + 34)
  const offset = (g: number) => (long ? v.getUint32(loca + g * 4) : v.getUint16(loca + g * 2) * 2)

  // the character map: format 12 when there is one, else format 4
  const cmap = at('cmap')
  let four = 0, twelve = 0
  for (let i = 0, n = v.getUint16(cmap + 2); i < n; i++) {
    const platform = v.getUint16(cmap + 4 + i * 8), o = cmap + v.getUint32(cmap + 8 + i * 8), f = v.getUint16(o)
    if (platform !== 0 && platform !== 3) continue
    if (f === 12) twelve = o; else if (f === 4) four = o
  }
  const gid = (c: number): number => {
    if (twelve) {
      for (let i = 0, n = v.getUint32(twelve + 12); i < n; i++) { const o = twelve + 16 + i * 12, a = v.getUint32(o); if (c < a) return 0; if (c <= v.getUint32(o + 4)) return v.getUint32(o + 8) + c - a }
      return 0
    }
    if (!four || c > 0xffff) return 0
    const seg = v.getUint16(four + 6) / 2, ends = four + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2
    for (let i = 0; i < seg; i++) {
      if (c > v.getUint16(ends + i * 2)) continue
      const s = v.getUint16(starts + i * 2)
      if (c < s) return 0
      const d = v.getUint16(deltas + i * 2), r = v.getUint16(ranges + i * 2)
      if (!r) return (c + d) & 0xffff
      const g = v.getUint16(ranges + i * 2 + r + (c - s) * 2)
      return g ? (g + d) & 0xffff : 0
    }
    return 0
  }

  return {
    units, gid, ascent: v.getInt16(hhea + 4), descent: v.getInt16(hhea + 6),
    box: [v.getInt16(head + 36), v.getInt16(head + 38), v.getInt16(head + 40), v.getInt16(head + 42)],
    italic: tables.has('post') ? v.getInt32(at('post') + 4) / 65536 : 0,
    advance: (g) => v.getUint16(hmtx + Math.min(g, wide - 1) * 4),
    subset(gids) {
      const keep = new Set<number>([0]), todo = [...gids]
      while (todo.length) {
        const g = todo.pop()!
        if (keep.has(g) && g !== 0) continue
        keep.add(g)
        const o = glyf + offset(g)
        // letters such as é are made of other glyphs, which must come along
        if (offset(g + 1) > offset(g) && v.getInt16(o) < 0) {
          let p = o + 10, flags = 0
          do { flags = v.getUint16(p); const part = v.getUint16(p + 2); if (!keep.has(part)) todo.push(part); p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0) } while (flags & 32)
        }
      }
      let size = 0
      for (const g of keep) size += (offset(g + 1) - offset(g) + 3) & ~3
      const newGlyf = new Uint8Array(size), newLoca = new Uint8Array((count + 1) * 4), lv = new DataView(newLoca.buffer)
      let pos = 0
      for (let g = 0; g < count; g++) {
        lv.setUint32(g * 4, pos)
        if (keep.has(g)) { const a = offset(g), n = offset(g + 1) - a; newGlyf.set(data.subarray(glyf + a, glyf + a + n), pos); pos += (n + 3) & ~3 }
      }
      lv.setUint32(count * 4, pos)
      const part = (t: string) => { const x = tables.get(t)!; return data.slice(x.at, x.at + x.size) }
      const newHead = part('head')
      new DataView(newHead.buffer).setInt16(50, 1)
      const out: [string, Uint8Array][] = [['cvt ', 0], ['fpgm', 0], ['glyf', newGlyf], ['head', newHead], ['hhea', 0], ['hmtx', 0], ['loca', newLoca], ['maxp', 0], ['prep', 0]].flatMap(([t, d]) => (d ? [[t, d] as [string, Uint8Array]] : tables.has(t as string) ? [[t as string, part(t as string)] as [string, Uint8Array]] : []))
      const total = 12 + out.length * 16 + out.reduce((n, [, d]) => n + ((d.length + 3) & ~3), 0)
      const file = new Uint8Array(total), fv = new DataView(file.buffer), pow = 2 ** Math.floor(Math.log2(out.length))
      fv.setUint32(0, 0x00010000); fv.setUint16(4, out.length); fv.setUint16(6, pow * 16); fv.setUint16(8, Math.log2(pow)); fv.setUint16(10, out.length * 16 - pow * 16)
      let where = 12 + out.length * 16
      out.forEach(([t, d], i) => {
        const o = 12 + i * 16
        for (let k = 0; k < 4; k++) file[o + k] = t.charCodeAt(k)
        file.set(d, where)
        let sum = 0
        for (let k = 0; k < ((d.length + 3) & ~3); k += 4) sum = (sum + fv.getUint32(where + k)) >>> 0
        fv.setUint32(o + 4, sum); fv.setUint32(o + 8, where); fv.setUint32(o + 12, d.length)
        where += (d.length + 3) & ~3
      })
      return file
    },
  }
}
