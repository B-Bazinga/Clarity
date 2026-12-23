import type { Measurer } from '@/features/scene/text'
import { createImage, createNote, createProject, createText, place } from '@/features/document/create'
import { execute, type Command } from '@/features/document/commands'
import type { Project } from '@/features/document/types'

/** Every letter is half as wide as it is tall. */
export const fake: Measurer = { width: (t, _f, size) => t.length * size * 0.5, metrics: () => ({ up: 0.8, down: 0.2 }) }

export const go = (p: Project, ...cs: Command[]) => cs.reduce((q, c) => execute(q, c).project, p)

/** A photo, a note joined to it, and a line of text. */
export function sample() {
  const photo = createImage('art:sea', 'own'), note = createNote('own', '#FBE08A', [{ t: 'Save 6,000' }]), { el: text } = createText('heading', 'own', '2027')
  const a = place(photo.id, 0, 0, 400, 300), b = place(note.id, 600, 40, 200, 180), c = place(text.id, 0, 400, 500, 130)
  const line = { id: 'join', type: 'connector' as const, from: note.id, to: photo.id, stroke: '#14223B', strokeW: 4, end: true }
  const project = go(createProject('Test'), { type: 'ELEMENT_ADD', surface: 'board', items: [{ el: photo, at: a }, { el: note, at: b }, { el: text, at: c }, { el: line }] })
  return { project, photo, note, text, a, b, c }
}
