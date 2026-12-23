'use client'
import { useEffect } from 'react'
import { addFiles, addNote, addText, copyData, duplicate, group, nudge, pasteData, pasteWords, plainText, reorder, toggleLock, ungroup } from '@/features/editor/actions'
import { currentSurface, ed, removeSelection, selected } from '@/features/editor/store'
import { outline } from '@/features/document/geometry'
import { BOARD, UNITS_PER_MM, hasText } from '@/features/document/types'
import { clipboardMemory, isMac, rememberClip, selectAll } from './menus'

const inField = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input,textarea,[contenteditable=true],[role=dialog],[role=menu]')

/** Brings something into view if it is outside. */
function reveal(id: string) {
  const st = ed(), p = currentSurface(st)?.items.find((i) => i.id === id)
  if (!p) return
  const b = outline(p), v = st.view, x = b.x * v.s + v.x, y = b.y * v.s + v.y, w = b.w * v.s, h = b.h * v.s
  if (x < 100 || y < 90 || x + w > st.size.w - 40 || y + h > st.size.h - 90) st.setView({ s: v.s, x: st.size.w / 2 - (b.x + b.w / 2) * v.s, y: st.size.h / 2 - (b.y + b.h / 2) * v.s })
}

function scaleBy(k: number) {
  const st = ed(), s = selected().filter((x) => x.element.type !== 'connector')
  st.run({ type: 'ELEMENT_RESIZE', surface: st.surface, boxes: s.map(({ placement: p }) => ({ id: p.id, w: p.w * k, h: p.h * k, s: p.s * k, x: p.x + (p.w * (1 - k)) / 2, y: p.y + (p.h * (1 - k)) / 2 })) }, 'Resize', { key: `scale:${st.selection.join()}` })
}
function turnBy(d: number) {
  const st = ed()
  st.run({ type: 'ELEMENT_ROTATE', surface: st.surface, boxes: selected().filter((x) => x.element.type !== 'connector').map(({ placement: p }) => ({ id: p.id, r: p.r + d })) }, 'Turn', { key: `turn:${st.selection.join()}` })
}

