'use client'
import { Link2, Palette, Plus, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { newId } from '@/lib/id'
import type { Element, LineStyle, PaperKind, ShapeKind, StyleId, TapePattern, TextRole } from '@/features/document/types'
import { BOARD } from '@/features/document/types'
import { createText } from '@/features/document/create'
import { BOARD_COLORS, NOTE_COLORS, STYLES, STYLE_ORDER, readable } from '@/features/document/styles'
import { composeElement, type Op } from '@/features/scene/compose'
import { CUTOUTS, DOODLES, STICKERS } from '@/features/scene/library'
import { measurer } from '@/features/scene/canvas'
import { FONTS, allFaces, face, family, loadFaces } from '@/features/scene/fonts'
import { addElement, addNote, addText } from '@/features/editor/actions'
import { ed, heightsFor, useEditor, type Panel } from '@/features/editor/store'
import { restyle } from '@/features/document/commands'
import { Button, Segments, Swatches, Toggle } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { Drawing } from './Drawing'
import { PhotosPanel } from './Photos'
import { useDragOut } from './dragout'

const Lab = ({ children, id }: { children: React.ReactNode; id?: string }) => <h3 id={id} className="lab mb-2.5 mt-5 first:mt-0">{children}</h3>

// ---- words and notes

const WORDS: { role: TextRole; label: string; sample: string; size: number; half?: boolean }[] = [
  { role: 'heading', label: 'Headline', sample: '2027', size: 40 },
  { role: 'quote', label: 'Quote', sample: 'Small steps, taken often.', size: 25 },
  { role: 'affirmation', label: 'Affirmation', sample: 'I am allowed to take my time', size: 29 },
  { role: 'subheading', label: 'Subheading', sample: 'By the sea', size: 21, half: true },
  { role: 'date', label: 'Date', sample: '14 June', size: 20, half: true },
  { role: 'paragraph', label: 'Plain words', sample: 'A few lines', size: 16, half: true },
  { role: 'label', label: 'Label', sample: 'Body', size: 15, half: true },
  { role: 'milestone', label: 'Milestones', sample: 'Mar   first 5K', size: 16 },
]
export function WordsPanel({ after, start }: { after?(): void; start?: 'notes' }) {
  const style = useEditor((s) => s.project!.style), note = useEditor((s) => s.project!.note), notes = useRef<HTMLHeadingElement>(null)
  const text = useDragOut<TextRole>((r, at) => addText(r, at)), paper = useDragOut<string>((c, at) => addNote(c, at))
  useEffect(() => { void loadFaces(allFaces()) }, [])
  useEffect(() => { if (start === 'notes') notes.current?.scrollIntoView({ block: 'start' }) }, [start])
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5">
        {WORDS.map((w) => {
          const { el } = createText(w.role, style), f = face(el, el.runs[0])
          return (
            <button key={w.role} type="button" className={cx('tile !block min-w-0 overflow-hidden px-3 pb-2.5 pt-2 text-left', !w.half && 'col-span-2')} {...text(w.role)} onClick={() => { addText(w.role, undefined, { edit: !!after }); after?.() }}>
              <span className="block text-[12px] text-soft">{w.label}</span>
              <span className="block whitespace-nowrap" style={{ font: `${f.italic ? 'italic ' : ''}${f.weight} ${el.font === 'reenie' ? w.size * 1.15 : w.size}px/1.12 ${family(el.font)}, ${FONTS[el.font].fallback}` }}>{w.sample}</span>
            </button>
          )
        })}
      </div>
      <h3 ref={notes} className="lab mb-2.5 mt-5 scroll-mt-3">Notes</h3>
      <div className="grid grid-cols-4 gap-[9px]">
        {NOTE_COLORS.map((c, i) => <button key={c} type="button" aria-label={`Add a note, ${['yellow', 'light blue', 'pink', 'sage', 'sand', 'white', 'navy'][i]}`} aria-pressed={c === note} className={cx('aspect-square shadow-[0_3px_8px_rgb(20_34_59/.14)] transition-transform hover:-translate-y-0.5')} style={{ background: c, rotate: `${[-2, 0, 2, -1, 1, -2, 2][i]}deg` }} {...paper(c)} onClick={() => { addNote(c, undefined, undefined, !!after); after?.() }} />)}
        <label className="grid aspect-square cursor-pointer place-items-center rounded border-[1.5px] border-dashed border-edge" title="A colour of your own"><Plus size={18} /><input type="color" className="size-0 opacity-0" aria-label="A note in your own colour" onChange={(e) => { const c = e.target.value; ed().run({ type: 'PROJECT_UPDATE', patch: { note: c } }, 'Note colour', { key: 'note' }) }} onBlur={() => { const n = ed().project!.note; if (!NOTE_COLORS.includes(n)) addNote(n) }} /></label>
      </div>
      {!after && <p className="mt-4 text-[13.5px] text-soft">Drag one onto the board, or press N.</p>}
    </>
  )
}

