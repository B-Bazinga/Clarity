import { describe, expect, it } from 'vitest'
import { parse } from '@/features/scene/path'
import { layoutText } from '@/features/scene/text'
import { composeSurface, textHeight } from '@/features/scene/compose'
import { STICKERS } from '@/features/scene/library'
import { cropRect } from '@/features/scene/canvas'
import { createText } from '@/features/document/create'
import type { TextLook } from '@/features/document/types'
import { fake, sample } from './helpers'

const look = (runs: TextLook['runs'], more: Partial<TextLook> = {}): TextLook => ({ runs, font: 'worksans', size: 10, weight: 400, color: '#000000', align: 'left', ls: 0, lh: 1.5, ...more })
const lines = (l: ReturnType<typeof layoutText>) => { const m = new Map<number, string>(); for (const p of l.pieces) m.set(p.y, (m.get(p.y) ?? '') + (m.has(p.y) ? '|' : '') + p.text); return [...m.values()] }

describe('text', () => {
  it('breaks at spaces and keeps new lines', () => {
    const l = layoutText(look([{ t: 'one two three\nfour' }]), 40, 1, fake)
    expect(lines(l)).toEqual(['one two', 'three', 'four'])
    expect(l.height).toBe(45)
  })
  it('does not split a word made of two looks', () => {
    expect(lines(layoutText(look([{ t: 'aaaa bb' }, { t: 'cc', b: true }]), 40, 1, fake))).toEqual(['aaaa', 'bb|cc'])
  })
  it('breaks a word that is wider than the box', () => {
    const l = lines(layoutText(look([{ t: 'abcdefghij' }]), 20, 1, fake))
    expect(l.join('')).toBe('abcdefghij'); expect(l.length).toBe(3)
  })
  it('lines up tabs', () => {
    const l = layoutText(look([{ t: 'Mar\t', b: true }, { t: 'x\n' }, { t: 'September\ty' }]), 400, 1, fake)
    expect(l.pieces.filter((p) => p.text === 'x')[0].x).toBe(32)
    expect(l.pieces.filter((p) => p.text === 'y')[0].x).toBe(64)
  })
  it('centres and right-aligns', () => {
    expect(layoutText(look([{ t: 'ab' }], { align: 'center' }), 100, 1, fake).pieces[0].x).toBe(45)
    expect(layoutText(look([{ t: 'ab' }], { align: 'right' }), 100, 1, fake).pieces[0].x).toBe(90)
  })
  it('scales the height with the placement', () => {
    const { el } = createText('paragraph', 'own', 'Hello there')
    expect(textHeight(el, 800, 2, fake)).toBeCloseTo(textHeight(el, 400, 1, fake) * 2)
  })
})

it('reads SVG paths: relative, smooth, arcs', () => {
  expect(parse('m10 10h5v5l-5 0z')).toEqual([['M', 10, 10], ['L', 15, 10], ['L', 15, 15], ['L', 10, 15], ['Z']])
  const arc = parse('M0 0A10 10 0 0 1 20 0').at(-1)!
  expect(arc[5]).toBeCloseTo(20); expect(arc[6]).toBeCloseTo(0)
  expect(parse('M0 0Q5 10 10 0T20 0')).toHaveLength(3)
})
it('draws every sticker', () => {
  for (const [k, s] of Object.entries(STICKERS)) for (const p of s.pieces) for (const seg of parse(p.d)) for (const v of seg.slice(1)) expect(Number.isFinite(v), k).toBe(true)
})
it('composes a board with its connection', () => {
  const { project } = sample(), ops = composeSurface(project, project.board, fake)
  expect(ops).toHaveLength(4)
  expect(ops.every((o) => o.op === 'group')).toBe(true)
})
it('fills the box with the right part of the photo', () => {
  expect(cropRect(400, 200, 100, 100, 1, 0.5, 0.5)).toEqual({ sx: 100, sy: 0, sw: 200, sh: 200 })
  expect(cropRect(400, 200, 100, 100, 2, 0, 0)).toEqual({ sx: 0, sy: 0, sw: 100, sh: 100 })
})
