'use client'
import { ArrowLeft, Check, ChevronDown, CircleAlert, CloudOff, Copy, Download, FileDown, Image as ImageIcon, Keyboard, LoaderCircle, Lock, Maximize, Minus, MousePointer2, Palette, PencilLine, Plus, Redo2, Settings, Shapes, Spline, StickyNote, Type, Undo2, X } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BOARD } from '@/features/document/types'
import { nowSaved, refreshPreview, saveNow, startAutosave } from '@/features/editor/autosave'
import { ed, isFitted, uncover, useEditor, type Panel } from '@/features/editor/store'
import { duplicateBoard, holdBoard, loadProject, requireProject } from '@/features/storage/projects'
import { exportBoard, noteBackup } from '@/features/storage/archive'
import { message } from '@/features/storage/errors'
import { fileName, saveFile } from '@/lib/format'
import { Button, IconButton, Menu, PointMenu, Tips } from '@/components/ui/kit'
import { Canvas } from './Canvas'
import { ContextBar } from './ContextBar'
import { Dialogs } from './Dialogs'
import { Inspector } from './Inspector'
import { CropEditor, TextEditor } from './Overlays'
import { PageTabs, Tray } from './Pages'
import { Drawer } from './Panels'
import { PhoneEditor } from './Phone'
import { contextItems, mod } from './menus'
import { useKeys } from './useKeys'

const PHONE = '(max-width: 767px), (max-height: 480px) and (pointer: coarse)'

/** Leaving a board takes a moment to save; opening one waits for it. */
let leaving: Promise<unknown> = Promise.resolve()

export function Editor() {
  const id = useSearchParams().get('id') ?? '', want = useSearchParams().get('page'), pick = useSearchParams().get('select')
  const router = useRouter(), [opened, setOpened] = useState(''), ready = useEditor((s) => s.project?.id === id) && opened === id, phone = useEditor((s) => s.phone)
  const [problem, setProblem] = useState<string | null>(null), release = useRef<(() => void) | null>(null)

  const start = useCallback(async (take: boolean, gone: () => boolean) => {
    await leaving
    if (gone()) return null
    const hold = await holdBoard(id, take, () => { ed().set({ readOnly: true, save: 'readonly', editing: null, cropping: null }) })
    if (gone()) { hold?.(); return null }
    release.current = hold
    const got = await loadProject(id)
    if (gone()) return null
    if (!got) { setProblem('This board is not on this device. It may have been deleted, or made in another browser.'); return null }
    ed().open(got.project, !hold)
    nowSaved()
    setOpened(id)
    if (got.recovered) ed().toast('The last save was damaged, so the version before it was opened.', { bad: true })
    document.title = `${got.project.name} – Clarity`
    if (want && got.project.frames.some((f) => f.id === want)) { ed().goTo(want); if (pick) ed().select([pick]) }
    return got.project
  }, [id, want, pick])

  useEffect(() => {
    let stop = () => {}, on = true
    const q = matchMedia(PHONE), set = () => ed().set({ phone: q.matches })
    set(); q.addEventListener('change', set)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it only sets state after the board has been read
    void start(false, () => !on).then((p) => { if (on && p) stop = startAutosave() }).catch((e) => setProblem(message(e, 'This board could not be opened. It is still on this device.')))
    return () => {
      on = false; q.removeEventListener('change', set)
      const mine = release.current
      release.current = null
      leaving = saveNow().then(() => refreshPreview()).finally(() => { stop(); mine?.() })
    }
  }, [start])
  // the small picture on the boards page follows a while after the last change
  useEffect(() => { let t: ReturnType<typeof setTimeout> | undefined; const off = useEditor.subscribe((s, o) => { if (s.save === 'saved' && o.save === 'saving') { clearTimeout(t); t = setTimeout(() => void refreshPreview(), 2500) } }); return () => { off(); clearTimeout(t) } }, [])

  const leave = useCallback(async (to: string) => { (document.activeElement as HTMLElement | null)?.blur(); if ((await saveNow()) || ed().readOnly) { await refreshPreview(); router.push(to) } else ed().set({ dialog: 'full' }) }, [router])
  const goExport = useCallback((page?: string) => { const s = ed().surface, p = page ?? (s === BOARD ? ed().project?.frames[0]?.id ?? BOARD : s); void leave(`/export?id=${id}&page=${p}`) }, [id, leave])
  const quick = useCallback(() => goExport(), [goExport])
  useKeys(quick)

  if (problem) return <main className="grid min-h-dvh place-items-center bg-sky p-6 text-center"><div className="max-w-md"><h1 className="h text-[42px]">We can’t find that board</h1><p className="mb-7 mt-4 text-[17px]">{problem}</p><Button look="ink" onClick={() => router.push('/boards')}>Your boards</Button></div></main>
  if (!ready) return <main className="grid h-dvh place-items-center bg-mist" aria-busy><LoaderCircle className="animate-spin text-soft" size={26} aria-label="Opening the board" /></main>
  return (
    <Tips>
      <main className="fixed inset-0 overflow-hidden bg-mist">
        {phone ? <PhoneEditor leave={leave} goExport={goExport} /> : <Desktop leave={leave} goExport={goExport} />}
        <Toasts />
        <Dialogs />
        <OtherTab onTake={() => void start(true, () => false)} />
      </main>
    </Tips>
  )
}

