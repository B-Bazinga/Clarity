import { ArrowDownToLine, ArrowUpToLine, BoxSelect, ChevronsDown, ChevronsUp, ClipboardPaste, Copy, CopyPlus, Crop, ExternalLink, FlipHorizontal2, FlipVertical2, Frame, Group, Lock, LockOpen, Maximize, Minus, Pencil, Replace, Trash2, Type, StickyNote, Ungroup } from 'lucide-react'
import type { MenuItem } from '@/components/ui/kit'
import { addNote, addText, copyData, duplicate, flip, group, pasteData, plainText, reorder, toggleLock, ungroup } from '@/features/editor/actions'
import { currentSurface, ed, removeSelection, selected } from '@/features/editor/store'
import { BOARD, hasText } from '@/features/document/types'

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const mod = (k: string) => (isMac() ? `⌘${k}` : `Ctrl+${k}`)

let memory: string | null = null
export async function copySelection(cut = false) {
  const data = copyData()
  if (!data) return
  memory = data
  const text = plainText()
  if (text) await navigator.clipboard?.writeText(text).catch(() => {})
  if (cut) removeSelection()
}
export const clipboardMemory = () => memory
export const rememberClip = (d: string) => { memory = d }

export function openLink(url: string) {
  try { const u = new URL(url); if (/^https?:$/.test(u.protocol)) window.open(u.href, '_blank', 'noopener,noreferrer') } catch { ed().toast('This link is not a web address.') }
}

export function selectAll() {
  const st = ed(), s = currentSurface(st)
  if (s) st.select(s.items.filter((p) => !p.locked && st.project!.elements[p.el].type !== 'connector').map((p) => p.id))
}

/** The menu on the right mouse button. */
export function contextItems(at: { x: number; y: number }): (MenuItem | false)[] {
  const st = ed(), s = selected()
  if (st.readOnly) return [{ label: 'Show everything', icon: Maximize, run: () => st.fit(true) }]
  if (!s.length) return [
    { label: 'Write here', icon: Type, keys: 'T', run: () => addText('paragraph', at, { edit: true, text: '' }) },
    { label: 'Add a note here', icon: StickyNote, keys: 'N', run: () => addNote(undefined, at, undefined, true) },
    !!memory && { label: 'Paste', icon: ClipboardPaste, keys: mod('V'), run: () => { if (memory) pasteData(memory, at) } },
    '-',
    { label: 'Select everything', icon: BoxSelect, keys: mod('A'), run: selectAll },
    { label: 'Show everything', icon: Maximize, keys: '1', run: () => st.fit(true) },
  ]
  const one = s.length === 1 ? s[0] : null, e = one?.element, locked = s.every((x) => x.placement.locked), grouped = !!s[0].placement.group && s.every((x) => x.placement.group === s[0].placement.group)
  const line = e?.type === 'connector'
  return [
    !!one && !locked && hasText(e) && { label: 'Edit the words', icon: Pencil, keys: 'Enter', run: () => st.set({ editing: one.placement.id }) },
    !locked && e?.type === 'image' && { label: 'Crop', icon: Crop, keys: 'Enter', run: () => st.set({ cropping: one!.placement.id }) },
    !locked && e?.type === 'image' && { label: 'Swap photo', icon: Replace, run: () => st.set({ dialog: 'swap' }) },
    !locked && e?.type === 'image' && { label: 'Flip across', icon: FlipHorizontal2, run: () => flip('flipX') },
    !locked && e?.type === 'image' && { label: 'Flip down', icon: FlipVertical2, run: () => flip('flipY') },
    e?.type === 'link' && { label: 'Open the link', icon: ExternalLink, run: () => openLink(e.url) },
    e?.type === 'link' && { label: 'Change the link', icon: Pencil, run: () => st.set({ dialog: 'link' }) },
    !!e && ['image', 'text', 'note', 'link'].includes(e.type) && '-',
    !line && { label: 'Copy', icon: Copy, keys: mod('C'), run: () => void copySelection() },
    !line && { label: 'Duplicate', icon: CopyPlus, keys: mod('D'), run: () => duplicate() },
    !line && '-',
    { label: 'To the front', icon: ArrowUpToLine, keys: mod('Shift+]'), run: () => reorder('front') },
    { label: 'Forward', icon: ChevronsUp, keys: mod(']'), run: () => reorder('up') },
    { label: 'Backward', icon: ChevronsDown, keys: mod('['), run: () => reorder('down') },
    { label: 'To the back', icon: ArrowDownToLine, keys: mod('Shift+['), run: () => reorder('back') },
    '-',
    s.length > 1 && !grouped && { label: 'Group', icon: Group, keys: mod('G'), run: group },
    s.some((x) => x.placement.group) && { label: 'Ungroup', icon: Ungroup, keys: mod('Shift+G'), run: ungroup },
    !line && { label: locked ? 'Unlock' : 'Lock', icon: locked ? LockOpen : Lock, keys: mod('Shift+L'), run: toggleLock },
    st.surface === BOARD && !line && { label: 'Make a print frame of this', icon: Frame, run: () => st.set({ dialog: 'frame' }) },
    '-',
    st.surface === BOARD ? { label: 'Delete', icon: Trash2, keys: 'Del', bad: true, off: locked, run: removeSelection } : { label: 'Take off this page', icon: Minus, keys: 'Del', off: locked, run: removeSelection },
  ]
}
