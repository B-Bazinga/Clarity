'use client'
// The phone has its own layout: tools at the bottom, and sheets in place of side panels.
import { ArrowDownToLine, ArrowLeft, ArrowUpToLine, Check, ChevronDown, ChevronsDown, ChevronsUp, Copy, Crop, Download, Ellipsis, ExternalLink, Frame, Group, Image as ImageIcon, Layers, LayoutDashboard, ListChecks, Lock, LockOpen, Maximize, Minus, Palette, Pencil, Plus, Redo2, Settings2, Shapes, SlidersHorizontal, StickyNote, Trash2, Type, Undo2, Ungroup, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { describe, paperName } from '@/features/document/create'
import { isFrame } from '@/features/document/geometry'
import { BOARD, hasText } from '@/features/document/types'
import { addNote, addText, duplicate, fillPage, group, placeOnPage, reorder, toggleLock, ungroup } from '@/features/editor/actions'
import { currentSurface, ed, removeSelection, restyleElements, uncover, useEditor } from '@/features/editor/store'
import { Button, IconButton, Menu, Modal, Swatches } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { Canvas } from './Canvas'
import { mainColor } from './ContextBar'
import { ElementPicture, SurfacePicture } from './Drawing'
import { EmptyBoard, SaveNote, useBoardMenu } from './Editor'
import { Caption, FrameBody, FramePicker, InspectorBody, inspectorTitle, useSelected } from './Inspector'
import { CropEditor, TextEditor } from './Overlays'
import { pageItems } from './Pages'
import { ShapesPanel, StylePanel, WordsPanel } from './Panels'
import { PhotoSheet, Thumb } from './Photos'
import { openLink } from './menus'

type SheetName = null | 'photos' | 'text' | 'shapes' | 'style' | 'pages' | 'look' | 'page' | 'tray'

function T({ icon: I, label, on, bad, run }: { icon: LucideIcon; label: string; on?: boolean; bad?: boolean; run(): void }) {
  return <button type="button" aria-pressed={on} className={cx('flex h-[58px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[12px] font-medium active:bg-fill', on && 'bg-pick-soft text-pick', bad && 'text-danger')} onClick={run}><I size={23} strokeWidth={1.75} aria-hidden />{label}</button>
}

export function PhoneEditor({ leave, goExport }: { leave(to: string): void; goExport(page?: string): void }) {
  const project = useEditor((s) => s.project)!, surfaceId = useEditor((s) => s.surface), readOnly = useEditor((s) => s.readOnly), past = useEditor((s) => s.history.past.length), future = useEditor((s) => s.history.future.length)
  const editing = useEditor((s) => !!s.editing), cropping = useEditor((s) => !!s.cropping), multi = useEditor((s) => s.multi), chosen = useSelected()
  const [sheet, setSheet] = useState<SheetName>(null)
  const surface = currentSurface({ project, surface: surfaceId })!, page = isFrame(surface) ? surface : null
  const close = () => setSheet(null), menu = useBoardMenu(leave, () => goExport())
  const ids = useEditor((s) => s.selection.join())
  useEffect(() => { if (!ids || multi) return; const t = setTimeout(uncover, 420); return () => clearTimeout(t) }, [ids, multi])
  const empty = !page && !project.board.items.length && !editing
  return (
    <>
      <Canvas />
      <TextEditor />
      {!cropping && <header className="sheet absolute inset-x-2.5 top-[max(10px,env(safe-area-inset-top))] z-10 flex h-[52px] items-center px-1">
        <IconButton icon={ArrowLeft} label="Your boards" size={21} className="!size-11" onClick={() => leave('/boards')} />
        <button type="button" className="min-w-0 pl-1 text-left leading-tight" onClick={() => setSheet('pages')}><span className="h flex items-center gap-1 text-[19px]"><span className="truncate">{page ? page.name : project.name}</span><ChevronDown size={16} className="flex-none" /></span><span className="block truncate text-[12px] text-soft">{page ? paperName(page) : <SaveNote short />}</span></button>
        <span className="flex-1" />
        <IconButton icon={Undo2} label="Undo" size={21} className="!size-11" disabled={!past || readOnly} onClick={() => ed().undo()} />
        {future > 0 && <IconButton icon={Redo2} label="Redo" size={21} className="!size-11" onClick={() => ed().redo()} />}
        <Menu align="end" trigger={<button type="button" className="ib !size-11" aria-label="Board menu"><Ellipsis size={21} /></button>} items={page ? [{ label: 'Page settings', icon: Settings2, run: () => setSheet('page') }, ...pageItems(page, goExport)] : menu} />
        <button type="button" className="btn btn-sun ml-1 mr-px !h-[42px] !px-[13px]" aria-label="Export" onClick={() => goExport()}><Download size={20} /></button>
      </header>}
      {!editing && !cropping && <>
        <div className="sheet absolute bottom-[calc(106px+env(safe-area-inset-bottom))] right-2.5 z-10 p-1" style={{ display: chosen.length ? 'none' : undefined }}><IconButton icon={Maximize} label="Show everything" size={21} className="!size-11" onClick={() => ed().fit(true)} /></div>
        {!readOnly && <div className="sheet absolute inset-x-2.5 bottom-[calc(14px+env(safe-area-inset-bottom))] z-10 p-[5px]">
          {chosen.length ? <ForSelection look={() => setSheet('look')} multi={multi} /> : <div className="flex gap-0.5">
            {page ? <T icon={LayoutDashboard} label="Board" run={() => setSheet('tray')} /> : null}
            <T icon={ImageIcon} label="Photos" run={() => setSheet('photos')} /><T icon={Type} label="Text" run={() => setSheet('text')} />
            {page ? null : <T icon={StickyNote} label="Note" run={() => addNote(undefined, undefined, undefined, true)} />}
            <T icon={Shapes} label="Shapes" run={() => setSheet('shapes')} />
            {page ? <T icon={Settings2} label="Page" run={() => setSheet('page')} /> : <T icon={Palette} label="Style" run={() => setSheet('style')} />}
          </div>}
        </div>}
      </>}
      {editing && <div data-keep-editing className="sheet absolute bottom-[max(14px,env(safe-area-inset-bottom))] right-2.5 z-10 p-1"><Button look="ink" icon={Check} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>Done</Button></div>}
      {cropping && <CropEditor />}
      {empty && !readOnly && <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest('button')) { e.stopPropagation(); setSheet('photos') } }}><EmptyBoard color={project.board.bg.color} /></div>}

      <Modal sheet open={sheet === 'photos'} onClose={close} title="Photos"><PhotoSheet onDone={close} /></Modal>
      <Modal sheet open={sheet === 'text'} onClose={close} title="Words and notes"><div className="mt-3 pb-3"><WordsPanel after={close} /><Button look="edge" className="mt-4 w-full" onClick={() => { close(); addText('paragraph', undefined, { edit: true, text: '' }) }}>Start with nothing written</Button></div></Modal>
      <Modal sheet open={sheet === 'shapes'} onClose={close} title="Shapes and paper"><div className="mt-3"><ShapesPanel after={close} /></div></Modal>
      <Modal sheet open={sheet === 'style'} onClose={close} title="Board style"><div className="mt-3"><StylePanel /></div></Modal>
      <Modal sheet open={sheet === 'look' && chosen.length > 0} onClose={close} title={chosen.length ? inspectorTitle(chosen) : 'Look'}><div className="mt-2"><InspectorBody skipFrame /></div></Modal>
      <Modal sheet open={sheet === 'page' && !!page} onClose={close} title="Page">{page && <FrameBody f={page} />}</Modal>
      <Modal sheet open={sheet === 'tray' && !!page} onClose={close} title="From the board">{page && <PhoneTray onDone={close} />}</Modal>
      <Modal sheet open={sheet === 'pages'} onClose={close} title={project.name}>
        <div className="mt-2">
          {[null, ...project.frames].map((f) => {
            const on = (f?.id ?? BOARD) === surfaceId, k = f ? 54 / Math.max(f.height, f.width * 0.8) : 0
            return <button key={f?.id ?? BOARD} type="button" aria-current={on ? 'page' : undefined} className="flex h-[74px] w-full items-center gap-3.5 border-t border-line text-left" onClick={() => { ed().goTo(f?.id ?? BOARD); close() }}>
              <span className="grid w-[68px] place-items-center"><SurfacePicture project={project} surface={f ?? project.board} w={f ? Math.round(f.width * k) : 66} h={f ? Math.round(f.height * k) : 47} className="rounded shadow-[0_0_0_1px_rgb(20_34_59/.14)]" /></span>
              <span className="min-w-0 flex-1 leading-snug"><b className="block truncate text-[16.5px] font-semibold">{f?.name ?? 'Board'}</b><span className="text-[14px] text-soft">{f ? `${paperName(f)}, ${f.width === f.height ? 'square' : f.width > f.height ? 'landscape' : 'portrait'}` : 'No edges'}</span></span>{on && <Check size={22} className="text-pick" />}
            </button>
          })}
          {!readOnly && <Button look="edge" icon={Plus} className="mt-3 w-full" onClick={() => { close(); ed().set({ dialog: 'frame' }) }}>New print frame</Button>}
        </div>
      </Modal>
    </>
  )
}