function OtherTab({ onTake }: { onTake(): void }) {
  const on = useEditor((s) => s.readOnly)
  if (!on) return null
  return <div role="status" className="sheet absolute left-1/2 top-4 z-30 flex w-max max-w-[94vw] -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-[14.5px] max-md:top-[112px]"><Lock size={17} className="flex-none" /><span>Open for editing in another tab. Here you can only look.</span><Button look="ink" size="sm" onClick={onTake}>Edit here instead</Button></div>
}

export function SaveNote({ short }: { short?: boolean }) {
  const save = useEditor((s) => s.save)
  const place = short ? 'phone' : 'device'
  if (save === 'full' || save === 'error') return <button type="button" className="flex items-center gap-1.5 font-semibold text-danger" onClick={() => (save === 'full' ? ed().set({ dialog: 'full' }) : void saveNow())}><CircleAlert size={15} />{save === 'full' ? 'Not saved: no room' : 'Not saved. Try again'}</button>
  if (save === 'readonly') return <span className="flex items-center gap-1.5 text-soft"><CloudOff size={15} />Only looking</span>
  return <span role="status" aria-live="off" data-save={save} className="flex items-center gap-1.5 text-soft">{!short && (save === 'saved' ? <Check size={15} className="text-ok" /> : <span className="size-[15px] scale-[.4] rounded-full bg-edge" />)}{save === 'saved' ? `Saved on this ${place}` : 'Saving'}</span>
}

export function useBoardMenu(leave: (to: string) => void, goExport: () => void) {
  const id = useEditor((s) => s.project?.id ?? '')
  return [
    { label: 'Rename', icon: PencilLine, run: () => ed().set({ dialog: 'rename' }) },
    { label: 'Duplicate this board', icon: Copy, run: async () => { await saveNow(); await refreshPreview(); const n = await duplicateBoard(id); if (n) leave(`/board?id=${n}`) } },
    '-' as const,
    { label: 'Export', icon: Download, keys: mod('E'), run: goExport },
    { label: 'Save a backup file', icon: FileDown, run: async () => { await saveNow(); await refreshPreview(); try { const p = await requireProject(id); saveFile(await exportBoard(p), `${fileName(p.name)}.vboard`); noteBackup(); ed().toast(`${fileName(p.name)}.vboard is in your downloads.`) } catch (e) { ed().toast(message(e, 'The backup file could not be made.'), { bad: true }) } } },
    '-' as const,
    { label: 'Keyboard shortcuts', icon: Keyboard, keys: '?', run: () => ed().set({ dialog: 'shortcuts' }) },
    { label: 'Settings and storage', icon: Settings, run: () => leave('/settings') },
  ]
}

