// Every change to a board goes through here. A command returns the new project
// and the patches that lead there and back, which is what undo keeps.
import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer'
import { newId } from '@/lib/id'
import { contentBox, getSurface, isFrame, outline, pageBox, placed, union } from './geometry'
import { STYLES } from './styles'
import type { Background, Element, Id, Placement, PrintFrame, Project, Run, StyleId } from './types'
import { BOARD, UNITS_PER_MM } from './types'

enablePatches()

export type BoxPatch = { id: Id } & Partial<Pick<Placement, 'x' | 'y' | 'w' | 'h' | 'r' | 's'>>
/** New heights of text boxes after their words or look changed. */
export type Heights = Record<Id, number>
/** Any property of an element, except what makes it that element. */
export type ElementPatch = { [K in Exclude<keyof AllProps, 'id' | 'type'>]?: AllProps[K] }
type AllProps = UnionToIntersection<{ [T in Element['type']]: Omit<Extract<Element, { type: T }>, 'type' | 'style' | 'paper'> }[Element['type']]> & { style: string; paper: string }
type UnionToIntersection<U> = (U extends unknown ? (k: U) => void : never) extends (k: infer I) => void ? I : never

export type Command =
  | { type: 'ELEMENT_ADD'; surface: Id; items: { el: Element; at?: Placement }[] }
  | { type: 'ELEMENT_PLACE'; surface: Id; items: Placement[] }
  | { type: 'ELEMENT_DELETE'; surface: Id; ids: Id[] }
  | { type: 'ELEMENT_MOVE' | 'ELEMENT_RESIZE' | 'ELEMENT_ROTATE'; surface: Id; boxes: BoxPatch[] }
  | { type: 'ELEMENT_DUPLICATE'; surface: Id; ids: Id[]; dx?: number; dy?: number }
  | { type: 'ELEMENT_GROUP' | 'ELEMENT_UNGROUP'; surface: Id; ids: Id[] }
  | { type: 'ELEMENT_REORDER'; surface: Id; ids: Id[]; to: 'front' | 'back' | 'up' | 'down' }
  | { type: 'ELEMENT_LOCK'; surface: Id; ids: Id[]; locked: boolean }
  | { type: 'TEXT_UPDATE'; element: Id; runs: Run[]; heights?: Heights }
  | { type: 'STYLE_UPDATE'; elements: Id[]; patch: ElementPatch; heights?: Heights }
  | { type: 'IMAGE_REPLACE'; element: Id; asset: Id; alt?: string }
  | { type: 'CROP_UPDATE'; element: Id; zoom: number; fx: number; fy: number }
  | { type: 'FRAME_CREATE'; frame: PrintFrame; from: 'board' | 'empty' | Id[] }
  | { type: 'FRAME_UPDATE'; frame: Id; patch: Partial<Omit<PrintFrame, 'id' | 'items'>> }
  | { type: 'FRAME_DUPLICATE'; frame: Id }
  | { type: 'FRAME_DELETE'; frame: Id }
  | { type: 'SURFACE_UPDATE'; surface: Id; bg: Partial<Background> }
  | { type: 'STYLE_APPLY'; style: StyleId; restyle: boolean; heights?: Heights }
  | { type: 'PROJECT_UPDATE'; patch: Partial<Pick<Project, 'name' | 'snap' | 'guides' | 'note'>> }

export type Change = { patches: Patch[]; inverse: Patch[] }
export type Result = Change & { project: Project; select?: Id[] }

type D = Draft<Project>

function surfaceOf(d: D, id: Id) {
  const s = getSurface(d as Project, id)
  if (!s) throw new Error(`No surface ${id}`)
  return s as Draft<PrintFrame>
}

const uses = (d: D, el: Id) => d.board.items.some((p) => p.el === el) || d.frames.some((f) => f.items.some((p) => p.el === el))

