// A small PDF writer: pages with trim and bleed boxes, real text, photos and links.
// It knows nothing about boards; pdfPaint.ts draws with it.
import { readFont, type Font } from './sfnt'
import { deflate } from './squeeze'

const enc = new TextEncoder()
export const num = (n: number) => { const s = n.toFixed(4); return s.includes('.') ? s.replace(/\.?0+$/, '').replace(/^-0$/, '0') : s }
const text = (s: string) => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return `<${h.toUpperCase()}>` }
const ascii = (s: string) => `(${s.replace(/[^\x20-\x7e]/g, (c) => encodeURIComponent(c)).replace(/[\\()]/g, '\\$&')})`

export type PdfFont = { name: string; font: Font; used: Map<number, number>; key: string }
export type PdfPage = { media: [number, number]; trim: number[]; bleed: number[]; content: string; links: { box: number[]; url: string }[] }

export class Pdf {
  private objects: (Uint8Array | null)[] = []
  private fonts = new Map<string, PdfFont>()
  private images = new Map<string, number>()
  private states = new Map<number, string>()
  private shades: number[] = []
  private forms: number[] = []
  private pages: PdfPage[] = []
  private resources = this.reserve()

  private reserve() { this.objects.push(null); return this.objects.length }
  private put(id: number, dict: string, stream?: Uint8Array) {
    if (!stream) { this.objects[id - 1] = enc.encode(dict); return id }
    const a = enc.encode(`${dict.replace(/>>$/, '')} /Length ${stream.length} >>\nstream\n`), b = enc.encode('\nendstream'), all = new Uint8Array(a.length + stream.length + b.length)
    all.set(a); all.set(stream, a.length); all.set(b, a.length + stream.length)
    this.objects[id - 1] = all
    return id
  }
  private add(dict: string, stream?: Uint8Array) { return this.put(this.reserve(), dict, stream) }