const TOOLS: { icon: typeof Type; label: string; panel?: Exclude<Panel, null>; keys?: string }[] = [
  { icon: MousePointer2, label: 'Move', keys: 'V' }, { icon: ImageIcon, label: 'Photos', panel: 'photos', keys: 'P' }, { icon: Type, label: 'Text', panel: 'text', keys: 'T' }, { icon: StickyNote, label: 'Notes', panel: 'notes', keys: 'N' },
  { icon: Shapes, label: 'Shapes', panel: 'shapes', keys: 'S' }, { icon: Spline, label: 'Connect', keys: 'C' }, { icon: Palette, label: 'Style', panel: 'style' },
]

function Desktop({ leave, goExport }: { leave(to: string): void; goExport(page?: string): void }) {
  const name = useEditor((s) => s.project!.name), past = useEditor((s) => s.history.past), future = useEditor((s) => s.history.future), panel = useEditor((s) => s.panel), tool = useEditor((s) => s.tool), surface = useEditor((s) => s.surface)
  const zoom = useEditor((s) => Math.round(s.view.s * 100)), readOnly = useEditor((s) => s.readOnly), side = useEditor((s) => s.selection.length > 0 || s.surface !== BOARD), wide = useEditor((s) => s.size.w), cropping = useEditor((s) => !!s.cropping), empty = useEditor((s) => s.surface === BOARD && !s.project!.board.items.length && !s.panel && !s.editing), light = useEditor((s) => s.project!.board.bg.color)
  const menu = useBoardMenu(leave, () => goExport()), [at, setAt] = useState<{ x: number; y: number; w: { x: number; y: number } } | null>(null)
  const page = surface !== BOARD, left = panel ? 438 : page && wide > 1180 ? 106 : 106, right = side ? (wide < 1024 ? 296 : 320) : 16
  const small = wide - left - right < 780, chosen = useEditor((s) => s.selection.join())
  const setPanel = (p: Panel) => { const all = isFitted(); ed().set({ tool: 'move', panel: p }); if (all) ed().fit(true) }
  // after a pause, so a double click still lands where it was aimed
  useEffect(() => { if (!chosen) return; const t = setTimeout(uncover, 420); return () => clearTimeout(t) }, [chosen])
  return (
    <>
      <div className="absolute inset-0" onContextMenu={(e) => {
        if (!(e.target as HTMLElement).closest('.canvas') || (e.target as HTMLElement).closest('[data-over]')) return
        e.preventDefault()
        const st = ed(), v = st.view, w = { x: (e.clientX - v.x) / v.s, y: (e.clientY - v.y) / v.s }
        pickAt(w)
        setAt({ x: e.clientX, y: e.clientY, w })
      }}><Canvas /></div>
      <TextEditor />
      <ContextBar />
      <PointMenu at={at} items={at ? contextItems(at.w) : []} onClose={() => setAt(null)} />

      <header className="sheet absolute left-4 top-4 z-10 flex h-[52px] items-center gap-1 pl-2 pr-4">
        <IconButton icon={ArrowLeft} label="Your boards" onClick={() => leave('/boards')} />
        <h1 className="h max-w-[240px] truncate pl-1 text-[20px]" onDoubleClick={() => ed().set({ dialog: 'rename' })}>{name}</h1>
        <Menu trigger={<button type="button" className="ib" aria-label="Board menu"><ChevronDown size={16} /></button>} items={menu} />
        <span className="ml-0.5 border-l border-line pl-2 text-[13.5px]"><SaveNote /></span>
      </header>
      <div className="sheet absolute right-4 top-4 z-10 flex h-[52px] items-center gap-0.5 px-[7px]">
        <IconButton icon={Undo2} label={past.length ? `Undo: ${past[past.length - 1].label.toLowerCase()}` : 'Undo'} keys={mod('Z')} disabled={!past.length || readOnly} onClick={() => ed().undo()} />
        <IconButton icon={Redo2} label={future.length ? `Redo: ${future[0].label.toLowerCase()}` : 'Redo'} keys={mod('Shift+Z')} disabled={!future.length || readOnly} onClick={() => ed().redo()} />
        <i className="mx-[7px] h-6 w-px bg-line" />
        <Button look="sun" icon={Download} onClick={() => goExport()}>Export</Button>
      </div>
      {!readOnly && <nav aria-label="Tools" className="sheet absolute left-4 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-0.5 p-1.5 max-md:hidden [@media(max-height:560px)]:top-[76px] [@media(max-height:560px)]:translate-y-0">
        {TOOLS.map(({ icon: I, label, panel: p, keys }) => {
          const on = p ? panel === p : label === 'Connect' ? tool === 'connect' : tool === 'move' && !panel
          return <button key={label} type="button" className="tool" aria-pressed={on} title={keys ? `${label} (${keys})` : label} onClick={() => {
            if (label === 'Connect') ed().set({ tool: tool === 'connect' ? 'move' : 'connect', panel: null, selection: [] })
            else setPanel(p && panel !== p ? p : null)
          }}><I size={21} strokeWidth={1.75} aria-hidden />{label}</button>
        })}
      </nav>}
      {page && !panel && !readOnly && <Tray />}
      {!readOnly && <Drawer />}
      <Inspector />
      <div className="pointer-events-none absolute bottom-4 z-10 flex justify-center" style={{ left, right: right + 176 }}><div className="pointer-events-auto min-w-0"><PageTabs small={small} onExport={goExport} /></div></div>
      <div className="sheet absolute bottom-4 z-10 flex items-center p-1 text-[13.5px] tabular-nums" style={{ right }}>
        <IconButton icon={Minus} label="Zoom out" size={17} tip="top" onClick={() => ed().zoomBy(0.8)} /><button type="button" className="w-[46px] rounded-md py-1.5 text-center hover:bg-fill" aria-label={`Zoom ${zoom}%. Go to real size`} onClick={() => ed().zoomBy(1 / ed().view.s)}>{zoom}%</button><IconButton icon={Plus} label="Zoom in" size={17} tip="top" onClick={() => ed().zoomBy(1.25)} /><IconButton icon={Maximize} label="Show everything" keys="1" size={17} tip="top" onClick={() => ed().fit(true)} />
      </div>
      {tool === 'connect' && <div role="status" className="ctx fade-in absolute left-1/2 top-[84px] z-10 -translate-x-1/2 !gap-3 !py-2 !pl-4 !pr-2">Drag from one thing to another to join them<button type="button" className="ib !size-7" aria-label="Stop connecting" onClick={() => ed().set({ tool: 'move' })}><X size={16} /></button></div>}
      {empty && !readOnly && <EmptyBoard color={light} />}
      {cropping && <CropEditor />}
    </>
  )
}

