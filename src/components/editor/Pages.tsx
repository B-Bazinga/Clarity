'use client'
import { Check, CopyPlus, FileDown, LayoutDashboard, Link2, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { describe, paperName } from '@/features/document/create'
import type { Placement, PrintFrame } from '@/features/document/types'
import { BOARD, hasText } from '@/features/document/types'
import { addPageCard, fillPage, placeOnPage } from '@/features/editor/actions'
import { ed, useEditor } from '@/features/editor/store'
import { Button, IconButton, PointMenu, Tip, type MenuItem } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { ElementPicture, SurfacePicture } from './Drawing'
import { Thumb } from './Photos'
import { useDragOut } from './dragout'

export function removePage(f: PrintFrame) {
  const st = ed()
  st.run({ type: 'FRAME_DELETE', frame: f.id }, 'Delete page', { select: false })
  st.toast(`“${f.name}” deleted.`, { action: { label: 'Undo', run: () => ed().undo() } })
}
export const pageItems = (f: PrintFrame, onExport: (id: string) => void): MenuItem[] => [
  { label: 'Export this page', icon: FileDown, run: () => onExport(f.id) },
  { label: 'Duplicate', icon: CopyPlus, run: () => { ed().run({ type: 'FRAME_DUPLICATE', frame: f.id }, 'Duplicate page', { select: false }) } },
  { label: 'Show it on the board', icon: LayoutDashboard, run: () => addPageCard(f.id) },
  '-',
  { label: 'Delete this page', icon: Trash2, bad: true, run: () => removePage(f) },
]

const thumb = (f: PrintFrame) => { const k = 36 / Math.max(f.height, f.width * 0.76); return { w: Math.round(f.width * k), h: Math.round(f.height * k) } }

/** The board and its pages, along the bottom. */
export function PageTabs({ small, onExport }: { small: boolean; onExport(id: string): void }) {
  const project = useEditor((s) => s.project)!, surface = useEditor((s) => s.surface), readOnly = useEditor((s) => s.readOnly)
  const [menu, setMenu] = useState<{ x: number; y: number; f: PrintFrame } | null>(null)
  const tab = 'flex h-11 flex-none items-center gap-[9px] rounded-[9px] pl-[7px] pr-[13px] text-[14px] transition-colors hover:bg-fill'
  return (
    <nav aria-label="Board and print frames" className="sheet flex max-w-full items-center gap-1 p-1.5">
      <div className="scroll flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]">
        <button type="button" aria-current={surface === BOARD ? 'page' : undefined} className={cx(tab, surface === BOARD ? '!bg-pick-soft font-semibold text-pick' : 'font-medium')} onClick={() => ed().goTo(BOARD)}><SurfacePicture project={project} surface={project.board} w={44} h={33} className="rounded-[3px] shadow-[0_0_0_1px_rgb(20_34_59/.12)]" />Board</button>
        {project.frames.map((f) => {
          const on = surface === f.id, t = thumb(f)
          return (
            <Tip key={f.id} text={`${f.name}, ${paperName(f)}`} side="top">
              <button type="button" aria-current={on ? 'page' : undefined} aria-label={f.name} className={cx(tab, on ? '!bg-pick-soft font-semibold text-pick' : 'font-medium', small && !on && '!pr-[7px]')} onClick={() => ed().goTo(f.id)} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, f }) }}><SurfacePicture project={project} surface={f} w={t.w} h={t.h} className="rounded-[3px] shadow-[0_0_0_1px_rgb(20_34_59/.12)]" />{(!small || on) && <span className="max-w-[150px] truncate">{f.name}</span>}</button>
            </Tip>
          )
        })}
      </div>
      {!readOnly && <><i className="mx-1 h-[26px] w-px flex-none bg-line" />{small ? <IconButton icon={Plus} label="New print frame" size={18} tip="top" onClick={() => ed().set({ dialog: 'frame' })} /> : <Button size="sm" icon={Plus} onClick={() => ed().set({ dialog: 'frame' })}>New print frame</Button>}</>}
      <PointMenu at={menu} items={menu ? pageItems(menu.f, onExport) : []} onClose={() => setMenu(null)} />
    </nav>
  )
}