/** Removes connectors that lost an end on a surface, then elements placed nowhere. */
function tidy(d: D, touched?: Draft<{ items: Placement[] }>) {
  if (touched) {
    const here = new Set(touched.items.map((p) => p.el))
    touched.items = touched.items.filter((p) => {
      const e = d.elements[p.el]
      return !!e && (e.type !== 'connector' || (here.has(e.from) && here.has(e.to)))
    })
  }
  for (const id of Object.keys(d.elements)) if (!uses(d, id)) delete d.elements[id]
}

/** Connectors whose two ends are both among these elements. */
function connectorsBetween(p: Project, els: Set<Id>): Placement[] {
  return p.board.items.filter((i) => {
    const e = p.elements[i.el]
    return e?.type === 'connector' && els.has(e.from) && els.has(e.to)
  })
}

/** Copies placements onto a page, scaled to fit inside its margin. */
export function fitOnPage(project: Project, items: Placement[], frame: PrintFrame): Placement[] {
  const box = contentBox(project, items)
  if (!box) return []
  const page = pageBox(frame), m = frame.margin * UNITS_PER_MM
  const k = Math.min((page.w - m * 2) / box.w, (page.h - m * 2) / box.h)
  const ox = (page.w - box.w * k) / 2 - box.x * k, oy = (page.h - box.h * k) / 2 - box.y * k
  const groups = new Map<Id, Id>()
  return items.map((p) => {
    const q: Placement = { ...p, id: newId(), x: p.x * k + ox, y: p.y * k + oy, w: p.w * k, h: p.h * k, s: p.s * k }
    delete q.locked
    if (p.group) {
      if (!groups.has(p.group)) groups.set(p.group, newId())
      q.group = groups.get(p.group)
    }
    return q
  })
}

function setHeights(d: D, heights?: Heights) {
  if (!heights) return
  for (const s of [d.board, ...d.frames]) for (const p of s.items) if (heights[p.id] !== undefined) p.h = heights[p.id]
}

