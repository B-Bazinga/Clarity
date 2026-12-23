import { create } from 'zustand'
import { newId } from '@/lib/id'
import { execute, framesShowing, type Command, type Heights } from '@/features/document/commands'
import { emptyHistory, record, redo, undo, type History } from '@/features/document/history'
import { contentBox, getSurface, grow, isFrame, outline, pageBox, union } from '@/features/document/geometry'
import type { Box, Element, Id, Placement, PrintFrame, Project, Surface } from '@/features/document/types'
import { BOARD, hasText } from '@/features/document/types'
import { textHeight } from '@/features/scene/compose'
import { measurer } from '@/features/scene/canvas'

export type View = { x: number; y: number; s: number }
export type Panel = null | 'photos' | 'text' | 'notes' | 'shapes' | 'style'
export type Tool = 'move' | 'connect' | 'hand'
export type SaveState = 'saved' | 'saving' | 'waiting' | 'full' | 'error' | 'readonly'
export type Dialog = null | 'frame' | 'shortcuts' | 'full' | 'link' | 'rename' | 'swap'
export type Toast = { id: string; text: string; action?: { label: string; run: () => void }; bad?: boolean }
export type Insets = { l: number; t: number; r: number; b: number }

type State = {
  project: Project | null
  readOnly: boolean
  surface: Id
  selection: Id[]
  tool: Tool
  panel: Panel
  view: View
  views: Record<Id, View>
  size: { w: number; h: number }
  phone: boolean
  history: History
  save: SaveState
  editing: Id | null
  cropping: Id | null
  /** Phone: tapping adds to the selection. */
  multi: boolean
  /** Something is being dragged, so floating bars step aside. */
  busy: boolean
  dialog: Dialog
  toasts: Toast[]

  open(project: Project, readOnly: boolean): void
  run(command: Command, label: string, o?: { key?: string; select?: boolean }): Id[]
  undo(): void
  redo(): void
  select(ids: Id[]): void
  goTo(surface: Id): void
  setView(v: View): void
  fit(animate?: boolean): void
  zoomBy(k: number, at?: { x: number; y: number }): void
  set(patch: Partial<State>): void
  toast(text: string, o?: Partial<Toast>): void
  dismiss(id: string): void
}

export const ZOOM = { min: 0.04, max: 8 }
const LABEL_TIME = 6000

/** Room taken by the sheets that rest on the board. */
export function insets(s: Pick<State, 'phone' | 'panel' | 'selection' | 'surface'>): Insets {
  if (s.phone) return { l: 16, r: 16, t: 122, b: 122 }
  const page = s.surface !== BOARD
  return { l: s.panel ? 440 : page ? 340 : 110, r: s.selection.length || page ? 322 : 24, t: 92, b: 94 }
}

export function currentSurface(s: Pick<State, 'project' | 'surface'>): Surface | PrintFrame | null {
  return s.project ? getSurface(s.project, s.surface) ?? null : null
}

let glide = 0
let fitted: View | null = null
/** True while everything is still shown the way “Show everything” left it. */
export const isFitted = () => { const v = useEditor.getState().view; return !!fitted && Math.abs(v.s - fitted.s) < 1e-4 && Math.abs(v.x - fitted.x) < 1 && Math.abs(v.y - fitted.y) < 1 }

