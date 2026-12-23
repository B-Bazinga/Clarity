'use client'
// What is laid over the canvas while something is being changed in place.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Minus, Plus, RotateCcw } from 'lucide-react'
import type { Element, ImageElement, NoteElement, Placement, TextElement } from '@/features/document/types'
import { hasText } from '@/features/document/types'
import { plain } from '@/features/document/create'
import { textPad } from '@/features/scene/compose'
import { family, FONTS } from '@/features/scene/fonts'
import { makeCanvas, paint } from '@/features/scene/canvas'
import { arch, ellipse, rect } from '@/features/scene/path'
import { assetInfo, pictures } from '@/features/storage/assets'
import { photoBox } from '@/features/export/quality'
import { currentSurface, ed, heightsFor, useEditor } from '@/features/editor/store'
import { htmlToRuns, runsToHtml } from '@/features/editor/richtext'
import { Button, IconButton, Slide } from '@/components/ui/kit'

function usePlaced(id: string | null): { p: Placement; e: Element } | null {
  const project = useEditor((s) => s.project), surface = useEditor((s) => s.surface)
  if (!id || !project) return null
  const p = currentSurface({ project, surface })?.items.find((i) => i.id === id)
  return p ? { p, e: project.elements[p.el] } : null
}

/** A box that sits exactly on an element, following pan, zoom and turning. */
function OnTop({ p, children }: { p: Placement; children: React.ReactNode }) {
  const v = useEditor((s) => s.view)
  return (
    <div data-over className="absolute left-0 top-0" style={{ width: p.w, height: p.h, transformOrigin: '0 0', transform: `translate(${v.x + p.x * v.s}px,${v.y + p.y * v.s}px) scale(${v.s})` }}>
      <div className="absolute inset-0" style={{ transform: p.r ? `rotate(${p.r}deg)` : undefined }}>{children}</div>
    </div>
  )
}

export function TextEditor() {
  const id = useEditor((s) => s.editing), at = usePlaced(id)
  if (!at || !hasText(at.e)) return null
  return <TextBox key={id} p={at.p} e={at.e} />
}