function run(d: D, before: Project, c: Command): Id[] | undefined {
  switch (c.type) {
    case 'ELEMENT_ADD': {
      const s = surfaceOf(d, c.surface), made: Id[] = []
      for (const { el, at } of c.items) {
        d.elements[el.id] = el
        const p = at ?? { id: newId(), el: el.id, x: 0, y: 0, w: 0, h: 0, r: 0, s: 1 }
        s.items.push(p)
        made.push(p.id)
      }
      return made
    }
    case 'ELEMENT_PLACE': {
      const s = surfaceOf(d, c.surface)
      const add = c.items.filter((p) => d.elements[p.el])
      s.items.push(...add)
      const here = new Set(s.items.map((p) => p.el))
      if (c.surface !== BOARD) for (const p of connectorsBetween(before, here)) if (!here.has(p.el)) s.items.push({ ...p, id: newId() })
      return add.map((p) => p.id)
    }
    case 'ELEMENT_DELETE': {
      const s = surfaceOf(d, c.surface), gone = new Set(c.ids)
      s.items = s.items.filter((p) => !gone.has(p.id) || p.locked)
      tidy(d, s)
      return []
    }
    case 'ELEMENT_MOVE': case 'ELEMENT_RESIZE': case 'ELEMENT_ROTATE': {
      const s = surfaceOf(d, c.surface)
      for (const b of c.boxes) {
        const p = s.items.find((i) => i.id === b.id)
        if (!p || p.locked) continue
        for (const k of ['x', 'y', 'w', 'h', 'r', 's'] as const) {
          const v = b[k]
          if (v !== undefined && Number.isFinite(v)) p[k] = k === 'w' || k === 'h' ? Math.max(4, v) : k === 'r' ? ((v % 360) + 360) % 360 : v
        }
      }
      return
    }
    case 'ELEMENT_DUPLICATE': {
      const s = surfaceOf(d, c.surface), ids = new Set(c.ids)
      const source = getSurface(before, c.surface)!.items.filter((p) => ids.has(p.id))
      const els = new Map<Id, Id>(), groups = new Map<Id, Id>(), made: Id[] = []
      for (const p of source) if (before.elements[p.el].type !== 'connector') els.set(p.el, newId())
      const joined = getSurface(before, c.surface)!.items.filter((p) => {
        const e = before.elements[p.el]
        return e.type === 'connector' && els.has(e.from) && els.has(e.to)
      })
      for (const p of [...source.filter((q) => els.has(q.el)), ...joined]) {
        const e = before.elements[p.el]
        const id = els.get(p.el) ?? newId()
        d.elements[id] = e.type === 'connector' ? { ...e, id, from: els.get(e.from)!, to: els.get(e.to)! } : ({ ...e, id } as Element)
        const q: Placement = { ...p, id: newId(), el: id, x: p.x + (c.dx ?? 28), y: p.y + (c.dy ?? 28) }
        delete q.locked
        if (p.group) {
          if (!groups.has(p.group)) groups.set(p.group, newId())
          q.group = groups.get(p.group)
        }
        s.items.push(q)
        if (e.type !== 'connector') made.push(q.id)
      }
      return made
    }
    case 'ELEMENT_GROUP': case 'ELEMENT_UNGROUP': {
      const s = surfaceOf(d, c.surface), ids = new Set(c.ids), group = newId()
      for (const p of s.items) if (ids.has(p.id)) { if (c.type === 'ELEMENT_GROUP') p.group = group; else delete p.group }
      return
    }
    case 'ELEMENT_REORDER': {
      const s = surfaceOf(d, c.surface), ids = new Set(c.ids)
      const mine = s.items.filter((p) => ids.has(p.id)), rest = s.items.filter((p) => !ids.has(p.id))
      if (c.to === 'front') s.items = [...rest, ...mine]
      else if (c.to === 'back') s.items = [...mine, ...rest]
      else {
        // step over the nearest neighbour that touches, so one press makes a visible difference
        const at = s.items.map((p, i) => (ids.has(p.id) ? i : -1)).filter((i) => i >= 0)
        const box = union(mine.map(outline))
        if (!at.length || !box) return
        const touches = (p: Placement) => { const o = outline(p); return before.elements[p.el].type !== 'connector' && !(o.x > box.x + box.w || o.x + o.w < box.x || o.y > box.y + box.h || o.y + o.h < box.y) }
        if (c.to === 'up') {
          const top = Math.max(...at)
          const over = s.items.findIndex((p, i) => i > top && touches(p))
          const mark = s.items[over < 0 ? Math.min(top + 1, s.items.length - 1) : over]
          const i = rest.indexOf(mark)
          rest.splice(i < 0 ? rest.length : i + 1, 0, ...mine)
        } else {
          const low = Math.min(...at)
          let under = -1
          s.items.forEach((p, i) => { if (i < low && touches(p)) under = i })
          const mark = s.items[under < 0 ? Math.max(low - 1, 0) : under]
          const i = rest.indexOf(mark)
          rest.splice(Math.max(i, 0), 0, ...mine)
        }
        s.items = rest
      }
      return
    }
    case 'ELEMENT_LOCK': {
      const s = surfaceOf(d, c.surface), ids = new Set(c.ids)
      for (const p of s.items) if (ids.has(p.id)) { if (c.locked) p.locked = true; else delete p.locked }
      return
    }
    case 'TEXT_UPDATE': {
      const e = d.elements[c.element]
      if (e?.type !== 'text' && e?.type !== 'note') return
      e.runs = c.runs
      setHeights(d, c.heights)
      return
    }
    case 'STYLE_UPDATE': {
      for (const id of c.elements) {
        const e = d.elements[id] as Record<string, unknown> | undefined
        if (!e) continue
        for (const [k, v] of Object.entries(c.patch)) { if (v === undefined) delete e[k]; else e[k] = v }
      }
      setHeights(d, c.heights)
      return
    }
    case 'IMAGE_REPLACE': {
      const e = d.elements[c.element]
      if (e?.type !== 'image') return
      Object.assign(e, { asset: c.asset, alt: c.alt, zoom: 1, fx: 0.5, fy: 0.5 })
      return
    }
    case 'CROP_UPDATE': {
      const e = d.elements[c.element]
      if (e?.type === 'image') Object.assign(e, { zoom: c.zoom, fx: c.fx, fy: c.fy })
      return
    }
    case 'FRAME_CREATE': {
      const f: PrintFrame = { ...c.frame, items: [] }
      if (c.from !== 'empty') {
        const chosen = c.from === 'board' ? before.board.items : before.board.items.filter((p) => c.from.includes(p.id))
        // a page never shows itself or other pages
        const items = chosen.filter((p) => before.elements[p.el].type !== 'page')
        const joined = c.from === 'board' ? [] : connectorsBetween(before, new Set(items.map((p) => p.el))).filter((p) => !items.includes(p))
        f.items = fitOnPage(before, [...items, ...joined], f)
      }
      d.frames.push(f)
      return []
    }
    case 'FRAME_UPDATE': {
      const f = d.frames.find((q) => q.id === c.frame)
      if (f) Object.assign(f, c.patch)
      return
    }
    case 'FRAME_DUPLICATE': {
      const f = before.frames.find((q) => q.id === c.frame)
      if (!f) return
      d.frames.splice(before.frames.indexOf(f) + 1, 0, { ...f, id: newId(), name: `${f.name} copy`, items: f.items.map((p) => ({ ...p, id: newId() })) })
      return []
    }
    case 'FRAME_DELETE': {
      d.frames = d.frames.filter((f) => f.id !== c.frame)
      for (const e of Object.values(d.elements)) if (e.type === 'page' && e.frame === c.frame) d.board.items = d.board.items.filter((p) => p.el !== e.id)
      tidy(d, d.board)
      return []
    }
    case 'SURFACE_UPDATE': {
      const s = surfaceOf(d, c.surface)
      Object.assign(s.bg, c.bg)
      if ('color2' in c.bg && !c.bg.color2) delete s.bg.color2
      return
    }
    case 'STYLE_APPLY': {
      const st = STYLES[c.style]
      d.style = c.style
      if (c.style === 'own') return
      d.board.bg.color = st.bg
      delete d.board.bg.color2
      d.note = st.note
      if (c.restyle) for (const e of Object.values(d.elements)) restyle(e, c.style)
      setHeights(d, c.heights)
      return
    }
    case 'PROJECT_UPDATE': Object.assign(d, c.patch)
  }
}