export const useEditor = create<State>((set, get) => ({
  project: null, readOnly: false, surface: BOARD, selection: [], tool: 'move', panel: null,
  view: { x: 0, y: 0, s: 1 }, views: {}, size: { w: 0, h: 0 }, phone: false, history: emptyHistory(),
  save: 'saved', editing: null, cropping: null, multi: false, busy: false, dialog: null, toasts: [],

  open(project, readOnly) {
    set({ project, readOnly, surface: BOARD, selection: [], tool: 'move', panel: null, views: {}, history: emptyHistory(), save: readOnly ? 'readonly' : 'saved', editing: null, cropping: null, multi: false, dialog: null, toasts: [] })
  },

  run(command, label, o = {}) {
    const { project, readOnly, history, surface } = get()
    if (!project || readOnly) return []
    const r = execute(project, command)
    if (!r.patches.length) return []
    const now = Date.now(), next = { ...r.project, updated: now }
    set({ project: next, history: record(history, { patches: r.patches, inverse: r.inverse, label, key: o.key, at: now }) })
    if (r.select && o.select !== false) get().select(r.select)
    if (!getSurface(next, surface)) get().goTo(BOARD)
    return r.select ?? []
  },
  undo() { travel(undo) },
  redo() { travel(redo) },

  select(ids) {
    const s = currentSurface(get())
    if (!s) return
    const real = new Set(s.items.map((p) => p.id)), next = [...new Set(ids)].filter((i) => real.has(i)), old = get().selection
    if (next.length === old.length && next.every((i, n) => old[n] === i)) return
    set({ selection: next, ...(next.length ? {} : { multi: false }) })
  },
  goTo(surface) {
    const { views, surface: from, view, project } = get()
    if (!project || !getSurface(project, surface)) return
    const saved = { ...views, [from]: view }
    set({ surface, selection: [], editing: null, cropping: null, multi: false, views: saved, tool: 'move', panel: null })
    if (saved[surface]) set({ view: saved[surface] }); else get().fit()
  },
  setView(v) { set({ view: { ...v, s: Math.min(ZOOM.max, Math.max(ZOOM.min, v.s)) } }) },
  fit(animate) {
    const st = get(), s = currentSurface(st)
    if (!s || !st.project || !st.size.w) return
    const box = isFrame(s) ? grow(pageBox(s), 24) : contentBox(st.project, s.items)
    const target = box ? fitView(box, st.size, insets(st), isFrame(s) ? 4 : 1.1) : { x: st.size.w / 2, y: st.size.h / 2, s: 1 }
    // a wide board would be tiny on a phone, so it opens at its top left corner instead
    if (st.phone && !animate && box && !isFrame(s) && target.s < 0.4) {
      const k = Math.min(0.48, (st.size.h - 122 - 122) / box.h, target.s * 2.2)
      if (k > target.s) { set({ view: { s: k, x: 14 - box.x * k, y: 122 - box.y * k } }); return }
    }
    fitted = target
    if (animate) glideTo(target); else set({ view: target })
  },
  zoomBy(k, at) {
    const { view, size } = get(), p = at ?? { x: size.w / 2, y: size.h / 2 }
    const s = Math.min(ZOOM.max, Math.max(ZOOM.min, view.s * k))
    set({ view: { s, x: p.x - ((p.x - view.x) * s) / view.s, y: p.y - ((p.y - view.y) * s) / view.s } })
  },
  set,
  toast(text, o) {
    const id = newId()
    set({ toasts: [...get().toasts.slice(-1), { id, text, ...o }] })
    setTimeout(() => get().dismiss(id), o?.action ? 9000 : LABEL_TIME)
  },
  dismiss(id) { set({ toasts: get().toasts.filter((t) => t.id !== id) }) },
}))

function travel(step: typeof undo) {
  const { project, history, readOnly, surface, selection } = useEditor.getState()
  if (!project || readOnly) return
  const r = step(project, history)
  if (!r) return
  const next = { ...r.project, updated: Date.now() }
  useEditor.setState({ project: next, history: r.history, editing: null, cropping: null })
  if (!getSurface(next, surface)) useEditor.getState().goTo(BOARD)
  else useEditor.getState().select(selection)
}

export function fitView(box: Box, size: { w: number; h: number }, i: Insets, max: number): View {
  const w = Math.max(80, size.w - i.l - i.r), h = Math.max(80, size.h - i.t - i.b)
  const s = Math.min(max, w / Math.max(box.w, 1), h / Math.max(box.h, 1))
  return { s, x: i.l + (w - box.w * s) / 2 - box.x * s, y: i.t + (h - box.h * s) / 2 - box.y * s }
}

export function glideTo(to: View) {
  cancelAnimationFrame(glide)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { useEditor.setState({ view: to }); return }
  const from = useEditor.getState().view, start = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / 260), e = 1 - (1 - t) ** 3, s = from.s * (to.s / from.s) ** e
    useEditor.setState({ view: { s, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e } })
    if (t < 1) glide = requestAnimationFrame(tick)
  }
  glide = requestAnimationFrame(tick)
}

// ---- helpers used by panels, keys and the canvas

export const ed = () => useEditor.getState()

