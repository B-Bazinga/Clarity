// Runs after `next build`: lists every built file and writes out/sw.js.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
const out = path.resolve('out'), files = []
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push('/' + path.relative(out, p).replaceAll('\\', '/')) } }
// Next asks for /boards/__next.boards.__PAGE__.txt but writes /boards/__next.boards/__PAGE__.txt,
// so moving between pages would first miss. Each such file also gets the name that is asked for.
walk(out)
for (const f of [...files]) { const m = f.match(/^(.*\/)(__next\.[^/]+)\/(.+\.txt)$/); if (!m) continue; const to = `${m[1]}${m[2]}.${m[3].replaceAll('/', '.')}`; if (!files.includes(to)) { fs.copyFileSync(path.join(out, f), path.join(out, to)); files.push(to) } }
const skip = (f) => f === '/sw.js' || f === '/licenses.txt' || f === '/previews/share.jpg' || f.endsWith('.map') || f.startsWith('/_next/static/chunks/pages/') || /^\/(robots|sitemap)/.test(f)
const list = files.filter((f) => !skip(f)).sort(), hash = crypto.createHash('sha256')
for (const f of list) hash.update(f).update(fs.readFileSync(path.join(out, f)))
const later = (f) => f.startsWith('/art/') || f.startsWith('/previews/') || f.startsWith('/icons/') || (f.startsWith('/fonts/') && !f.startsWith('/fonts/ui-')) || f.endsWith('.txt')
const url = (f) => (f === '/index.html' ? '/' : f === '/404.html' ? f : f.replace(/\.html$/, ''))
const core = list.filter((f) => !later(f)).map(url), rest = list.filter(later), size = (l) => Math.round(l.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024)
const t = fs.readFileSync('scripts/sw.template.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__CORE__', () => JSON.stringify(core)).replace('__LATER__', () => JSON.stringify(rest))
fs.writeFileSync(path.join(out, 'sw.js'), t)
console.log(`Offline: ${core.length} files at once (${size(list.filter((f) => !later(f)))} KB), ${rest.length} after (${size(rest)} KB)`)