// ---- shapes and paper

type Thing = { name: string; el: () => Element; w: number; h: number; show?: { w: number; h: number } }
const base = () => ({ id: newId() })
const shape = (s: ShapeKind, name: string, w = 200, h = 200): Thing => ({ name, w, h, el: () => ({ ...base(), type: 'shape', shape: s, fill: STYLES[ed().project?.style ?? 'own'].accent, strokeW: 0 }) })
const SHAPES: Thing[] = [shape('rect', 'Rectangle', 240, 180), shape('ellipse', 'Circle'), shape('triangle', 'Triangle', 210, 185), shape('star', 'Star'), shape('heart', 'Heart', 200, 185), shape('hexagon', 'Hexagon', 180, 200), shape('cloud', 'Cloud', 230, 160), shape('bubble', 'Speech bubble', 220, 180)]
const ink = () => { const p = ed().project; const bg = p ? (ed().surface === BOARD ? p.board.bg.color : p.frames.find((f) => f.id === ed().surface)?.bg.color ?? '#FFFFFF') : '#FFFFFF'; return readable(bg) }
const line = (style: LineStyle, name: string, end = false): Thing => ({ name, w: 260, h: 24, show: { w: 60, h: 24 }, el: () => ({ ...base(), type: 'line', style, stroke: ink(), strokeW: 4, end }) })
const LINES = [line('solid', 'Line'), line('solid', 'Arrow', true), line('dashed', 'Dashed line'), line('dots', 'Dotted line'), line('wavy', 'Wavy line'), line('double', 'Double line')]
const FRAMES: Thing[] = [
  { name: 'Thin frame', w: 300, h: 380, show: { w: 90, h: 100 }, el: () => ({ ...base(), type: 'shape', shape: 'rect', stroke: ink(), strokeW: 3 }) },
  { name: 'Round frame', w: 300, h: 300, show: { w: 100, h: 100 }, el: () => ({ ...base(), type: 'shape', shape: 'ellipse', stroke: ink(), strokeW: 5 }) },
  { name: 'Dashed frame', w: 320, h: 240, show: { w: 110, h: 86 }, el: () => ({ ...base(), type: 'shape', shape: 'rect', stroke: ink(), strokeW: 4, dash: true, radius: 18 }) },
]
const doodle = (ref: string): Thing => ({ name: STICKERS[ref].name, w: 150, h: 150, show: { w: 100, h: 100 }, el: () => ({ ...base(), type: 'sticker', ref, color: STICKERS[ref].color }) })
const tape = (pattern: TapePattern, color: string, name: string): Thing => ({ name, w: 230, h: 44, el: () => ({ ...base(), type: 'tape', pattern, color }) })
const TAPES = [tape('stripes', '#F0B429', 'Yellow tape, bars'), tape('diagonal', '#E2604A', 'Coral tape, slanted'), tape('dots', '#2E7D8C', 'Blue tape, dots'), tape('plain', '#8CA56B', 'Green tape')]
const paper = (p: PaperKind, color: string, name: string, w = 300, h = 220): Thing => ({ name, w, h, el: () => ({ ...base(), type: 'paper', paper: p, color, shadow: true }) })
const PAPERS = [paper('torn', '#FFFFFF', 'Torn paper'), paper('torn', '#D8C3A0', 'Torn brown paper'), paper('lined', '#FFFFFF', 'Lined paper', 260, 300), paper('grid', '#FCFBF7', 'Squared paper', 280, 240), paper('ticket', '#FBE08A', 'Ticket', 320, 140)]
const palette: Thing = { name: 'Colours', w: 300, h: 56, el: () => ({ ...base(), type: 'palette', colors: ['#33614A', '#8CA56B', '#EFE4CF', '#F1B5AB', '#E2604A'] }) }