function ForSelection({ look, multi }: { look(): void; multi: boolean }) {
  const s = useSelected(), page = useEditor((x) => x.surface !== BOARD), [frames, setFrames] = useState(false), [colors, setColors] = useState(false)
  const one = s.length === 1 ? s[0] : null, e = one?.e, locked = s.every((x) => x.p.locked), color = e && mainColor(e), grouped = s.length > 1 && !!s[0].p.group && s.every((x) => x.p.group === s[0].p.group)
  const order = <Menu side="top" align="center" trigger={<button type="button" className="flex h-[58px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[12px] font-medium active:bg-fill"><Layers size={23} strokeWidth={1.75} aria-hidden />Order</button>} items={[
    { label: 'To the front', icon: ArrowUpToLine, run: () => reorder('front') }, { label: 'Forward', icon: ChevronsUp, run: () => reorder('up') }, { label: 'Backward', icon: ChevronsDown, run: () => reorder('down') }, { label: 'To the back', icon: ArrowDownToLine, run: () => reorder('back') }, '-',
    { label: 'Duplicate', icon: Copy, run: () => duplicate() }, { label: 'Lock', icon: Lock, run: toggleLock }, !multi && { label: 'Select more', icon: ListChecks, run: () => ed().set({ multi: true }) }]} />
  const done = <T icon={Check} label="Done" run={() => ed().select([])} />
  const remove = page ? <T icon={Minus} label="Take off" run={removeSelection} /> : <T icon={Trash2} label="Delete" bad run={removeSelection} />
  if (locked) return <div className="flex gap-0.5"><T icon={LockOpen} label="Unlock" run={toggleLock} />{done}</div>
  if (e?.type === 'image') return (
    <>
      {frames && <div className="mb-[5px] border-b border-line px-[7px] pb-3 pt-[9px]"><FramePicker e={e} big />{e.frame === 'polaroid' && <div className="mt-3"><Caption key={e.id} e={e} /></div>}</div>}
      <div className="flex gap-0.5"><T icon={Crop} label="Crop" run={() => ed().set({ cropping: one!.p.id })} /><T icon={Frame} label="Frame" on={frames} run={() => setFrames(!frames)} /><T icon={SlidersHorizontal} label="Look" run={look} />{order}{remove}{done}</div>
    </>
  )
  return (
    <>
      {multi && <p className="border-b border-line px-3 pb-2 pt-1 text-center text-[13.5px] text-soft">{s.length === 1 ? 'Tap other things to add them' : `${s.length} selected. Tap to add more`}</p>}
      {colors && color && <div className="mb-[5px] border-b border-line px-3 pb-3.5 pt-2.5"><Swatches label={color.label} size={34} colors={color.colors} value={color.value} onChange={(c) => c && restyleElements([e!.id], { [color.key]: c }, 'Colour', 'color')} /></div>}
      <div className="flex gap-0.5">
        {one && hasText(e) && <T icon={Pencil} label="Write" run={() => ed().set({ editing: one.p.id })} />}
        {e?.type === 'link' && <T icon={ExternalLink} label="Open" run={() => openLink(e.url)} />}
        {e?.type === 'page' && <T icon={Frame} label="Open" run={() => ed().goTo(e.frame)} />}
        {color && <T icon={Palette} label="Colour" on={colors} run={() => setColors(!colors)} />}
        {s.length > 1 && (grouped ? <T icon={Ungroup} label="Ungroup" run={ungroup} /> : <T icon={Group} label="Group" run={group} />)}
        <T icon={SlidersHorizontal} label="Look" run={look} />
        {e?.type !== 'connector' && order}{remove}{done}
      </div>
    </>
  )
}