  font(key: string, data: () => Uint8Array): PdfFont {
    let f = this.fonts.get(key)
    if (!f) this.fonts.set(key, (f = { name: `F${this.fonts.size + 1}`, font: readFont(data()), used: new Map(), key }))
    return f
  }
  /** The name of a drawing state with this opacity. */
  opacity(a: number): string {
    const k = Math.round(Math.min(1, Math.max(0, a)) * 1000) / 1000
    if (!this.states.has(k)) this.states.set(k, `G${this.states.size + 1}`)
    return this.states.get(k)!
  }
  hasImage = (key: string) => this.images.has(key)
  image(key: string): string { return `I${this.images.get(key)}` }
  /** `alpha` is one byte for each pixel, and may have its own size. */
  async addImage(key: string, w: number, h: number, data: { jpeg: Uint8Array } | { rgb: Uint8Array }, alpha?: { w: number; h: number; data: Uint8Array }) {
    const mask = alpha ? this.add(`<< /Type /XObject /Subtype /Image /Width ${alpha.w} /Height ${alpha.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate true /Filter /FlateDecode >>`, await deflate(alpha.data)) : 0
    const jpeg = 'jpeg' in data
    this.images.set(key, this.add(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${jpeg ? 'DCTDecode' : 'FlateDecode'}${mask ? ` /SMask ${mask} 0 R` : ''} >>`, jpeg ? data.jpeg : await deflate(data.rgb)))
  }
  /** A colour that changes from the first point to the second. */
  shade(points: [number, number, number, number], from: number[], to: number[]): string {
    const id = this.add(`<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [${points.map(num).join(' ')}] /Extend [true true] /Function << /FunctionType 2 /Domain [0 1] /N 1 /C0 [${from.map(num).join(' ')}] /C1 [${to.map(num).join(' ')}] >> >>`)
    this.shades.push(id)
    return `S${id}`
  }
  /** Things drawn together, so they can fade as one. */
  async form(content: string, box: number[]): Promise<string> {
    const id = this.add(`<< /Type /XObject /Subtype /Form /BBox [${box.map(num).join(' ')}] /Group << /S /Transparency >> /Resources ${this.resources} 0 R /Filter /FlateDecode >>`, await deflate(enc.encode(content)))
    this.forms.push(id)
    return `X${id}`
  }
  page(p: PdfPage) { this.pages.push(p) }

  async finish(title: string): Promise<Blob> {
    const fonts: string[] = []
    for (const f of this.fonts.values()) {
      const k = 1000 / f.font.units, gids = [...f.used.keys()].sort((a, b) => a - b), n = (v: number) => Math.round(v * k)
      // a name with six letters in front tells readers that only some letters are inside
      const tag = [...f.key].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381), six = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + (Math.floor(tag / 26 ** i) % 26))).join('')
      const base = `${six}+${f.key.replace(/[^A-Za-z0-9-]/g, '')}`
      const raw = f.font.subset(gids), file = this.add(`<< /Length1 ${raw.length} /Filter /FlateDecode >>`, await deflate(raw))
      const about = this.add(`<< /Type /FontDescriptor /FontName /${base} /Flags ${f.font.italic ? 68 : 4} /FontBBox [${f.font.box.map(n).join(' ')}] /ItalicAngle ${num(f.font.italic)} /Ascent ${n(f.font.ascent)} /Descent ${n(f.font.descent)} /CapHeight ${n(f.font.ascent * 0.72)} /StemV 80 /FontFile2 ${file} 0 R >>`)
      const inner = this.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${about} 0 R /CIDToGIDMap /Identity /DW 500 /W [${gids.map((g) => `${g} [${num(f.font.advance(g) * k)}]`).join(' ')}] >>`)
      const hex = (v: number, l = 4) => v.toString(16).toUpperCase().padStart(l, '0'), utf16 = (c: number) => (c > 0xffff ? hex(0xd800 + ((c - 0x10000) >> 10)) + hex(0xdc00 + ((c - 0x10000) & 0x3ff)) : hex(c))
      const maps: string[] = []
      for (let i = 0; i < gids.length; i += 100) { const part = gids.slice(i, i + 100); maps.push(`${part.length} beginbfchar\n${part.map((g) => `<${hex(g)}> <${utf16(f.used.get(g)!)}>`).join('\n')}\nendbfchar`) }
      const cmap = this.add('<< /Filter /FlateDecode >>', await deflate(enc.encode(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${maps.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`)))
      fonts.push(`/${f.name} ${this.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${inner} 0 R] /ToUnicode ${cmap} 0 R >>`)} 0 R`)
    }
    this.put(this.resources, `<< /ProcSet [/PDF /Text /ImageC /ImageB] /Font << ${fonts.join(' ')} >> /XObject << ${[...[...this.images.values()].map((i) => `/I${i} ${i} 0 R`), ...this.forms.map((i) => `/X${i} ${i} 0 R`)].join(' ')} >> /ExtGState << ${[...this.states].map(([a, name]) => `/${name} << /ca ${num(a)} /CA ${num(a)} >>`).join(' ')} >> /Shading << ${this.shades.map((i) => `/S${i} ${i} 0 R`).join(' ')} >> >>`)
    const tree = this.reserve(), kids: number[] = []
    for (const p of this.pages) {
      const content = this.add('<< /Filter /FlateDecode >>', await deflate(enc.encode(p.content)))
      const links = p.links.map((l) => this.add(`<< /Type /Annot /Subtype /Link /Rect [${l.box.map(num).join(' ')}] /Border [0 0 0] /A << /S /URI /URI ${ascii(l.url)} >> >>`))
      kids.push(this.add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${p.media.map(num).join(' ')}] /TrimBox [${p.trim.map(num).join(' ')}] /BleedBox [${p.bleed.map(num).join(' ')}] /Resources ${this.resources} 0 R /Contents ${content} 0 R${links.length ? ` /Annots [${links.map((l) => `${l} 0 R`).join(' ')}]` : ''} >>`))
    }
    this.put(tree, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`)
    const root = this.add(`<< /Type /Catalog /Pages ${tree} 0 R /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>`)
    const d = new Date(), two = (n: number) => String(n).padStart(2, '0')
    const info = this.add(`<< /Title ${text(title)} /Creator (Clarity) /Producer (Clarity) /CreationDate (D:${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}${two(d.getUTCHours())}${two(d.getUTCMinutes())}${two(d.getUTCSeconds())}Z) >>`)

    const parts: Uint8Array[] = [new Uint8Array([...enc.encode('%PDF-1.6\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10])], at: number[] = []
    let pos = parts[0].length
    this.objects.forEach((o, i) => { const a = enc.encode(`${i + 1} 0 obj\n`), b = enc.encode('\nendobj\n'); at.push(pos); parts.push(a, o ?? enc.encode('null'), b); pos += a.length + (o?.length ?? 4) + b.length })
    parts.push(enc.encode(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`))
    return new Blob(parts as BlobPart[], { type: 'application/pdf' })
  }
}