export function useKeys(goExport: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const st = ed(), cmd = isMac() ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase()
      if (inField(e.target) || st.cropping) return
      const done = () => { e.preventDefault(); return true }
      if (cmd && !e.altKey) {
        if (k === 'z') { done(); if (e.shiftKey) st.redo(); else st.undo() }
        else if (k === 'y') { done(); st.redo() }
        else if (k === 'a') { done(); selectAll() }
        else if (k === 'd') { done(); duplicate() }
        else if (k === 'g') { done(); if (e.shiftKey) ungroup(); else group() }
        else if (k === 'l' && e.shiftKey) { done(); toggleLock() }
        else if (e.code === 'BracketRight') { done(); reorder(e.shiftKey ? 'front' : 'up') }
        else if (e.code === 'BracketLeft') { done(); reorder(e.shiftKey ? 'back' : 'down') }
        else if (k === '=' || k === '+') { done(); st.zoomBy(1.25) }
        else if (k === '-') { done(); st.zoomBy(0.8) }
        else if (k === '0') { done(); st.fit(true) }
        else if (k === 'e') { done(); goExport() }
        else if (k === 's') { done(); st.toast('Clarity saves by itself, on this device.') }
        return
      }
      if (e.altKey) {
        if ((k === 'arrowright' || k === 'arrowleft') && st.project) {
          done()
          const all = [BOARD, ...st.project.frames.map((f) => f.id)], i = all.indexOf(st.surface) + (k === 'arrowright' ? 1 : -1)
          if (all[i]) st.goTo(all[i])
        }
        return
      }
      const onCanvas = e.target === document.body || (e.target instanceof HTMLElement && e.target.classList.contains('canvas'))
      const has = st.selection.length > 0, step = (st.surface === BOARD ? 1 : UNITS_PER_MM / 2) * (e.shiftKey ? 10 : 1)
      if (k === 'escape') {
        if (st.tool !== 'move') st.set({ tool: 'move' })
        else if (has) st.select([])
        else if (st.panel) st.set({ panel: null })
      }
      if (!onCanvas) return
      if (k === '?' ) { done(); st.set({ dialog: 'shortcuts' }) }
      else if (k === '1') { done(); st.fit(true) }
      else if (k === '0') { done(); st.zoomBy(1 / st.view.s) }
      else if (k === 'tab' && (e.target as HTMLElement).classList.contains('canvas')) {
        // Tab goes through the things on the board, then on to the next control
        const items = currentSurface(st)?.items ?? [], order = [...items].filter((p) => st.project!.elements[p.el].type !== 'connector').sort((a, b) => a.y + a.h * 0.3 - (b.y + b.h * 0.3) || a.x - b.x)
        const at = order.findIndex((p) => p.id === st.selection[0]), next = order[at + (e.shiftKey ? -1 : 1)]
        if (next && !(at < 0 && e.shiftKey)) { done(); st.select([next.id]); reveal(next.id) } else st.select([])
      }
      else if (st.readOnly) return
      else if (k.startsWith('arrow')) {
        done()
        const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]!
        if (has) nudge(d[0] * step, d[1] * step); else st.setView({ ...st.view, x: st.view.x - d[0] * 60, y: st.view.y - d[1] * 60 })
      }
      else if (k === 'delete' || k === 'backspace') { done(); removeSelection() }
      else if (k === 'enter' && st.selection.length === 1) {
        const { placement: p, element: el } = selected()[0]
        done()
        if (p.locked) st.toast('This is locked. Unlock it first.')
        else if (hasText(el)) st.set({ editing: p.id })
        else if (el.type === 'image') st.set({ cropping: p.id })
        else if (el.type === 'link') st.set({ dialog: 'link' })
        else if (el.type === 'page') st.goTo(el.frame)
      }
      else if (has && k === 'r') { done(); turnBy(e.shiftKey ? -5 : 5) }
      else if (has && (k === '+' || k === '=')) { done(); scaleBy(1.05) }
      else if (has && k === '-') { done(); scaleBy(1 / 1.05) }
      else if (k === 'v') st.set({ tool: 'move' })
      else if (k === 'h') st.set({ tool: 'hand' })
      else if (k === 'c') st.set({ tool: 'connect', selection: [] })
      else if (k === 't') { done(); addText('paragraph', undefined, { edit: true, text: '' }) }
      else if (k === 'n') { done(); addNote(undefined, undefined, undefined, true) }
      else if (k === 'p') st.set({ panel: st.panel === 'photos' ? null : 'photos' })
      else if (k === 's') st.set({ panel: st.panel === 'shapes' ? null : 'shapes' })
    }
    const copy = (e: ClipboardEvent) => {
      if (inField(e.target) || ed().cropping) return
      const data = copyData()
      if (!data) return
      e.preventDefault()
      rememberClip(data)
      e.clipboardData?.setData('text/plain', plainText() || 'Clarity')
      e.clipboardData?.setData('text/html', `<meta charset="utf-8"><span data-clarity="${btoa(encodeURIComponent(data))}">${(plainText() || 'Clarity').replace(/</g, '&lt;')}</span>`)
      if (e.type === 'cut' && !ed().readOnly) removeSelection()
    }
    const paste = (e: ClipboardEvent) => {
      if (inField(e.target) || ed().readOnly || ed().cropping) return
      const d = e.clipboardData
      if (!d) return
      const files = [...d.files].filter((f) => f.type.startsWith('image/')), html = d.getData('text/html'), mine = html.match(/data-clarity="([^"]+)"/)
      if (mine) { e.preventDefault(); try { if (pasteData(decodeURIComponent(atob(mine[1])))) return } catch { /* falls through to plain text */ } }
      if (files.length) { e.preventDefault(); void addFiles(files); return }
      const text = d.getData('text/plain')
      if (text === 'Clarity' && clipboardMemory()) { e.preventDefault(); pasteData(clipboardMemory()!); return }
      if (text.trim()) { e.preventDefault(); pasteWords(text) }
    }
    window.addEventListener('keydown', key)
    document.addEventListener('copy', copy); document.addEventListener('cut', copy); document.addEventListener('paste', paste)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('copy', copy); document.removeEventListener('cut', copy); document.removeEventListener('paste', paste) }
  }, [goExport])
}
