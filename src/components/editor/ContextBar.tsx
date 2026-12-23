'use client'
import { AlignCenter, AlignLeft, AlignRight, ArrowUpToLine, Bold, BringToFront, ChevronsDown, ChevronsUp, Copy, Crop, Ellipsis, ExternalLink, FlipHorizontal2, Group, Italic, Lock, LockOpen, Minus, Pencil, Replace, SendToBack, Trash2, Underline, Ungroup } from 'lucide-react'
import { outline, union } from '@/features/document/geometry'
import { FILL_COLORS, INK_COLORS, NOTE_COLORS } from '@/features/document/styles'
import { BOARD, hasText, type Element, type TextElement, type NoteElement } from '@/features/document/types'
import { duplicate, flip, group, reorder, toggleLock, ungroup } from '@/features/editor/actions'
import { currentSurface, ed, removeSelection, restyleElements, useEditor } from '@/features/editor/store'
import { connectorCurve, connectorEnds, curveAt } from '@/features/document/geometry'
import { IconButton, Menu, Pop, Swatches } from '@/components/ui/kit'
import { contextItems, openLink } from './menus'

const Line = () => <i className="d" />

/** The colour a small bar can change for this kind of thing. */
export function mainColor(e: Element): { key: 'color' | 'paper' | 'fill' | 'stroke'; value?: string; colors: string[]; label: string } | null {
  switch (e.type) {
    case 'note': return { key: 'paper', value: e.paper, colors: NOTE_COLORS, label: 'Paper' }
    case 'text': return { key: 'color', value: e.color, colors: INK_COLORS, label: 'Colour' }
    case 'shape': return e.fill ? { key: 'fill', value: e.fill, colors: FILL_COLORS, label: 'Fill' } : { key: 'stroke', value: e.stroke, colors: FILL_COLORS, label: 'Line' }
    case 'line': case 'connector': return { key: 'stroke', value: e.stroke, colors: INK_COLORS, label: 'Colour' }
    case 'tape': case 'paper': return { key: 'color', value: e.color, colors: FILL_COLORS, label: 'Colour' }
    case 'sticker': return e.ref.startsWith('cut-') ? null : { key: 'color', value: e.color, colors: INK_COLORS, label: 'Colour' }
    default: return null
  }
}