/** While a page is open: everything on the board, ready to be put on it. */
export function Tray() {
  const project = useEditor((s) => s.project)!, surface = useEditor((s) => s.surface), f = project.frames.find((q) => q.id === surface)
  const [find, setFind] = useState(''), drag = useDragOut<string>((id, at) => placeOnPage([id], at))
  if (!f) return null
  const here = new Set(f.items.map((p) => p.el)), q = find.trim().toLowerCase()
  const items = project.board.items.filter((p) => { const e = project.elements[p.el]; return e && e.type !== 'connector' && e.type !== 'page' && (!q || describe(e).toLowerCase().includes(q)) })
  const photos = items.filter((p) => project.elements[p.el].type === 'image'), rest = items.filter((p) => project.elements[p.el].type !== 'image')
  const left = project.board.items.filter((p) => !here.has(p.el) && !['connector', 'page'].includes(project.elements[p.el]?.type)).length
  const add = (p: Placement) => { if (here.has(p.el)) ed().select(f.items.filter((i) => i.el === p.el).map((i) => i.id)); else placeOnPage([p.id]) }
  const mark = <i className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-ok text-[var(--c-on-ink)]"><Check size={13} /></i>
  return (
    <aside aria-label="On the board" className="sheet scroll absolute bottom-[88px] left-[106px] top-[84px] z-10 flex w-[216px] flex-col px-3.5 pb-3.5 max-lg:w-[190px]">
      <div className="sticky top-0 z-10 -mx-1 bg-inherit px-1 pb-3 pt-4"><h2 className="h text-[19px]">On the board</h2><p className="mt-1 text-[13.5px] leading-snug text-soft">{items.length || q ? 'Drag what you want onto this page.' : 'Nothing yet. Add things here, or go back to the board.'}</p>
        {project.board.items.length > 12 && <div className="fld mt-2.5 !h-8"><Search size={14} className="text-soft" /><input aria-label="Find something on the board" placeholder="Find" value={find} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setFind(e.target.value)} /></div>}
      </div>
      <div className="grid grid-cols-2 gap-[9px]">
        {photos.map((p) => { const e = project.elements[p.el], on = here.has(p.el); return e.type === 'image' && <button key={p.id} type="button" aria-label={`${on ? 'Select' : 'Add'} ${describe(e)}`} className="relative block h-[76px] overflow-hidden rounded-[7px]" {...(on ? {} : drag(p.id))} onClick={() => add(p)}><Thumb id={e.asset} className={cx('size-full object-cover', on && 'opacity-45')} />{on && mark}</button> })}
      </div>
      <div className="mt-[9px] grid gap-[9px]">
        {rest.map((p) => {
          const e = project.elements[p.el], on = here.has(p.el), words = hasText(e) || e.type === 'link'
          return (
            <button key={p.id} type="button" aria-label={`${on ? 'Select' : 'Add'} ${describe(e)}`} className={cx('relative block min-h-11 w-full overflow-hidden rounded-[7px] text-left text-[13.5px] leading-snug', !words && 'bg-fill')} style={e.type === 'note' ? { background: e.paper, color: e.color, borderRadius: 0 } : words ? { background: 'var(--c-fill)' } : undefined} {...(on ? {} : drag(p.id))} onClick={() => add(p)}>
              <span className={cx('block', on && 'opacity-45')}>{words ? <span className="flex items-center gap-2 p-3">{e.type === 'link' && <Link2 size={15} className="flex-none" />}<span className="line-clamp-2">{describe(e)}</span></span> : <ElementPicture project={project} p={p} w={186} h={58} />}</span>{on && mark}
            </button>
          )
        })}
      </div>
      {left > 0 && !q && <Button look="edge" size="sm" className="mt-3 w-full" onClick={fillPage}>Add everything that is missing</Button>}
    </aside>
  )
}
