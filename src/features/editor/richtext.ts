// Between the document's runs of text and what a contenteditable box holds.
import type { Run } from '@/features/document/types'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function runsToHtml(runs: Run[], base: { italic?: boolean }): string {
  return runs.map((r) => {
    let h = esc(r.t).replace(/\n/g, '<br>')
    if (r.u) h = `<u>${h}</u>`
    if (r.i) h = base.italic ? `<span style="font-style:normal">${h}</span>` : `<i>${h}</i>`
    if (r.b) h = `<b>${h}</b>`
    return h
  }).join('') + (runs.at(-1)?.t.endsWith('\n') ? '<br>' : '')
}

export function htmlToRuns(root: HTMLElement, base: { italic?: boolean; weight: number }): Run[] {
  const out: Run[] = []
  const add = (t: string, f: { b: boolean; i: boolean; u: boolean }) => {
    if (!t) return
    const r: Run = { t }
    if (f.b) r.b = true
    if (f.i !== !!base.italic) r.i = true
    if (f.u) r.u = true
    const last = out[out.length - 1]
    if (last && !last.b === !r.b && !last.i === !r.i && !last.u === !r.u) last.t += t; else out.push(r)
  }
  const text = () => out.map((r) => r.t).join('')
  const walk = (n: Node, f: { b: boolean; i: boolean; u: boolean }) => {
    if (n.nodeType === Node.TEXT_NODE) { add((n.nodeValue ?? '').replace(/\u00a0/g, ' ').replace(/\r?\n/g, '\n'), f); return }
    if (!(n instanceof HTMLElement)) return
    if (n.tagName === 'BR') { add('\n', f); return }
    // browsers wrap new lines in blocks
    if (/^(DIV|P)$/.test(n.tagName) && n !== root && text() && !text().endsWith('\n')) add('\n', f)
    const g = { ...f }, w = n.style.fontWeight, d = n.style.textDecorationLine || n.style.textDecoration
    if (/^(B|STRONG)$/.test(n.tagName)) g.b = true
    if (/^(I|EM)$/.test(n.tagName)) g.i = true
    if (n.tagName === 'U') g.u = true
    if (w) g.b = w === 'bold' || Number(w) > base.weight
    if (n.style.fontStyle) g.i = n.style.fontStyle === 'italic'
    if (d.includes('underline')) g.u = true
    n.childNodes.forEach((c) => walk(c, g))
  }
  walk(root, { b: false, i: !!base.italic, u: false })
  // the browser keeps one extra line break at the end of the box
  const last = out[out.length - 1]
  if (last?.t.endsWith('\n') && root.lastElementChild?.tagName === 'BR') { last.t = last.t.slice(0, -1); if (!last.t) out.pop() }
  return out.length ? out : [{ t: '' }]
}
