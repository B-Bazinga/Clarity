import { newId } from '@/lib/id'
import { STYLES, readable } from './styles'
import type { Element, Id, ImageElement, NoteElement, PaperPreset, Placement, PrintFrame, Project, Run, StyleId, TextElement, TextRole } from './types'
import { BOARD, SCHEMA_VERSION } from './types'

export function createProject(name: string, style: StyleId = 'own', color?: string): Project {
  const now = Date.now()
  return {
    v: SCHEMA_VERSION, id: newId(), name, created: now, updated: now, style,
    note: STYLES[style].note, snap: true, guides: true, elements: {},
    board: { id: BOARD, bg: { color: color ?? STYLES[style].bg, pattern: 'plain' }, items: [] },
    frames: [],
  }
}

export function place(el: Id, x: number, y: number, w: number, h: number, more: Partial<Placement> = {}): Placement {
  return { id: newId(), el, x, y, w, h, r: 0, s: 1, ...more }
}

export const plain = (runs: Run[]) => runs.map((r) => r.t).join('')

/** The text presets. `w` is a comfortable starting width. */
export function createText(role: TextRole, style: StyleId, text?: string, light = false): { el: TextElement; w: number } {
  const st = STYLES[style], h = st.heading
  const body = light ? '#FFFFFF' : st.body.color
  const base: TextElement = {
    id: newId(), type: 'text', role, runs: [{ t: '' }], font: st.body.font, size: 24, weight: 400,
    color: body, align: 'left', ls: 0, lh: 1.4,
  }
  const t = (d: string) => [{ t: text ?? d }]
  const head = light ? '#FFFFFF' : h.color
  switch (role) {
    case 'heading': return { el: { ...base, runs: t('Headline'), font: h.font, size: h.size, weight: h.weight, italic: h.italic, color: head, lh: h.lh, ls: h.ls }, w: 620 }
    case 'subheading': return { el: { ...base, runs: t('Subheading'), font: h.font === 'anton' ? 'worksans' : h.font, size: 48, weight: h.font === 'reenie' ? 400 : 600, color: head, lh: 1.05, ls: h.font === 'reenie' ? 0 : -0.02 }, w: 460 }
    case 'quote': return { el: { ...base, runs: t('Small steps, taken often.'), font: 'garamond', size: 60, italic: true, lh: 1, ls: 0 }, w: 380 }
    case 'affirmation': return { el: { ...base, runs: t('I am allowed to take my time'), font: 'reenie', size: 62, color: light ? '#FFFFFF' : st.accent, lh: 0.88 }, w: 460 }
    case 'label': return { el: { ...base, runs: t('Label'), size: 18, weight: 600, lh: 1.3 }, w: 240 }
    case 'date': return { el: { ...base, runs: t('1 January 2027'), font: 'playfair', size: 34, lh: 1.1 }, w: 340 }
    case 'milestone': return { el: { ...base, runs: text ? [{ t: text }] : [{ t: 'Mar\t', b: true }, { t: 'first 5K\n' }, { t: 'Jun\t', b: true }, { t: 'the sea\n' }, { t: 'Sep\t', b: true }, { t: '10K, slowly' }], size: 22, lh: 1.75 }, w: 330 }
    default: return { el: { ...base, runs: t('A few plain words about what this is and why it matters.') }, w: 420 }
  }
}

export function createNote(style: StyleId, paper: string, runs: Run[] = [{ t: '' }]): NoteElement {
  return { id: newId(), type: 'note', runs, font: STYLES[style].body.font, size: 22, weight: 400, color: readable(paper), align: 'left', ls: 0, lh: 1.32, paper, shadow: true }
}

export function createImage(asset: Id, style: StyleId, alt?: string): ImageElement {
  const st = STYLES[style]
  return { id: newId(), type: 'image', asset, zoom: 1, fx: 0.5, fy: 0.5, frame: st.frame, tape: st.tape, shadow: st.shadow, grey: st.grey, caption: '', alt }
}

/** Size of a new photo: about 380 units on its long side, with room for the frame. */
export function imageSize(w: number, h: number, frame: ImageElement['frame'], long = 380): { w: number; h: number } {
  const k = long / Math.max(w, h)
  if (frame === 'circle') return { w: long * 0.8, h: long * 0.8 }
  const iw = Math.max(60, w * k), ih = Math.max(60, h * k)
  // a polaroid adds 4.5 % of its width on each side and 17 % at the bottom
  if (frame === 'polaroid') return { w: iw, h: ih * 0.91 + iw * 0.215 }
  return { w: iw, h: ih }
}

export const PAPER: Record<Exclude<PaperPreset, 'custom'>, { name: string; w: number; h: number; label: string }> = {
  A4: { name: 'A4', w: 210, h: 297, label: '210 × 297 mm' },
  A3: { name: 'A3', w: 297, h: 420, label: '297 × 420 mm' },
  square: { name: 'Square', w: 304.8, h: 304.8, label: '12 × 12 in' },
}

export function createFrame(name: string, preset: PaperPreset, width: number, height: number, color = '#FCFBF7'): PrintFrame {
  return { id: newId(), name, preset, width, height, margin: 10, bleed: 3, showSafe: true, bg: { color, pattern: 'plain' }, items: [] }
}

/** "A3", "12 × 12 in" or the plain size. */
export function paperName(f: PrintFrame): string {
  if (f.preset === 'square') return '12 × 12 in'
  if (f.preset !== 'custom') return f.preset
  return `${+f.width.toFixed(1)} × ${+f.height.toFixed(1)} mm`
}

export function describe(e: Element, assetName?: string): string {
  switch (e.type) {
    case 'image': return e.caption || e.alt || assetName || 'Photo'
    case 'text': case 'note': return plain(e.runs).replace(/\s+/g, ' ').trim().slice(0, 60) || (e.type === 'note' ? 'Empty note' : 'Empty text')
    case 'link': return e.title || e.url
    case 'shape': return 'Shape'
    case 'line': return 'Line'
    case 'sticker': return 'Sticker'
    case 'tape': return 'Washi tape'
    case 'paper': return 'Paper'
    case 'palette': return 'Colours'
    case 'connector': return 'Connection'
    case 'page': return 'Print frame'
  }
}
