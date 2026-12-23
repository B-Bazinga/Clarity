// Writes PNG files a strip at a time, so a large print never needs a canvas
// bigger than a phone can hold.
import { deflater } from './squeeze'

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
export function crc32(...parts: Uint8Array[]): number {
  let c = 0xffffffff
  for (const d of parts) for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Uint8Array): Uint8Array[] {
  const head = new Uint8Array(8), tail = new Uint8Array(4), name = new TextEncoder().encode(type)
  new DataView(head.buffer).setUint32(0, data.length); head.set(name, 4)
  new DataView(tail.buffer).setUint32(0, crc32(name, data))
  return [head, data, tail]
}

/** `strip(y, rows)` gives RGBA pixels for those rows. */
export async function writePng(w: number, h: number, dpi: number, rows: number, strip: (y: number, rows: number) => Promise<Uint8ClampedArray>): Promise<Blob> {
  const z = deflater(), line = w * 3
  let above = new Uint8Array(line), row = new Uint8Array(line)
  for (let y = 0; y < h; y += rows) {
    const n = Math.min(rows, h - y), px = await strip(y, n), out = new Uint8Array(n * (line + 1))
    let o = 0
    for (let r = 0; r < n; r++) {
      for (let i = 0, s = r * w * 4; i < line; i += 3, s += 4) { row[i] = px[s]; row[i + 1] = px[s + 1]; row[i + 2] = px[s + 2] }
      // the filter that leaves the smallest numbers compresses best
      let sub = 0, up = 0
      for (let i = 3; i < line; i += 7) { const a = (row[i] - row[i - 3]) & 255, b = (row[i] - above[i]) & 255; sub += a < 128 ? a : 256 - a; up += b < 128 ? b : 256 - b }
      if (up <= sub) { out[o++] = 2; for (let i = 0; i < line; i++) out[o++] = row[i] - above[i] }
      else { out[o++] = 1; for (let i = 0; i < line; i++) out[o++] = row[i] - (i > 2 ? row[i - 3] : 0) }
      const t = above; above = row; row = t
    }
    await z.push(out)
  }
  const head = new Uint8Array(13), hv = new DataView(head.buffer), phys = new Uint8Array(9), pv = new DataView(phys.buffer), perMetre = Math.round(dpi / 0.0254)
  hv.setUint32(0, w); hv.setUint32(4, h); head[8] = 8; head[9] = 2
  pv.setUint32(0, perMetre); pv.setUint32(4, perMetre); phys[8] = 1
  const parts: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ...chunk('IHDR', head), ...chunk('sRGB', new Uint8Array([0])), ...chunk('pHYs', phys)]
  for (const d of await z.end()) if (d.length) parts.push(...chunk('IDAT', d))
  parts.push(...chunk('IEND', new Uint8Array(0)))
  return new Blob(parts as BlobPart[], { type: 'image/png' })
}

/** Browsers write 72 or 96 dots an inch into a JPEG. This puts in the real number. */
export async function jpegDensity(b: Blob, dpi: number): Promise<Blob> {
  const d = new Uint8Array(await b.arrayBuffer()), v = new DataView(d.buffer)
  if (d[2] === 0xff && d[3] === 0xe0 && d[6] === 0x4a && d[7] === 0x46) { d[13] = 1; v.setUint16(14, Math.round(dpi)); v.setUint16(16, Math.round(dpi)); return new Blob([d], { type: 'image/jpeg' }) }
  // Safari writes no such part, so one is added
  const j = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0])
  new DataView(j.buffer).setUint16(12, Math.round(dpi)); new DataView(j.buffer).setUint16(14, Math.round(dpi))
  return new Blob([d.subarray(0, 2) as BlobPart, j as BlobPart, d.subarray(2) as BlobPart], { type: 'image/jpeg' })
}
