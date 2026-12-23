// Turns the approved design's example boards into template data for the app.
// Run once from the project folder: node scripts/templates.mjs
import fs from 'node:fs'
import path from 'node:path'
const root = process.cwd()
process.chdir(path.join(root, 'design/wireframes'))
const { boards, K } = await import(new URL('../design/wireframes/src/lib.mjs', import.meta.url))
process.chdir(root)
const FONT = { display: 'fraunces', serif: 'garamond', hand: 'reenie', sans: 'worksans', poster: 'anton', edit: 'playfair' }
const color = (c) => (K[c] ?? c).toUpperCase().replace('TRANSPARENT', 'transparent')
const text = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
function runs(html) {
  const out = []
  let bold = false
  for (const part of html.replace(/<span[^>]*>|<\/span>/g, '').split(/(<[^>]+>)/)) {
    if (!part) continue
    if (/^<b/.test(part) && !/^<br/.test(part)) { bold = /inline-block/.test(part) ? 'tab' : true; continue }
    if (part === '</b>') { if (bold === 'tab') out.at(-1).t += '\t'; bold = false; continue }
    const t = /^<br/.test(part) ? '\n' : text(part)
    const last = out.at(-1)
    if (last && !!last.b === !!bold) last.t += t; else out.push(bold ? { t, b: true } : { t })
  }
  return out
}
const focus = (pos, w, h) => {
  const [px, py] = (pos ?? '50% 50%').split(' ').map((v) => parseFloat(v) / 100), k = Math.max(w / 800, h / 600), vw = w / k / 800, vh = h / k / 600
  return { fx: +(px * (1 - vw) + vw / 2).toFixed(4), fy: +(py * (1 - vh) + vh / 2).toFixed(4) }
}
const role = (e) => (e.f === 'hand' ? 'affirmation' : e.f === 'serif' ? 'quote' : e.s >= 60 ? 'heading' : e.s >= 30 ? 'subheading' : /<b/.test(e.t) ? 'milestone' : e.s < 17 ? 'label' : 'paragraph')
function element(e, k) {
  const { w, h } = e
  switch (e.k) {
    case 'img': case 'pola': {
      const b = e.border?.match(/([\d.]+)px solid (#\w+)/)
      return { type: 'image', asset: `art:${e.src}`, zoom: 1, ...focus(e.pos, w, h), frame: e.k === 'pola' ? 'polaroid' : e.shape ?? 'none', caption: e.cap ?? '', shadow: e.k === 'pola' || !!e.shadow, tape: false, grey: false, ...(e.rad ? { radius: e.rad * k } : {}), ...(b ? { borderW: b[1] * k, borderColor: b[2] } : {}) }
    }
    case 't': return { type: 'text', role: role(e), runs: runs(e.t), font: FONT[e.f ?? 'sans'], size: +(e.s * k).toFixed(2), weight: e.wt >= 500 ? 600 : 400, color: color(e.c ?? 'navy'), align: e.a ?? 'left', ls: e.ls ?? 0, lh: e.lh ?? 1.1, ...(e.it ? { italic: true } : {}) }
    case 'note': return { type: 'note', runs: runs(e.t), font: FONT[e.f ?? 'sans'], size: +(e.s * k).toFixed(2), weight: e.wt >= 500 ? 600 : 400, color: color(e.c ?? 'night'), align: 'left', ls: 0, lh: e.lh ?? 1.3, paper: color(e.bg), shadow: true }
    case 'rect': { const b = e.border?.match(/([\d.]+)px solid (#\w+)/); return { type: 'shape', shape: e.shape === 'circle' ? 'ellipse' : 'rect', ...(e.bg && e.bg !== 'transparent' ? { fill: color(e.bg) } : {}), ...(b ? { stroke: b[2], strokeW: b[1] * k } : { strokeW: 0 }), ...(e.rad ? { radius: e.rad * k } : {}) } }
    case 'tape': return { type: 'tape', pattern: 'plain', color: color(e.bg) }
    case 'pal': return { type: 'palette', colors: e.cols.map(color) }
    case 'link': return { type: 'link', url: `https://${e.u}`, title: e.t }
    case 'arrow': return { type: 'sticker', ref: 'arrow', color: color(e.c) }
  }
}
const at = (e, k, key) => ({ el: key, x: e.x * k, y: e.y * k, w: e.w * k, h: (e.h ?? 40) * k, r: e.r ?? 0, s: +(e.bw ? e.w / e.bw : 1).toFixed(4) })
const T = [['annual', 'Annual Vision Board', 'editorial'], ['travel', 'Travel Dreams', 'scrapbook'], ['career', 'Career and Growth', 'minimalist'], ['money', 'Financial Freedom', 'own'], ['fitness', 'Fitness and Health', 'colourful'], ['home', 'Dream Home', 'own'], ['growth', 'Personal Development', 'editorial'], ['lifestyle', 'Lifestyle Goals', 'monochrome'], ['bucket', 'Bucket List', 'scrapbook']]
const templates = T.map(([id, name, style]) => {
  const b = boards[`Template ${id}`], k = 1.6
  return { id, name, style: style === 'monochrome' ? 'own' : style, bg: color(b.bg), size: [b.w * k, b.h * k], elements: b.els.map((e) => element(e, k)), items: b.els.map((e, i) => at(e, k, i)) }
})
const E = {}, order = []
const key = (e) => { const id = e.id ?? `x${order.length}`; if (!(id in E)) { E[id] = element(e, 1); order.push(id) } return id }
const surface = (n) => boards[n].els.map((e) => at(e, 1, key(e)))
const example = { board: surface('2027'), frames: [['Year poster', 'Print poster', 'A3', 297, 420], ['Postcard', 'Print postcard', 'A4', 297, 210], ['Hallway', 'Print square', 'square', 304.8, 304.8]].map(([name, n, preset, width, height]) => ({ name, preset, width, height, bg: name === 'Hallway' ? '#BCDDE3' : color(boards[n].bg), items: surface(n) })) }
fs.writeFileSync('src/features/templates/data.json', JSON.stringify({ templates, example: { ...example, elements: E } }))
console.log(templates.length, 'templates,', order.length, 'example elements')