/** The right mouse button also selects what is under it. */
function pickAt(w: { x: number; y: number }) {
  const canvas = document.querySelector('.canvas') as (HTMLElement & { hitAt?: (p: { x: number; y: number }) => string | null }) | null
  const id = canvas?.hitAt?.(w) ?? null, st = ed()
  if (!id) st.select([]); else if (!st.selection.includes(id)) st.select([id])
}

export function EmptyBoard({ color }: { color: string }) {
  const dark = parseInt(color.slice(1, 3), 16) < 110
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center" style={{ color: dark ? '#fff' : '#14223B' }}>
      <div><h2 className="h text-[clamp(34px,5vw,56px)]">Start with one photo</h2><p className="mx-auto mb-6 mt-3 max-w-[400px] text-[17px]">Drop it anywhere, or paste it. Double-click to write.</p><Button look="ink" icon={ImageIcon} className="pointer-events-auto !bg-[#14223B] !text-white" onClick={() => ed().set({ panel: 'photos' })}>Add photos</Button></div>
    </div>
  )
}

export function Toasts() {
  const toasts = useEditor((s) => s.toasts), phone = useEditor((s) => s.phone)
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-3 z-40 grid justify-items-center gap-2" style={{ bottom: phone ? 116 : 92 }}>
      {toasts.map((t) => <div key={t.id} className="ctx rise pointer-events-auto max-w-[560px] !gap-1 !whitespace-normal !py-2 !pl-4 !pr-2 text-[14.5px]"><span className="py-1 pr-2">{t.text}</span>{t.action && <button type="button" className="w font-semibold text-[#FFC63F]" onClick={() => { t.action!.run(); ed().dismiss(t.id) }}>{t.action.label}</button>}<button type="button" className="ib !size-8" aria-label="Close" onClick={() => ed().dismiss(t.id)}><X size={16} /></button></div>)}
    </div>
  )
}
