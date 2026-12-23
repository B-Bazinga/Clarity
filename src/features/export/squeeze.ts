import { zlibSync } from 'fflate'

/** Compresses in the browser's own code when it can, which is several times faster. */
export async function deflate(data: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') return zlibSync(data, { level: 6 })
  return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
}

/** The same for data that arrives in pieces. */
export function deflater(): { push(d: Uint8Array): Promise<void>; end(): Promise<Uint8Array[]> } {
  if (typeof CompressionStream === 'undefined') {
    const parts: Uint8Array[] = []
    return { async push(d) { parts.push(d.slice()) }, async end() { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length } return [zlibSync(all, { level: 6 })] } }
  }
  const s = new CompressionStream('deflate'), w = s.writable.getWriter(), out: Uint8Array[] = []
  const reading = (async () => { const r = s.readable.getReader(); for (;;) { const { value, done } = await r.read(); if (done) return; out.push(value) } })()
  return { async push(d) { await w.ready; await w.write(d as BufferSource) }, async end() { await w.close(); await reading; return out } }
}