function TextBox({ p, e }: { p: Placement; e: TextElement | NoteElement }) {
  const box = useRef<HTMLDivElement>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), first = useRef(e)
  const { size, phone } = useEditor((s) => s), done = useRef(false), here = useRef(false), last = useRef<HTMLDivElement | null>(null)

  const commit = useCallback(() => {
    clearTimeout(timer.current)
    const el = box.current ?? last.current, st = ed(), now = st.project?.elements[e.id]
    if (!el || !st.project || !hasText(now)) return
    const runs = htmlToRuns(el, now)
    if (JSON.stringify(runs) === JSON.stringify(now.runs)) return
    st.run({ type: 'TEXT_UPDATE', element: e.id, runs, heights: heightsFor(st.project, { ...now, runs }) }, 'Type', { key: `type:${e.id}` })
  }, [e.id])

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    commit()
    const st = ed(), now = st.project?.elements[e.id]
    if (now?.type === 'text' && !plain(now.runs).trim()) st.run({ type: 'ELEMENT_DELETE', surface: st.surface, ids: [p.id] }, 'Delete')
    if (ed().editing === p.id) ed().set({ editing: null })
  }, [commit, e.id, p.id])

  useLayoutEffect(() => {
    const el = box.current!
    here.current = true; last.current = el
    el.innerHTML = runsToHtml(first.current.runs, first.current)
    done.current = false
    el.focus({ preventScroll: true })
    const r = document.createRange(); r.selectNodeContents(el)
    // new text starts with everything chosen, so typing replaces the example
    const words = plain(first.current.runs)
    if (!['Headline', 'Subheading', 'Label'].includes(words)) r.collapse(false)
    const s = getSelection(); s?.removeAllRanges(); s?.addRange(r)
    // while developing, React takes this away and puts it back at once: only a real goodbye counts
    return () => { here.current = false; queueMicrotask(() => { if (!here.current) finish() }) }
  }, [finish])

  // if the page is about to go, the last letters go into the board before it is saved
  useEffect(() => {
    document.addEventListener('visibilitychange', commit, true); window.addEventListener('beforeunload', commit, true); window.addEventListener('pagehide', commit, true)
    return () => { document.removeEventListener('visibilitychange', commit, true); window.removeEventListener('beforeunload', commit, true); window.removeEventListener('pagehide', commit, true) }
  }, [commit])

  // on a phone the keyboard covers half the screen, so the text moves above it
  useEffect(() => {
    if (!phone) return
    const before = ed().view
    const lift = () => {
      const room = (window.visualViewport?.height ?? size.h) - 130, v = ed().view, y = v.y + p.y * v.s, h = Math.min(p.h * v.s, room * 0.7)
      const s = Math.max(v.s, Math.min(1.1, (size.w - 40) / p.w))
      if (s !== v.s || y + h > room || y < 110) ed().setView({ s, x: size.w / 2 - (p.x + p.w / 2) * s, y: 120 + Math.max(0, (room - 120 - p.h * s) / 2) - p.y * s })
    }
    const t = setTimeout(lift, 320)
    window.visualViewport?.addEventListener('resize', lift)
    return () => { clearTimeout(t); window.visualViewport?.removeEventListener('resize', lift); ed().setView(before) }
    // only when editing starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone])

  const pad = textPad(e, p.s, p.w), fs = e.size * p.s
  return (
    <OnTop p={p}>
      <div className="absolute inset-0 flex flex-col" style={{ minHeight: p.h, padding: pad, background: e.type === 'note' ? e.paper : e.bg, justifyContent: e.valign === 'middle' ? 'center' : e.valign === 'bottom' ? 'flex-end' : 'flex-start', outline: `${2 / ed().view.s}px solid #2B5BE3`, borderRadius: 2 }}>
        <div
          ref={box} contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-label={e.type === 'note' ? 'Note' : 'Text'} data-hint="Write something" spellCheck
          className="edit-text w-full"
          style={{ fontFamily: `${family(e.font)}, ${FONTS[e.font].fallback}`, fontSize: fs, fontWeight: e.weight, fontStyle: e.italic ? 'italic' : 'normal', color: e.color, textAlign: e.align, letterSpacing: `${e.ls}em`, lineHeight: e.lh, textDecoration: e.underline ? 'underline' : 'none', tabSize: `${fs * 3.2}px` }}
          onInput={() => { clearTimeout(timer.current); timer.current = setTimeout(commit, 350) }}
          onPaste={(ev) => { ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')) }}
          onKeyDown={(ev) => {
            ev.stopPropagation()
            if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); finish(); (document.querySelector('.canvas') as HTMLElement | null)?.focus() }
            if (ev.key === 'Tab' && !ev.shiftKey) { ev.preventDefault(); document.execCommand('insertText', false, '\t') }
          }}
          onBlur={(ev) => { if (!(ev.relatedTarget as HTMLElement | null)?.closest('[data-keep-editing]')) finish() }}
        />
      </div>
    </OnTop>
  )
}

/** Cropping: the photo moves and zooms inside its frame. */
export function CropEditor() {
  const id = useEditor((s) => s.cropping), at = usePlaced(id)
  if (!at || at.e.type !== 'image') return null
  return <CropBox key={id} p={at.p} e={at.e} />
}

function CropBox({ p, e }: { p: Placement; e: ImageElement }) {
  const [c, setC] = useState({ zoom: e.zoom, fx: e.fx, fy: e.fy }), [asset, setAsset] = useState<{ w: number; h: number } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null), v = useEditor((s) => s.view), size = useEditor((s) => s.size), latest = useRef(c)
  useEffect(() => { latest.current = c }, [c])
  const inner = photoBox(e, p.w, p.h), ox = (p.w - inner.w) / 2, oy = e.frame === 'polaroid' ? p.w * 0.045 : (p.h - inner.h) / 2
  useEffect(() => { void assetInfo(e.asset).then(setAsset) }, [e.asset])

  const clamp = useCallback((n: { zoom: number; fx: number; fy: number }) => {
    if (!asset) return n
    const k = Math.max(inner.w / asset.w, inner.h / asset.h) * n.zoom, hx = inner.w / k / asset.w / 2, hy = inner.h / k / asset.h / 2
    return { zoom: n.zoom, fx: Math.min(1 - hx, Math.max(hx, n.fx)), fy: Math.min(1 - hy, Math.max(hy, n.fy)) }
  }, [asset, inner.w, inner.h])
  const finish = useCallback((keep: boolean) => {
    const n = clamp(latest.current)
    if (keep && (n.zoom !== e.zoom || n.fx !== e.fx || n.fy !== e.fy)) ed().run({ type: 'CROP_UPDATE', element: e.id, ...n }, 'Crop')
    ed().set({ cropping: null })
  }, [clamp, e])

  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); finish(false) }
      if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); finish(true) }
      if (['+', '=', '-'].includes(ev.key)) { ev.preventDefault(); ev.stopPropagation(); setC((n) => clamp({ ...n, zoom: Math.min(8, Math.max(1, n.zoom * (ev.key === '-' ? 1 / 1.1 : 1.1))) })) }
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]
      if (step && !(ev.target as HTMLElement).closest('[role=slider]')) { ev.preventDefault(); ev.stopPropagation(); setC((n) => clamp({ ...n, fx: n.fx + step[0] * 0.01, fy: n.fy + step[1] * 0.01 })) }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [finish, clamp])

  // the whole photo, pale, with the kept part clear
  useEffect(() => {
    if (!asset) return
    const draw = () => {
      const el = canvas.current
      if (!el) return
      const r = window.devicePixelRatio || 1, full = makeCanvas(size.w * r, size.h * r)
      el.width = full.width; el.height = full.height
      const g = el.getContext('2d')!, n = clamp(c)
      g.setTransform(r, 0, 0, r, 0, 0)
      g.fillStyle = 'rgba(20,34,59,.55)'; g.fillRect(0, 0, size.w, size.h)
      g.translate(v.x, v.y); g.scale(v.s, v.s); g.translate(p.x + p.w / 2, p.y + p.h / 2); g.rotate((p.r * Math.PI) / 180); g.translate(-p.w / 2, -p.h / 2)
      const k = Math.max(inner.w / asset.w, inner.h / asset.h) * n.zoom, fx = e.flipX ? 1 - n.fx : n.fx, fy = e.flipY ? 1 - n.fy : n.fy
      const pic = pictures.get(e.asset, Math.max(asset.w, asset.h) * k * v.s * r, !!e.grey)
      if (pic) {
        g.save(); g.globalAlpha = 0.4
        g.translate(ox + inner.w / 2, oy + inner.h / 2); g.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1)
        g.drawImage(pic.image, -fx * asset.w * k, -fy * asset.h * k, asset.w * k, asset.h * k)
        g.restore()
      }
      const clip = e.frame === 'circle' ? ellipse(ox, oy, inner.w, inner.h) : e.frame === 'arch' ? arch(ox, oy, inner.w, inner.h) : rect(ox, oy, inner.w, inner.h, e.frame === 'none' ? e.radius ?? 0 : 0)
      paint(g, [
        { op: 'image', asset: e.asset, x: ox, y: oy, w: inner.w, h: inner.h, clip, zoom: n.zoom, fx: n.fx, fy: n.fy, flipX: !!e.flipX, flipY: !!e.flipY, grey: !!e.grey },
        { op: 'path', d: clip, stroke: '#FFFFFF', sw: 2 / v.s },
      ], pictures.get)
    }
    draw()
    return pictures.onChange(draw)
  }, [c, asset, v, size, p, e, inner.w, inner.h, ox, oy, clamp])

  const touches = useRef(new Map<number, { x: number; y: number }>()), hold = useRef<{ d: number; zoom: number } | null>(null)
  const drag = (ev: React.PointerEvent) => {
    const t = touches.current, old = t.get(ev.pointerId)
    if (!old || !asset) return
    const now = { x: ev.clientX, y: ev.clientY }
    t.set(ev.pointerId, now)
    if (t.size >= 2) {
      const [a, b] = [...t.values()], d = Math.hypot(a.x - b.x, a.y - b.y)
      hold.current ??= { d, zoom: c.zoom }
      const zoom = Math.min(8, Math.max(1, (hold.current.zoom * d) / Math.max(20, hold.current.d)))
      setC((n) => clamp({ ...n, zoom }))
      return
    }
    const a = (-p.r * Math.PI) / 180, dx = now.x - old.x, dy = now.y - old.y, k = Math.max(inner.w / asset.w, inner.h / asset.h) * c.zoom * v.s
    const mx = (dx * Math.cos(a) - dy * Math.sin(a)) * (e.flipX ? -1 : 1), my = (dx * Math.sin(a) + dy * Math.cos(a)) * (e.flipY ? -1 : 1)
    setC((n) => clamp({ ...n, fx: n.fx - mx / k / asset.w, fy: n.fy - my / k / asset.h }))
  }
  const lift = (ev: React.PointerEvent) => { touches.current.delete(ev.pointerId); hold.current = null }
  return (
    <div data-over className="fade-in absolute inset-0 z-30 cursor-grab touch-none active:cursor-grabbing" role="group" aria-label="Crop the photo"
      onPointerDown={(ev) => { if ((ev.target as HTMLElement).closest('.sheet')) return; ev.currentTarget.setPointerCapture(ev.pointerId); touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }) }}
      onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift} onDoubleClick={(ev) => { if (!(ev.target as HTMLElement).closest('.sheet')) finish(true) }}
      onWheel={(ev) => setC((n) => clamp({ ...n, zoom: Math.min(8, Math.max(1, n.zoom * Math.exp(-ev.deltaY * 0.0016))) }))}>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div className="sheet absolute bottom-6 left-1/2 flex w-[min(94vw,470px)] -translate-x-1/2 cursor-default items-center gap-3 px-4 py-3">
        <IconButton icon={Minus} label="Smaller" size={17} onClick={() => setC((n) => clamp({ ...n, zoom: Math.max(1, n.zoom / 1.15) }))} />
        <div className="grow"><Slide label="Zoom" min={100} max={800} value={Math.round(c.zoom * 100)} show={`${Math.round(c.zoom * 100)}%`} onChange={(z) => setC((n) => clamp({ ...n, zoom: z / 100 }))} /></div>
        <IconButton icon={Plus} label="Larger" size={17} onClick={() => setC((n) => clamp({ ...n, zoom: Math.min(8, n.zoom * 1.15) }))} />
        <IconButton icon={RotateCcw} label="Show the whole photo again" size={17} onClick={() => setC({ zoom: 1, fx: 0.5, fy: 0.5 })} />
        <Button look="ink" icon={Check} onClick={() => finish(true)}>Done</Button>
      </div>
    </div>
  )
}
