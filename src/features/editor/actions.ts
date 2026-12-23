// What buttons, menus, keys and drops do. One place, so they all behave the same.
import { newId } from '@/lib/id'
import { createImage, createNote, createText, imageSize, place } from '@/features/document/create'
import { fitOnPage } from '@/features/document/commands'
import { outline, pageBox, union, isFrame, center } from '@/features/document/geometry'
import { STYLES, readable } from '@/features/document/styles'
import type { Element, Id, Placement, Run, TextRole } from '@/features/document/types'
import { BOARD, hasText } from '@/features/document/types'
import { measurer } from '@/features/scene/canvas'
import { textHeight } from '@/features/scene/compose'
import { layoutText } from '@/features/scene/text'
import { addPhoto, assetInfo, type AssetInfo } from '@/features/storage/assets'
import { isFull, message, PlainError } from '@/features/storage/errors'
import { currentSurface, ed, selected, viewCenter } from './store'

type Spot = { x: number; y: number }

/** On a page, new things are sized for the page rather than for the endless board. */
function pageScale(): number {
  const s = currentSurface(ed())
  return isFrame(s) ? Math.min(1.6, Math.max(0.35, Math.min(pageBox(s).w, pageBox(s).h) / 1188)) : 1
}

export function addElement(el: Element, w: number, h: number, at?: Spot, more: Partial<Placement> = {}): Id | null {
  const c = at ?? spread(viewCenter()), k = pageScale()
  const p = place(el.id, c.x - (w * k) / 2, c.y - (h * k) / 2, w * k, h * k, { s: k, ...more })
  return ed().run({ type: 'ELEMENT_ADD', surface: ed().surface, items: [{ el, at: p }] }, 'Add')[0] ?? null
}

/** Steps aside when something was just put in exactly this spot. */
function spread(c: Spot): Spot {
  const items = currentSurface(ed())?.items ?? []
  let { x, y } = c
  while (items.some((p) => Math.abs(p.x + p.w / 2 - x) < 6 && Math.abs(p.y + p.h / 2 - y) < 6)) { x += 26; y += 26 }
  return { x, y }
}

export function addText(role: TextRole, at?: Spot, o: { edit?: boolean; text?: string } = {}) {
  const { project, surface } = ed()
  if (!project) return
  const bg = currentSurface(ed())!.bg.color
  const { el, w } = createText(role, project.style, o.text, readable(bg) === '#FFFFFF')
  const natural = layoutText(el, 1e6, 1, measurer).width
  const width = o.text === '' ? w : Math.max(120, Math.min(w, natural * 1.06 + 8)) // empty text gets room to write in
  const id = addElement(el, width, textHeight(el, width, 1, measurer), at)
  if (o.edit && id && ed().surface === surface) ed().set({ editing: id, panel: ed().phone ? null : ed().panel })
}

export function addNote(paper?: string, at?: Spot, runs?: Run[], edit = false) {
  const { project } = ed()
  if (!project) return
  const color = paper ?? project.note, n = createNote(project.style, color, runs)
  const id = addElement(n, 220, 200, at)
  if (paper && paper !== project.note) ed().run({ type: 'PROJECT_UPDATE', patch: { note: paper } }, 'Note colour', { select: false })
  if (id) ed().select([id])
  if (edit && id) ed().set({ editing: id })
}

export function addPicture(a: Pick<AssetInfo, 'id' | 'w' | 'h' | 'name'>, at?: Spot): Id | null {
  const { project } = ed()
  if (!project) return null
  const el = createImage(a.id, project.style, a.name), size = imageSize(a.w, a.h, el.frame)
  return addElement(el, size.w, size.h, at)
}