export function ContextBar() {
  const project = useEditor((s) => s.project), surfaceId = useEditor((s) => s.surface), selection = useEditor((s) => s.selection), view = useEditor((s) => s.view), size = useEditor((s) => s.size)
  const hidden = useEditor((s) => s.busy || !!s.cropping || s.readOnly || s.tool !== 'move'), editing = useEditor((s) => s.editing), panel = useEditor((s) => s.panel)
  if (!project || hidden || !selection.length) return null
  const surface = currentSurface({ project, surface: surfaceId })!
  const items = surface.items.filter((p) => selection.includes(p.id))
  if (!items.length) return null
  const els = items.map((p) => project.elements[p.el]), e = items.length === 1 ? els[0] : null
  let box = union(items.filter((_, i) => els[i].type !== 'connector').map(outline))
  if (e?.type === 'connector') {
    const ends = connectorEnds(surface.items, e)
    if (!ends) return null
    const m = curveAt(connectorCurve(ends[0], ends[1], e.straight), 0.5)
    box = { x: m.x, y: m.y, w: 0, h: 0 }
  }
  if (!box) return null
  const left = panel ? 440 : surfaceId !== BOARD ? 336 : 104, right = size.w - 318
  const x = Math.min(Math.max((box.x + box.w / 2) * view.s + view.x, left + 150), right - 150)
  const top = box.y * view.s + view.y, bottom = (box.y + box.h) * view.s + view.y
  const above = top - 60 > 80, y = above ? top - 58 : bottom + 64 < size.h - 96 ? bottom + 54 : 84
  const locked = items.every((p) => p.locked), grouped = items.length > 1 && !!items[0].group && items.every((p) => p.group === items[0].group)
  const color = e && mainColor(e), onPage = surfaceId !== BOARD
  const texty = els.every(hasText) ? (els as (TextElement | NoteElement)[]) : null
  const ids = els.map((x) => x.id)

  return (
    <div data-keep-editing role="toolbar" aria-label="For what you selected" className="ctx fade-in absolute z-20" style={{ left: x, top: y, transform: 'translateX(-50%)' }} onMouseDown={(ev) => { if (editing) ev.preventDefault() }}>
      {locked ? <button type="button" className="w" onClick={toggleLock}><LockOpen size={17} />Unlock</button> : <>
        {color && <Pop width={262} trigger={<button type="button" className="w" aria-label={color.label}><i className="size-[18px] rounded-full shadow-[0_0_0_1.5px_rgb(255_255_255/.55)]" style={{ background: color.value }} /></button>}>
          <p className="lab mb-3">{color.label}</p><Swatches label={color.label} colors={color.colors} value={color.value} onChange={(c) => c && restyleElements(ids, { [color.key]: c }, 'Colour', 'color')} />
        </Pop>}
        {e?.type === 'image' && <>
          <IconButton icon={Crop} label="Crop" keys="Enter" size={18} onClick={() => ed().set({ cropping: items[0].id })} />
          <IconButton icon={FlipHorizontal2} label="Flip" size={18} onClick={() => flip('flipX')} />
          <IconButton icon={Replace} label="Swap photo" size={18} onClick={() => ed().set({ dialog: 'swap' })} />
        </>}
        {texty && <>
          {color && <Line />}
          <IconButton icon={Bold} label="Bold" on={texty.every((t) => t.weight >= 600)} size={17} onClick={() => { if (editing) document.execCommand('bold'); else restyleElements(ids, { weight: texty.every((t) => t.weight >= 600) ? 400 : 600 }, 'Bold') }} />
          <IconButton icon={Italic} label="Italic" on={texty.every((t) => t.italic)} size={17} onClick={() => { if (editing) document.execCommand('italic'); else restyleElements(ids, { italic: !texty.every((t) => t.italic) }, 'Italic') }} />
          <IconButton icon={Underline} label="Underline" on={texty.every((t) => t.underline)} size={17} onClick={() => { if (editing) document.execCommand('underline'); else restyleElements(ids, { underline: !texty.every((t) => t.underline) }, 'Underline') }} />
          <IconButton icon={texty[0].align === 'center' ? AlignCenter : texty[0].align === 'right' ? AlignRight : AlignLeft} label="Alignment" size={17} onClick={() => restyleElements(ids, { align: texty[0].align === 'left' ? 'center' : texty[0].align === 'center' ? 'right' : 'left' }, 'Alignment')} />
        </>}
        {e?.type === 'link' && <><IconButton icon={ExternalLink} label="Open the link" size={18} onClick={() => openLink(e.url)} /><IconButton icon={Pencil} label="Change the link" size={17} onClick={() => ed().set({ dialog: 'link' })} /></>}
        {e?.type === 'page' && <button type="button" className="w" onClick={() => ed().goTo(e.frame)}>Open this page</button>}
        {items.length > 1 && (grouped ? <button type="button" className="w" onClick={ungroup}><Ungroup size={17} />Ungroup</button> : <button type="button" className="w" onClick={group}><Group size={17} />Group</button>)}
        {(color || texty || e?.type === 'image' || items.length > 1 || e?.type === 'link' || e?.type === 'page') && <Line />}
        {e?.type !== 'connector' && <>
          <Menu side="top" align="center" trigger={<button type="button" className="ib" aria-label="Order"><BringToFront size={18} strokeWidth={1.75} /></button>} items={[
            { label: 'To the front', icon: ArrowUpToLine, run: () => reorder('front') }, { label: 'Forward', icon: ChevronsUp, run: () => reorder('up') },
            { label: 'Backward', icon: ChevronsDown, run: () => reorder('down') }, { label: 'To the back', icon: SendToBack, run: () => reorder('back') }]} />
          <IconButton icon={Lock} label="Lock" size={18} onClick={toggleLock} />
          <IconButton icon={Copy} label="Duplicate" size={18} onClick={() => duplicate()} />
          <Line />
        </>}
        {onPage ? <button type="button" className="w" onClick={removeSelection}><Minus size={17} />Take off this page</button> : <IconButton icon={Trash2} label="Delete" keys="Del" size={18} onClick={removeSelection} />}
        {items.length === 1 && e?.type !== 'connector' && <Menu side="top" align="end" trigger={<button type="button" className="ib" aria-label="More"><Ellipsis size={18} /></button>} items={contextItems({ x: 0, y: 0 })} />}
      </>}
    </div>
  )
}