function Tile({ t, h, after, className }: { t: Thing; h: number; after?(): void; className?: string }) {
  const drag = useDragOut<Thing>((x, at) => addElement(x.el(), x.w, x.h, at))
  const box = useRef<HTMLButtonElement>(null), [w, setW] = useState(64)
  useEffect(() => { if (box.current) setW(box.current.clientWidth) }, [])
  const [make] = useState(() => (width: number): (() => { ops: Op[]; k: number; x: number; y: number }) => {
    const e = t.el(), s = t.show ?? { w: t.w, h: t.h }
    // drawn in the colours of the interface, so it can be seen in the dark as well
    if (e.type === 'line' || (e.type === 'shape' && !e.fill)) e.stroke = '#7A8AA0'
    if (e.type === 'shape' && e.fill) { e.fill = undefined; e.stroke = '#7A8AA0'; e.strokeW = 13 }
    const ops = composeElement(e, s.w, s.h, 1, measurer), k = Math.min((width * 0.72) / s.w, (h * 0.68) / s.h)
    return () => ({ ops, k, x: -(width / k - s.w) / 2, y: -(h / k - s.h) / 2 })
  })
  const draw = useMemo(() => make(w), [make, w])
  return <button ref={box} type="button" aria-label={`Add ${t.name.toLowerCase()}`} title={t.name} className={cx('tile w-full overflow-hidden', className)} style={{ height: h }} {...drag(t)} onClick={() => { addElement(t.el(), t.w, t.h); after?.() }}><Drawing make={draw} w={w} h={h} /></button>
}

export function ShapesPanel({ after }: { after?(): void }) {
  return (
    <>
      <Lab>Shapes</Lab><div className="grid grid-cols-4 gap-2">{SHAPES.map((t) => <Tile key={t.name} t={t} h={58} after={after} />)}</div>
      <Lab>Lines</Lab><div className="grid grid-cols-3 gap-2">{LINES.map((t) => <Tile key={t.name} t={t} h={44} after={after} />)}</div>
      <Lab>Doodles</Lab><div className="grid grid-cols-4 gap-2">{DOODLES.map((r) => <Tile key={r} t={doodle(r)} h={64} after={after} className="on-light" />)}</div>
      <Lab>Stickers</Lab><div className="grid grid-cols-3 gap-2">{CUTOUTS.map((r) => <Tile key={r} t={doodle(r)} h={82} after={after} className="on-light" />)}</div>
      <Lab>Washi tape</Lab><div className="grid grid-cols-2 gap-2">{TAPES.map((t) => <Tile key={t.name} t={t} h={46} after={after} />)}</div>
      <Lab>Paper and borders</Lab><div className="grid grid-cols-4 gap-2">{[...PAPERS, ...FRAMES].map((t) => <Tile key={t.name} t={t} h={64} after={after} />)}</div>
      <Lab>More</Lab>
      <div className="grid grid-cols-2 gap-2 pb-5"><Button look="edge" icon={Link2} onClick={() => { ed().select([]); ed().set({ dialog: 'link' }); after?.() }}>Link</Button><Button look="edge" icon={Palette} onClick={() => { addElement(palette.el(), palette.w, palette.h); after?.() }}>Colours</Button></div>
    </>
  )
}

// ---- board style

const PREVIEW: Record<Exclude<StyleId, 'own'>, string> = { editorial: 'annual', minimalist: 'career', scrapbook: 'travel', colourful: 'fitness', monochrome: 'lifestyle' }

export function applyStyle(id: StyleId, all: boolean) {
  const { project, run } = ed()
  if (!project) return
  let heights = {}
  if (all) for (const e of Object.values(project.elements)) { const n = { ...e }; restyle(n, id); heights = { ...heights, ...heightsFor(project, n) } }
  run({ type: 'STYLE_APPLY', style: id, restyle: all, heights }, 'Board style')
}