/** Stores the files and puts them on the surface, side by side. */
export async function addFiles(files: File[], at?: Spot): Promise<Id[]> {
  const st = ed()
  if (st.readOnly || !files.length) return []
  const ids: Id[] = [], origin = at ?? viewCenter(), wrong: string[] = []
  let full = false
  for (const [i, f] of files.entries()) {
    let a: AssetInfo
    try { a = await addPhoto(f, f.name || 'Pasted picture') } catch (e) {
      const kept = (e as { asset?: AssetInfo }).asset
      if (!kept) { wrong.push(e instanceof PlainError ? e.message : message(e, `${f.name} could not be opened.`)); continue }
      a = kept
      full ||= isFull(e)
    }
    const n = files.length, cols = Math.ceil(Math.sqrt(n)), k = pageScale()
    const spot = n === 1 ? at : { x: origin.x + ((i % cols) - (cols - 1) / 2) * 400 * k, y: origin.y + (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * 340 * k }
    const id = addPicture(a, spot)
    if (id) ids.push(id)
  }
  if (ids.length > 1) ed().select(ids)
  if (wrong.length) ed().toast(wrong.length === 1 ? wrong[0] : `${wrong.length} files could not be opened. ${wrong[0]}`, { bad: true })
  if (full) ed().set({ save: 'full', dialog: 'full' })
  return ids
}

export async function swapPhoto(element: Id, asset: Id) {
  const info = await assetInfo(asset)
  ed().run({ type: 'IMAGE_REPLACE', element, asset, alt: info?.name }, 'Swap photo')
}

export function duplicate(dx?: number, dy?: number) {
  const { surface, selection, run } = ed()
  if (selection.length) run({ type: 'ELEMENT_DUPLICATE', surface, ids: selection, dx, dy }, 'Duplicate')
}
export function group() { const { surface, selection, run } = ed(); if (selection.length > 1) run({ type: 'ELEMENT_GROUP', surface, ids: selection }, 'Group') }
export function ungroup() { const { surface, selection, run } = ed(); run({ type: 'ELEMENT_UNGROUP', surface, ids: selection }, 'Ungroup') }
export function reorder(to: 'front' | 'back' | 'up' | 'down') { const { surface, selection, run } = ed(); if (selection.length) run({ type: 'ELEMENT_REORDER', surface, ids: selection, to }, 'Change order') }
export function toggleLock() {
  const s = selected(), { surface, run } = ed()
  if (s.length) run({ type: 'ELEMENT_LOCK', surface, ids: s.map((x) => x.placement.id), locked: !s.every((x) => x.placement.locked) }, 'Lock')
}
export function nudge(dx: number, dy: number) {
  const s = selected(), { surface, run } = ed()
  run({ type: 'ELEMENT_MOVE', surface, boxes: s.map(({ placement: p }) => ({ id: p.id, x: p.x + dx, y: p.y + dy })) }, 'Move', { key: `nudge:${s.map((x) => x.placement.id).join()}` })
}
export function flip(axis: 'flipX' | 'flipY') {
  for (const { element: e } of selected()) if (e.type === 'image') ed().run({ type: 'STYLE_UPDATE', elements: [e.id], patch: { [axis]: !e[axis] } }, 'Flip')
}

export type AlignTo = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export function align(to: AlignTo) {
  const s = selected().filter((x) => x.element.type !== 'connector' && !x.placement.locked), surface = currentSurface(ed())
  const boxes = s.map((x) => outline(x.placement))
  const area = s.length > 1 ? union(boxes) : isFrame(surface ?? undefined) ? pageBox(surface as Parameters<typeof pageBox>[0]) : null
  if (!area) return
  ed().run({
    type: 'ELEMENT_MOVE', surface: ed().surface, boxes: s.map(({ placement: p }, i) => {
      const b = boxes[i]
      const x = to === 'left' ? area.x : to === 'right' ? area.x + area.w - b.w : area.x + (area.w - b.w) / 2
      const y = to === 'top' ? area.y : to === 'bottom' ? area.y + area.h - b.h : area.y + (area.h - b.h) / 2
      return ['left', 'center', 'right'].includes(to) ? { id: p.id, x: p.x + x - b.x } : { id: p.id, y: p.y + y - b.y }
    }),
  }, 'Align')
}
export function distribute(axis: 'x' | 'y') {
  const s = selected().filter((x) => x.element.type !== 'connector' && !x.placement.locked)
  if (s.length < 3) return
  const side = axis === 'x' ? 'w' : 'h', list = s.map(({ placement }) => ({ p: placement, b: outline(placement) })).sort((a, b) => a.b[axis] + a.b[side] / 2 - b.b[axis] - b.b[side] / 2)
  const first = list[0].b[axis], last = list[list.length - 1].b, room = last[axis] + last[side] - first
  const gap = (room - list.reduce((t, i) => t + i.b[side], 0)) / (list.length - 1)
  let at = first
  ed().run({ type: 'ELEMENT_MOVE', surface: ed().surface, boxes: list.map(({ p, b }) => { const d = at - b[axis]; at += b[side] + gap; return { id: p.id, [axis]: p[axis] + d } }) }, 'Space evenly')
}

/** Puts things from the board onto the open page. Big ones are made to fit. */
export function placeOnPage(boardIds: Id[], at?: Spot) {
  const { project, surface } = ed(), f = project?.frames.find((q) => q.id === surface)
  if (!project || !f) return
  const items = project.board.items.filter((p) => boardIds.includes(p.id) && !f.items.some((q) => q.el === p.el))
  const page = pageBox(f), box = union(items.map(outline))
  if (!box) return
  const k = Math.min(1, (page.w * 0.6) / box.w, (page.h * 0.6) / box.h), c = at ?? center(page), m = center(box)
  const made = items.map((p): Placement => ({ ...p, id: newId(), locked: undefined, group: undefined, w: p.w * k, h: p.h * k, s: p.s * k, x: c.x + (p.x - m.x) * k, y: c.y + (p.y - m.y) * k }))
  ed().run({ type: 'ELEMENT_PLACE', surface, items: made }, 'Add to the page')
}
export function fillPage() {
  const { project, surface, run } = ed(), f = project?.frames.find((q) => q.id === surface)
  if (!project || !f) return
  run({ type: 'ELEMENT_PLACE', surface, items: fitOnPage(project, project.board.items.filter((p) => project.elements[p.el].type !== 'page' && !f.items.some((q) => q.el === p.el)), f) }, 'Add everything')
}

export function setConnector(from: Id, to: Id) {
  const { project, surface, run } = ed(), s = currentSurface(ed())
  if (!project || !s) return
  const a = s.items.find((p) => p.id === from)!, b = s.items.find((p) => p.id === to)!
  if (a.el === b.el) return
  if (Object.values(project.elements).some((e) => e.type === 'connector' && ((e.from === a.el && e.to === b.el) || (e.from === b.el && e.to === a.el)) && s.items.some((p) => p.el === e.id))) { ed().toast('These two are already joined.'); return }
  const stroke = readable(s.bg.color) === '#FFFFFF' ? '#FFFFFF' : STYLES[project.style].heading.color
  run({ type: 'ELEMENT_ADD', surface, items: [{ el: { id: newId(), type: 'connector', from: a.el, to: b.el, stroke, strokeW: 4, end: true } }] }, 'Connect')
}

// ---- copy and paste, within this tab and between boards
type Clip = { v: 1; items: { el: Element; at: Placement }[] }
const MARK = 'clarity-clip:'

export function copyData(): string | null {
  const s = selected().filter((x) => x.element.type !== 'page')
  if (!s.length) return null
  const clip: Clip = { v: 1, items: s.map((x) => ({ el: x.element, at: x.placement })) }
  return MARK + JSON.stringify(clip)
}
export function plainText(): string { return selected().map((x) => (hasText(x.element) ? x.element.runs.map((r) => r.t).join('') : x.element.type === 'link' ? x.element.url : '')).filter(Boolean).join('\n\n') }

export function pasteData(data: string, at?: Spot): boolean {
  if (!data.startsWith(MARK)) return false
  let clip: Clip
  try { clip = JSON.parse(data.slice(MARK.length)) } catch { return false }
  const map = new Map<Id, Id>(clip.items.map((i) => [i.el.id, newId()])), groups = new Map<Id, Id>()
  const box = union(clip.items.filter((i) => i.el.type !== 'connector').map((i) => outline(i.at)))
  if (!box) return false
  const c = spread(at ?? viewCenter()), m = center(box)
  const items = clip.items.flatMap(({ el, at: p }) => {
    if (el.type === 'connector' && (!map.has(el.from) || !map.has(el.to))) return []
    const id = map.get(el.id)!, copy = { ...el, id } as Element
    if (copy.type === 'connector') { copy.from = map.get(copy.from)!; copy.to = map.get(copy.to)! }
    if (p.group && !groups.has(p.group)) groups.set(p.group, newId())
    return [{ el: copy, at: { ...p, id: newId(), el: id, locked: undefined, group: p.group && groups.get(p.group), x: p.x - m.x + c.x, y: p.y - m.y + c.y } }]
  })
  ed().run({ type: 'ELEMENT_ADD', surface: ed().surface, items }, 'Paste')
  return true
}

export function pasteWords(text: string, at?: Spot) {
  const t = text.trim()
  if (!t) return
  if (/^https?:\/\/\S+$/i.test(t)) addLink(t, '', at)
  else addText(t.length < 40 && !t.includes('\n') ? 'subheading' : 'paragraph', at, { text: t.slice(0, 8000) })
}
export function addLink(url: string, title: string, at?: Spot) {
  addElement({ id: newId(), type: 'link', url, title }, 330, 78, at)
}

/** Shows a page of the board on the board itself. */
export function addPageCard(frame: Id) {
  const { project } = ed(), f = project?.frames.find((q) => q.id === frame)
  if (!f) return
  if (ed().surface !== BOARD) ed().goTo(BOARD)
  const k = 300 / Math.max(f.width, f.height)
  addElement({ id: newId(), type: 'page', frame }, f.width * k, f.height * k)
}
