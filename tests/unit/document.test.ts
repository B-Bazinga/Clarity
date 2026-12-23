import { describe, expect, it } from 'vitest'
import { assetsOf, execute, framesShowing, type Command } from '@/features/document/commands'
import { createFrame, createNote, createProject, place } from '@/features/document/create'
import { emptyHistory, record, redo, undo } from '@/features/document/history'
import { NewerVersion, readProject } from '@/features/document/schema'
import { contentBox, outline, pageBox } from '@/features/document/geometry'
import type { Project } from '@/features/document/types'
import { go, sample } from './helpers'

describe('commands', () => {
  it('keeps the board and a print frame apart', () => {
    const { project, a } = sample(), f = createFrame('Poster', 'A3', 297, 420)
    let p = go(project, { type: 'FRAME_CREATE', frame: f, from: 'board' })
    const onPage = p.frames[0].items.find((i) => i.el === a.el)!
    p = go(p, { type: 'ELEMENT_MOVE', surface: f.id, boxes: [{ id: onPage.id, x: 5, y: 6 }] })
    expect(p.board.items.find((i) => i.id === a.id)).toMatchObject({ x: 0, y: 0, w: 400, h: 300 })
    expect(p.frames[0].items.find((i) => i.id === onPage.id)).toMatchObject({ x: 5, y: 6 })
  })
  it('shares words between the board and its pages', () => {
    const { project, note } = sample(), f = createFrame('Poster', 'A4', 210, 297)
    const p = go(project, { type: 'FRAME_CREATE', frame: f, from: 'board' }, { type: 'TEXT_UPDATE', element: note.id, runs: [{ t: 'New' }] })
    expect(p.elements[note.id]).toMatchObject({ runs: [{ t: 'New' }] })
    expect(p.frames[0].items.some((i) => i.el === note.id)).toBe(true)
  })
  it('fits everything inside the margin of a new page', () => {
    const { project } = sample(), f = createFrame('Poster', 'A3', 297, 420)
    const p = go(project, { type: 'FRAME_CREATE', frame: f, from: 'board' }), b = contentBox(p, p.frames[0].items)!, page = pageBox(f)
    expect(b.x).toBeGreaterThanOrEqual(39.9)
    expect(b.x + b.w).toBeLessThanOrEqual(page.w - 39.9)
    expect(b.y + b.h).toBeLessThanOrEqual(page.h - 39.9)
  })
  it('keeps an element that a page still shows, and drops it when nothing does', () => {
    const { project, a, photo } = sample(), f = createFrame('Poster', 'A3', 297, 420)
    let p = go(project, { type: 'FRAME_CREATE', frame: f, from: 'board' })
    expect(framesShowing(p, [a.id]).map((q) => q.name)).toEqual(['Poster'])
    p = go(p, { type: 'ELEMENT_DELETE', surface: 'board', ids: [a.id] })
    expect(p.elements[photo.id]).toBeDefined()
    p = go(p, { type: 'FRAME_DELETE', frame: f.id })
    expect(p.elements[photo.id]).toBeUndefined()
    expect(assetsOf(p)).toEqual([])
  })
  it('removes a connection when one end goes', () => {
    const { project, a } = sample()
    expect(go(project, { type: 'ELEMENT_DELETE', surface: 'board', ids: [a.id] }).elements.join).toBeUndefined()
  })
  it('does not move or delete what is locked', () => {
    const { project, a } = sample()
    const p = go(project, { type: 'ELEMENT_LOCK', surface: 'board', ids: [a.id], locked: true }, { type: 'ELEMENT_MOVE', surface: 'board', boxes: [{ id: a.id, x: 99 }] }, { type: 'ELEMENT_DELETE', surface: 'board', ids: [a.id] })
    expect(p.board.items.find((i) => i.id === a.id)?.x).toBe(0)
  })
  it('copies a pair together with the connection between them', () => {
    const { project, a, b } = sample(), r = execute(project, { type: 'ELEMENT_DUPLICATE', surface: 'board', ids: [a.id, b.id] })
    expect(r.select).toHaveLength(2)
    const joins = Object.values(r.project.elements).filter((e) => e.type === 'connector')
    expect(joins).toHaveLength(2)
    expect(new Set(joins.map((j) => j.type === 'connector' && j.from)).size).toBe(2)
  })
  it('reorders one step at a time and to the ends', () => {
    const { project, a, c } = sample(), order = (p: Project) => p.board.items.map((i) => i.id)
    expect(order(go(project, { type: 'ELEMENT_REORDER', surface: 'board', ids: [a.id], to: 'front' })).at(-1)).toBe(a.id)
    expect(order(go(project, { type: 'ELEMENT_REORDER', surface: 'board', ids: [c.id], to: 'back' }))[0]).toBe(c.id)
    expect(order(go(project, { type: 'ELEMENT_REORDER', surface: 'board', ids: [a.id], to: 'up' })).indexOf(a.id)).toBe(1)
  })
})

