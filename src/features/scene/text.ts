// Breaks text into lines. The measurer is passed in, so this runs anywhere.
import type { TextLook } from '@/features/document/types'
import { face, type Face } from './fonts'

export interface Measurer {
  width(text: string, face: Face, size: number): number
  /** Height above and below the baseline, per unit of size. */
  metrics(face: Face): { up: number; down: number }
}

export type Piece = { text: string; x: number; y: number; w: number; face: Face; size: number; ls: number; underline: boolean }
export type Layout = { pieces: Piece[]; height: number; width: number; lines: number }

type Token = { text: string; face: Face; u: boolean; w: number; kind: 'word' | 'space' | 'tab' | 'break' }

export function layoutText(look: TextLook, width: number, scale: number, m: Measurer): Layout {
  const size = look.size * scale, ls = look.ls * size, tabStop = size * 3.2, lineHeight = size * look.lh
  const measure = (t: string, f: Face) => m.width(t, f, size) + ls * t.length
  const tokens: Token[] = []
  for (const run of look.runs) {
    const f = face(look, run), u = !!look.underline || !!run.u
    for (const text of run.t.split(/(\n|\t| +)/)) {
      if (!text) continue
      const kind = text === '\n' ? 'break' : text === '\t' ? 'tab' : text[0] === ' ' ? 'space' : 'word'
      tokens.push({ text, face: f, u, kind, w: kind === 'word' || kind === 'space' ? measure(text, f) : 0 })
    }
  }
  const lines: { items: (Token & { x: number })[]; w: number }[] = []
  let line: (Token & { x: number })[] = [], x = 0
  const end = () => {
    let w = 0
    for (const t of line) if (t.kind === 'word') w = t.x + t.w
    lines.push({ items: line, w })
    line = []; x = 0
  }
  const room = Math.max(width, size * 0.5) + 0.01
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.kind === 'break') { end(); continue }
    if (t.kind === 'tab') { x = (Math.floor(x / tabStop + 0.001) + 1) * tabStop; line.push({ ...t, x }); continue }
    if (t.kind === 'space') { line.push({ ...t, x }); x += t.w; continue }
    // a word can be made of several runs; it must not be split between them
    let whole = t.w
    for (let j = i + 1; j < tokens.length && tokens[j].kind === 'word'; j++) whole += tokens[j].w
    const joined = i > 0 && tokens[i - 1].kind === 'word'
    if (!joined && x > 0 && x + whole > room && whole <= room) end()
    if (t.w > room - (x + t.w > room ? 0 : x) && t.w > room) {
      if (x > 0 && !joined) end()
      let part = ''
      for (const ch of t.text) {
        if (part && x + measure(part + ch, t.face) > room) { line.push({ ...t, text: part, w: measure(part, t.face), x }); end(); part = '' }
        part += ch
      }
      const w = measure(part, t.face)
      line.push({ ...t, text: part, w, x }); x += w
      continue
    }
    line.push({ ...t, x }); x += t.w
  }
  end()
  const pieces: Piece[] = []
  let widest = 0
  lines.forEach((l, n) => {
    widest = Math.max(widest, l.w)
    const dx = look.align === 'center' ? (width - l.w) / 2 : look.align === 'right' ? width - l.w : 0
    let last: (Token & { x: number }) | null = null
    for (const t of l.items) {
      if (t.kind === 'tab') { last = null; continue }
      const { up, down } = m.metrics(t.face)
      const y = n * lineHeight + (lineHeight - (up + down) * size) / 2 + up * size
      const prev = pieces[pieces.length - 1]
      if (last && last.face.font === t.face.font && last.face.weight === t.face.weight && last.face.italic === t.face.italic && last.u === t.u) {
        prev.text += t.text; prev.w += t.w
      } else pieces.push({ text: t.text, x: t.x + dx, y, w: t.w, face: t.face, size, ls, underline: t.u })
      last = t
    }
  })
  for (const p of pieces) {
    const trimmed = p.text.trimEnd()
    if (trimmed !== p.text) { p.text = trimmed; p.w = measure(trimmed, p.face) }
  }
  return { pieces: pieces.filter((p) => p.text), height: lines.length * lineHeight, width: widest, lines: lines.length }
}