/** Changes the look of an element that is already there to a board style. */
export function restyle(e: Draft<Element>, style: StyleId) {
  const st = STYLES[style], h = st.heading
  if (e.type === 'text') {
    if (e.role === 'heading') Object.assign(e, { font: h.font, weight: h.weight, italic: h.italic, color: h.color, lh: h.lh, ls: h.ls })
    else if (e.role === 'subheading' || e.role === 'affirmation') e.color = st.accent
    else { e.color = st.body.color; if (e.role !== 'quote') e.font = st.body.font }
  } else if (e.type === 'note') Object.assign(e, { paper: st.note, color: '#14223B', font: st.body.font })
  else if (e.type === 'image') Object.assign(e, { grey: st.grey, frame: e.frame === 'circle' || e.frame === 'arch' ? e.frame : st.frame, tape: st.tape, shadow: st.shadow })
}

export function execute(project: Project, command: Command): Result {
  let select: Id[] | undefined
  const [next, patches, inverse] = produceWithPatches(project, (d) => { select = run(d, project, command) })
  return { project: next, patches, inverse, select }
}

export const replay = (project: Project, patches: Patch[]): Project => applyPatches(project, patches)

/** Print frames that also show any of these board placements. */
export function framesShowing(project: Project, ids: Id[]): PrintFrame[] {
  const els = new Set(project.board.items.filter((p) => ids.includes(p.id)).map((p) => p.el))
  return project.frames.filter((f) => f.items.some((p) => els.has(p.el)))
}

/** Every photo a project needs. */
export function assetsOf(project: Project): Id[] {
  const ids = new Set<Id>()
  for (const e of Object.values(project.elements)) if (e.type === 'image') ids.add(e.asset)
  return [...ids]
}

export { placed, isFrame }
