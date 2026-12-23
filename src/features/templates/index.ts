import { newId } from '@/lib/id'
import { createFrame, createProject, place } from '@/features/document/create'
import type { Element, Id, PaperPreset, Placement, Project, StyleId } from '@/features/document/types'
import { hasText } from '@/features/document/types'
import { facesNeeded, textHeight } from '@/features/scene/compose'
import { forgetMeasurements, measurer } from '@/features/scene/canvas'
import { loadFaces } from '@/features/scene/fonts'
import raw from './data.json'

type Spot = { el: number | string; x: number; y: number; w: number; h: number; r: number; s: number }
type Data = {
  templates: { id: string; name: string; style: StyleId; bg: string; size: [number, number]; elements: Omit<Element, 'id'>[]; items: Spot[] }[]
  example: { elements: Record<string, Omit<Element, 'id'>>; board: Spot[]; frames: { name: string; preset: PaperPreset; width: number; height: number; bg: string; items: Spot[] }[] }
}
const data = raw as unknown as Data

export { TEMPLATES } from './list'

/** Text boxes get their real height once the fonts are known. */
async function settle(p: Project): Promise<Project> {
  if (await loadFaces(facesNeeded(p))) forgetMeasurements()
  for (const s of [p.board, ...p.frames]) for (const i of s.items) { const e = p.elements[i.el]; if (e.type === 'text') i.h = textHeight(e, i.w, i.s, measurer); else if (hasText(e)) i.h = Math.max(i.h, textHeight(e, i.w, i.s, measurer)) }
  return p
}
const put = (i: Spot, el: Id): Placement => place(el, i.x, i.y, i.w, i.h, { r: i.r, s: i.s })

export async function fromTemplate(id: string, name: string, style?: StyleId, color?: string): Promise<Project> {
  const t = data.templates.find((x) => x.id === id)!
  const p = createProject(name, style ?? t.style, color ?? t.bg)
  const ids = t.elements.map((e) => { const el = { ...structuredClone(e), id: newId() } as Element; p.elements[el.id] = el; return el.id })
  p.board.items = t.items.map((i) => put(i, ids[i.el as number]))
  return settle(p)
}

/** The board from the landing page, with its three print frames. */
export async function exampleBoard(): Promise<Project> {
  const p = createProject('2027', 'own', '#EDF2F4'), ids: Record<string, Id> = {}
  for (const [k, e] of Object.entries(data.example.elements)) { const el = { ...structuredClone(e), id: newId() } as Element; ids[k] = el.id; p.elements[el.id] = el }
  p.board.items = data.example.board.map((i) => put(i, ids[i.el]))
  p.frames = data.example.frames.map((f) => ({ ...createFrame(f.name, f.preset, f.width, f.height, f.bg), items: f.items.map((i) => put(i, ids[i.el])) }))
  return settle(p)
}