export function StylePanel() {
  const project = useEditor((s) => s.project)!, st = project.style, empty = !project.board.items.length
  const bg = (b: Parameters<typeof Object.assign>[1], key?: string) => ed().run({ type: 'SURFACE_UPDATE', surface: BOARD, bg: b }, 'Board colour', { key })
  return (
    <>
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3" role="group" aria-label="Board style">
        {STYLE_ORDER.map((id) => (
          <button key={id} type="button" aria-pressed={st === id} className={cx('text-left text-[13.5px] font-medium', st === id && 'font-semibold text-pick')} onClick={() => applyStyle(id, false)}>
            {id === 'own' ? <span className={cx('grid aspect-[1.4] place-items-center rounded-lg border-[1.5px] border-dashed border-edge', st === id && 'shadow-[0_0_0_2px_var(--c-paper),0_0_0_4.5px_var(--c-pick)]')}><SlidersHorizontal size={20} /></span>
              : <img src={`/previews/${PREVIEW[id]}.webp`} alt="" draggable={false} className={cx('aspect-[1.4] w-full rounded-lg object-cover', st === id ? 'shadow-[0_0_0_2px_var(--c-paper),0_0_0_4.5px_var(--c-pick)]' : 'shadow-[0_0_0_1px_var(--c-line)]', id === 'monochrome' && 'grayscale')} />}
            <span className="mt-1.5 block">{STYLES[id].name}</span>
          </button>
        ))}
      </div>
      {st !== 'own' && !empty && <div className="mt-4 rounded-xl bg-fill p-3.5 text-[13.5px] leading-snug"><p>New things will look like this. What is already on the board stays as it is.</p><Button look="edge" size="sm" className="mt-2.5" onClick={() => applyStyle(st, true)}>Restyle everything</Button></div>}
      <Lab>Board colour</Lab>
      <Swatches label="Board colour" colors={BOARD_COLORS} value={project.board.bg.color} onChange={(c) => c && bg({ color: c }, 'board-bg')} />
      <div className="mt-3"><Toggle label="Fade into a second colour" on={!!project.board.bg.color2} onChange={(on) => bg({ color2: on ? '#F1B5AB' : undefined })} /></div>
      {project.board.bg.color2 && <div className="mt-2"><Swatches label="Second colour" colors={BOARD_COLORS} value={project.board.bg.color2} onChange={(c) => bg({ color2: c }, 'board-bg2')} /></div>}
      <Lab>Paper</Lab>
      <Segments label="Paper" value={project.board.bg.pattern} options={[{ value: 'plain', label: 'Plain' }, { value: 'dots', label: 'Dots' }, { value: 'grid', label: 'Grid' }, { value: 'grain', label: 'Grain' }]} onChange={(pattern) => bg({ pattern })} />
      <div className="mb-5 mt-3.5 border-t border-line pt-2.5">
        <Toggle label="Snap to neighbours" on={project.snap} onChange={(snap) => ed().run({ type: 'PROJECT_UPDATE', patch: { snap } }, 'Snapping')} />
        <Toggle label="Show guides" on={project.guides} onChange={(guides) => ed().run({ type: 'PROJECT_UPDATE', patch: { guides } }, 'Guides')} />
      </div>
    </>
  )
}

const TITLE: Record<Exclude<Panel, null>, string> = { photos: 'Photos', text: 'Words and notes', notes: 'Words and notes', shapes: 'Shapes and paper', style: 'Board style' }
export function Drawer() {
  const panel = useEditor((s) => s.panel)
  if (!panel) return null
  return (
    <aside aria-label={TITLE[panel]} className="sheet scroll fade-in absolute bottom-4 left-[106px] top-[84px] z-10 flex w-[316px] flex-col px-[18px]">
      <div className="sticky top-0 z-10 -mx-1 flex min-h-[60px] items-center justify-between bg-inherit px-1"><h2 className="h text-[21px]">{TITLE[panel]}</h2><button type="button" className="ib -mr-2" aria-label="Close" onClick={() => ed().set({ panel: null })}><X size={18} /></button></div>
      {panel === 'photos' && <PhotosPanel />}
      {(panel === 'text' || panel === 'notes') && <WordsPanel key={panel} start={panel === 'notes' ? 'notes' : undefined} />}
      {panel === 'shapes' && <ShapesPanel />}
      {panel === 'style' && <StylePanel />}
    </aside>
  )
}