describe('undo and redo', () => {
  it('goes back and forward through 400 random changes', () => {
    let seed = 42
    const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n }
    let p = sample().project, h = emptyHistory()
    const f = createFrame('Page', 'A4', 210, 297), states: Project[] = [p]
    const commands: (() => Command)[] = [
      () => { const n = createNote('own', '#FFFFFF', [{ t: `n${rnd(99)}` }]); return { type: 'ELEMENT_ADD', surface: 'board', items: [{ el: n, at: place(n.id, rnd(900), rnd(900), 100, 100) }] } },
      () => ({ type: 'ELEMENT_MOVE', surface: 'board', boxes: some().map((id) => ({ id, x: rnd(1000), y: rnd(1000), r: rnd(360) })) }),
      () => ({ type: 'ELEMENT_DELETE', surface: 'board', ids: some() }),
      () => ({ type: 'ELEMENT_DUPLICATE', surface: 'board', ids: some() }),
      () => ({ type: 'ELEMENT_GROUP', surface: 'board', ids: some() }),
      () => ({ type: 'ELEMENT_REORDER', surface: 'board', ids: some(), to: (['front', 'back', 'up', 'down'] as const)[rnd(4)] }),
      () => ({ type: 'STYLE_UPDATE', elements: Object.keys(p.elements).slice(0, 2), patch: { opacity: rnd(10) / 10 } }),
      () => (p.frames.length ? { type: 'FRAME_DELETE', frame: p.frames[0].id } : { type: 'FRAME_CREATE', frame: f, from: 'board' }),
      () => ({ type: 'STYLE_APPLY', style: (['scrapbook', 'editorial', 'monochrome'] as const)[rnd(3)], restyle: true }),
      () => ({ type: 'SURFACE_UPDATE', surface: 'board', bg: { color: '#FFFFFF', color2: rnd(2) ? '#000000' : undefined } }),
    ]
    const some = () => p.board.items.filter(() => rnd(4) === 0).map((i) => i.id)
    for (let i = 0; i < 400; i++) {
      const r = execute(p, commands[rnd(commands.length)]())
      if (!r.patches.length) continue
      p = r.project
      h = record(h, { ...r, label: '', at: i * 5000 })
      states.push(p)
      if (states.length > 300) states.shift()
    }
    const end = p
    for (let i = states.length - 2; i >= 0; i--) { const u = undo(p, h)!; p = u.project; h = u.history; expect(p).toEqual(states[i]) }
    for (let r = redo(p, h); r; r = redo(p, h)) { p = r.project; h = r.history }
    expect(p).toEqual(end)
  })
  it('joins quick steps of the same kind into one', () => {
    const { project, a } = sample()
    let p = project, h = emptyHistory()
    for (let i = 1; i <= 5; i++) { const r = execute(p, { type: 'ELEMENT_MOVE', surface: 'board', boxes: [{ id: a.id, x: i }] }); p = r.project; h = record(h, { ...r, label: 'Move', key: 'nudge', at: i * 100 }) }
    expect(h.past).toHaveLength(1)
    expect(undo(p, h)!.project).toEqual(project)
  })
})

describe('reading a board from outside', () => {
  it('accepts its own output', () => {
    const { project } = sample(), p = go(project, { type: 'FRAME_CREATE', frame: createFrame('x', 'square', 304.8, 304.8), from: 'board' })
    expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
  it('refuses newer versions, wrong shapes and odd values', () => {
    const p = JSON.parse(JSON.stringify(createProject('x')))
    expect(() => readProject({ ...p, v: 99 })).toThrow(NewerVersion)
    expect(() => readProject(null)).toThrow()
    expect(() => readProject({ ...p, board: { ...p.board, bg: { color: 'url(https://x)', pattern: 'plain' } } })).toThrow()
    expect(() => readProject({ ...p, board: { ...p.board, items: [{ id: 'a', el: 'b', x: Infinity, y: 0, w: 1, h: 1, r: 0, s: 1 }] } })).toThrow()
  })
  it('drops placements of elements that do not exist', () => {
    const { project } = sample(), d = JSON.parse(JSON.stringify(project))
    delete d.elements[d.board.items[0].el]
    expect(readProject(d).board.items).toHaveLength(3)
  })
})

it('measures the upright box around something turned', () => {
  const b = outline({ x: 0, y: 0, w: 100, h: 50, r: 90 })
  expect([b.x, b.y, b.w, b.h].map(Math.round)).toEqual([25, -25, 50, 100])
})