export function selected(): { placement: Placement; element: Element }[] {
  const { project, selection } = ed(), s = currentSurface(ed())
  if (!project || !s) return []
  const ids = new Set(selection)
  return s.items.filter((p) => ids.has(p.id)).map((placement) => ({ placement, element: project.elements[placement.el] }))
}

/** The heights of every box that shows this text, on the board and on pages. */
export function heightsFor(project: Project, e: Element): Heights {
  const out: Heights = {}
  if (!hasText(e)) return out
  for (const s of [project.board, ...project.frames]) for (const p of s.items) if (p.el === e.id) {
    const h = textHeight(e, p.w, p.s, measurer)
    out[p.id] = e.type === 'note' ? Math.max(p.h, h) : h
  }
  return out
}

/** Changes how elements look, and refits text boxes that need it. */
export function restyleElements(ids: Id[], patch: Extract<Command, { type: 'STYLE_UPDATE' }>['patch'], label = 'Change look', key?: string) {
  const { project, run } = ed()
  if (!project || !ids.length) return
  let heights: Heights = {}
  for (const id of ids) {
    const e = project.elements[id]
    if (hasText(e)) heights = { ...heights, ...heightsFor(project, { ...e, ...patch } as Element) }
  }
  run({ type: 'STYLE_UPDATE', elements: ids, patch, heights }, label, { key: key ? `${key}:${ids.join()}` : undefined })
}

/** The middle of what can be seen, in board units. */
export function viewCenter(): { x: number; y: number } {
  const st = ed(), i = insets(st), { view, size } = st
  return { x: ((i.l + size.w - i.r) / 2 - view.x) / view.s, y: ((i.t + size.h - i.b) / 2 - view.y) / view.s }
}

/** Moves the board when what was just selected is hidden behind a side panel. */
export function uncover() {
  const st = ed(), b = selectionBox(), i = insets(st), { view: v, size } = st
  if (!b || st.busy || st.editing || st.cropping) return
  // how far one side has to move, without pushing the other side out
  const shift = (from: number, long: number, low: number, high: number) => { const to = from + long; return to > high ? Math.min(0, Math.max(high - to, low - from)) : from < low ? Math.max(0, Math.min(low - from, high - to)) : 0 }
  const dx = shift(b.x * v.s + v.x, b.w * v.s, i.l - (st.phone ? 4 : 20), size.w - i.r + 4)
  const dy = st.phone ? shift(b.y * v.s + v.y, b.h * v.s, 72, size.h - i.b) : 0
  if (dx || dy) glideTo({ ...v, x: v.x + dx, y: v.y + dy })
}

export function selectionBox(): Box | null {
  return union(selected().filter((s) => s.element.type !== 'connector').map((s) => outline(s.placement)))
}

/** Adds everything in the same group. */
export function withGroups(items: Placement[], ids: Id[]): Id[] {
  const chosen = new Set(ids), groups = new Set(items.filter((p) => chosen.has(p.id) && p.group).map((p) => p.group))
  return items.filter((p) => chosen.has(p.id) || (p.group && groups.has(p.group))).map((p) => p.id)
}

export function removeSelection() {
  const st = ed(), ids = st.selection
  if (!ids.length || !st.project) return
  const pages = st.surface === BOARD ? framesShowing(st.project, ids) : []
  const locked = selected().filter((s) => s.placement.locked).length
  const els = new Set(selected().filter((s) => !s.placement.locked).map((s) => s.placement.el))
  if (locked === ids.length) { st.toast(ids.length === 1 ? 'This is locked. Unlock it first.' : 'These are locked. Unlock them first.'); return }
  st.run({ type: 'ELEMENT_DELETE', surface: st.surface, ids }, 'Delete')
  if (pages.length) {
    const names = pages.length === 1 ? pages[0].name : `${pages.length} print frames`
    st.toast(`Taken off the board. Still on ${names}.`, {
      action: { label: 'Remove there too', run: () => { for (const f of pages) { const now = ed().project?.frames.find((q) => q.id === f.id); if (now) ed().run({ type: 'ELEMENT_DELETE', surface: f.id, ids: now.items.filter((p) => els.has(p.el)).map((p) => p.id) }, 'Delete', { select: false }) } } },
    })
  }
}