function PhoneTray({ onDone }: { onDone(): void }) {
  const project = useEditor((s) => s.project)!, surface = useEditor((s) => s.surface), f = project.frames.find((q) => q.id === surface)
  const [picked, set] = useState<string[]>([])
  if (!f) return null
  const here = new Set(f.items.map((p) => p.el)), items = project.board.items.filter((p) => !here.has(p.el) && !['connector', 'page'].includes(project.elements[p.el].type))
  if (!items.length) return <p className="py-8 text-center text-soft">Everything on the board is already here.</p>
  return (
    <>
      <div className="mt-3 grid grid-cols-3 gap-2">{items.map((p) => { const e = project.elements[p.el], on = picked.includes(p.id); return <button key={p.id} type="button" aria-label={describe(e)} aria-pressed={on} className={cx('tile relative h-[104px] overflow-hidden', on && 'picked')} onClick={() => set(on ? picked.filter((i) => i !== p.id) : [...picked, p.id])}>{e.type === 'image' ? <Thumb id={e.asset} className="size-full object-cover" /> : <ElementPicture project={project} p={p} w={108} h={96} />}{on && <i className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-pick text-white"><Check size={15} /></i>}</button> })}</div>
      <div className="sticky bottom-0 bg-paper pt-3"><Button look="sun" size="lg" className="w-full" onClick={() => { if (picked.length) placeOnPage(picked); else fillPage(); onDone() }}>{picked.length ? `Add ${picked.length}` : 'Add everything'}</Button></div>
    </>
  )
}
