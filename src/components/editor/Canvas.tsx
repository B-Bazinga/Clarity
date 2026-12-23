'use client'
// The live board. Konva draws and gives the resize handles; everything it shows
// comes from the document, and every change goes back as a command.
import Konva from 'konva'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Layer, Shape, Stage, Transformer } from 'react-konva'
import type { Box, Element, Id, Placement, Project, Surface } from '@/features/document/types'
import { UNITS_PER_MM, hasText } from '@/features/document/types'
import { center, connectorCurve, connectorEnds, curveDistance, getSurface, inside, isFrame, outline, overlaps, pageBox, union, type Point } from '@/features/document/geometry'
import type { BoxPatch } from '@/features/document/commands'
import { composeBackground, composeContents, connectorOps, facesNeeded, fontsChanged, textHeight } from '@/features/scene/compose'
import { forgetMeasurements, measurer, paint, trace } from '@/features/scene/canvas'
import { loadFaces } from '@/features/scene/fonts'
import { pictures } from '@/features/storage/assets'
import { addFiles, addText, duplicate, setConnector } from '@/features/editor/actions'
import { currentSurface, ed, useEditor, withGroups, type View } from '@/features/editor/store'
import { snapBox, snapEdge, targets, type Guide, type Targets } from '@/features/editor/snap'

const PICK = '#2B5BE3', GUIDE = '#E0357A'
type Ctx = CanvasRenderingContext2D
const native = (c: Konva.Context) => (c as unknown as { _context: Ctx })._context

/** Places as they are on screen right now, which during a drag is ahead of the document. */
type Live = Map<Id, Placement>

const Item = memo(function Item({ p, e, project, surface, live, hidden }: { p: Placement; e: Element; project: Project; surface: Surface; live: Live; hidden: boolean }) {
  const draw = useCallback((c: Konva.Context, node: Konva.Shape) => {
    const ctx = native(c)
    if (e.type === 'connector') {
      const ends = connectorEnds(surface.items, e)
      if (!ends) return
      ctx.globalAlpha *= e.opacity ?? 1
      paint(ctx, connectorOps(e, live.get(ends[0].id) ?? ends[0], live.get(ends[1].id) ?? ends[1]), pictures.get)
      return
    }
    const w = node.width(), h = node.height(), s = (node.getAttr('ts') as number) ?? p.s
    // skip what is out of sight
    const { view, size } = ed(), r = Math.hypot(w, h) / 2 + 70, x = node.x() * view.s + view.x, y = node.y() * view.s + view.y
    if (x + r * view.s < 0 || y + r * view.s < 0 || x - r * view.s > size.w || y - r * view.s > size.h) return
    const ops = composeContents(project, { ...p, w, h, s }, measurer), a = e.opacity ?? 1
    paint(ctx, a < 1 ? [{ op: 'group', ops, x: 0, y: 0, r: 0, k: 1, alpha: a, w, h }] : ops, pictures.get)
  }, [e, p, project, surface, live])
  return <Shape id={p.id} visible={!hidden} x={p.x + p.w / 2} y={p.y + p.h / 2} offsetX={p.w / 2} offsetY={p.h / 2} width={p.w} height={p.h} rotation={p.r} ts={p.s} sceneFunc={draw} listening={false} perfectDrawEnabled={false} />
},
  // Only page cards depend on the whole project.
  (a, b) => a.p === b.p && a.e === b.e && a.hidden === b.hidden && (a.e.type !== 'connector' || a.surface === b.surface) && (a.e.type !== 'page' || a.project === b.project))

let turnIcon: HTMLCanvasElement | null = null
function rotateIcon(): HTMLCanvasElement {
  if (!turnIcon) {
    turnIcon = document.createElement('canvas'); turnIcon.width = turnIcon.height = 52
    const g = turnIcon.getContext('2d')!
    g.scale(2, 2); g.fillStyle = '#fff'; g.fillRect(0, 0, 26, 26)
    g.strokeStyle = PICK; g.lineWidth = 1.7; g.lineCap = 'round'; g.lineJoin = 'round'
    g.beginPath(); g.arc(13, 13, 5.2, -0.5, Math.PI * 1.62); g.stroke()
    g.beginPath(); g.moveTo(18.4, 6.6); g.lineTo(18.2, 10.6); g.lineTo(14.2, 10.4); g.stroke()
  }
  return turnIcon
}

type Drag =
  | { kind: 'pan'; id: number; sx: number; sy: number; view: View; moved: boolean; hit: Id | null; touch: boolean }
  | { kind: 'move'; id: number; start: Point; ids: Id[]; from: Map<Id, Placement>; box: Box; targets: Targets; moved: boolean; toggle: Id | null; copy: boolean }
  | { kind: 'box'; id: number; start: Point; base: Id[]; moved: boolean }
  | { kind: 'connect'; id: number; from: Id; start: Point }
type Pinch = { d: number; mid: Point; view: View }

export function Canvas() {
  const project = useEditor((s) => s.project)!, surfaceId = useEditor((s) => s.surface), selection = useEditor((s) => s.selection)
  const size = useEditor((s) => s.size), tool = useEditor((s) => s.tool), editing = useEditor((s) => s.editing), cropping = useEditor((s) => s.cropping)
  const phone = useEditor((s) => s.phone), readOnly = useEditor((s) => s.readOnly)
  const surface = getSurface(project, surfaceId) ?? project.board
  const frame = isFrame(surface) ? surface : null

  const holder = useRef<HTMLDivElement>(null), stage = useRef<Konva.Stage>(null), content = useRef<Konva.Layer>(null), over = useRef<Konva.Layer>(null), tr = useRef<Konva.Transformer>(null)
  const [live] = useState<Live>(() => new Map())
  const drag = useRef<Drag | null>(null), pinch = useRef<Pinch | null>(null), fingers = useRef(new Map<number, Point>()), press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const guides = useRef<Guide[]>([]), marquee = useRef<Box | null>(null), wire = useRef<{ from: Id; to: Point; over: Id | null } | null>(null), hover = useRef<Id | null>(null)
  const lastTap = useRef({ t: 0, x: 0, y: 0 }), space = useRef(false), resize = useRef<Targets | null>(null)
  const [cursor, setCursor] = useState('default'), [dropping, setDropping] = useState(false)

  const redraw = useCallback(() => { content.current?.batchDraw() }, [])
  const redrawTop = useCallback(() => { over.current?.batchDraw() }, [])

  // ---- size, view, pictures, fonts
  useEffect(() => {
    const el = holder.current!
    const measure = () => { const r = el.getBoundingClientRect(), first = !ed().size.w; ed().set({ size: { w: r.width, h: r.height } }); if (first) ed().fit() }
    measure()
    const o = new ResizeObserver(measure)
    o.observe(el)
    return () => { o.disconnect(); ed().set({ size: { w: 0, h: 0 } }) }
  }, [])
  useEffect(() => {
    const apply = (v: View) => { const s = stage.current; if (!s) return; s.scale({ x: v.s, y: v.s }); s.position({ x: v.x, y: v.y }); s.batchDraw(); holder.current!.dataset.view = `${v.s},${v.x},${v.y}` }
    apply(ed().view)
    return useEditor.subscribe((s, old) => { if (s.view !== old.view) apply(s.view) })
  }, [size.w])
  useEffect(() => pictures.onChange(redraw), [redraw])
  useEffect(() => {
    let on = true
    void loadFaces(facesNeeded(project)).then((fresh) => { if (fresh && on) { forgetMeasurements(); fontsChanged(); redraw() } })
    return () => { on = false }
  }, [project, redraw])
  useEffect(redraw, [surface.bg, redraw])

  // ---- resize handles
  const chosen = useMemo(() => surface.items.filter((p) => selection.includes(p.id) && project.elements[p.el]?.type !== 'connector'), [surface, selection, project])
  const only = chosen.length === 1 ? project.elements[chosen[0].el] : null
  const locked = chosen.some((p) => p.locked)
  const grouped = chosen.length > 1 && !!chosen[0].group && chosen.every((p) => p.group === chosen[0].group)
  const anchors = useMemo(() => {
    if (locked || readOnly) return []
    const c = ['top-left', 'top-right', 'bottom-left', 'bottom-right'], x = ['middle-left', 'middle-right'], y = ['top-center', 'bottom-center']
    if (!only) return c
    if (only.type === 'line') return x
    if (only.type === 'text') return [...c, ...x]
    if (only.type === 'page' || only.type === 'sticker') return c
    return [...c, ...x, ...y]
  }, [only, locked, readOnly])
  useEffect(() => {
    const t = tr.current, s = stage.current
    if (!t || !s) return
    t.nodes(editing || cropping ? [] : chosen.map((p) => s.findOne(`#${p.id}`)).filter((n): n is Konva.Shape => !!n))
    t.moveToTop()
    redrawTop()
  }, [chosen, editing, cropping, redrawTop, size.w])

  const sync = useCallback((ids: Iterable<Id>) => {
    const s = currentSurface(ed())
    for (const id of ids) {
      const p = s?.items.find((i) => i.id === id), n = stage.current?.findOne(`#${id}`)
      live.delete(id)
      if (p && n) n.setAttrs({ x: p.x + p.w / 2, y: p.y + p.h / 2, offsetX: p.w / 2, offsetY: p.h / 2, width: p.w, height: p.h, rotation: p.r, scaleX: 1, scaleY: 1, ts: p.s })
    }
    tr.current?.forceUpdate()
    redraw(); redrawTop()
  }, [live, redraw, redrawTop])

  const placementOf = (n: Konva.Node, p: Placement): Placement => ({ ...p, w: n.width(), h: n.height(), x: n.x() - n.width() / 2, y: n.y() - n.height() / 2, r: n.rotation(), s: n.getAttr('ts') as number })
  const others = useCallback((ids: Id[]): Targets => {
    const st = ed(), s = currentSurface(st)!, not = new Set(ids), v = st.view
    const seen: Box = { x: -v.x / v.s, y: -v.y / v.s, w: st.size.w / v.s, h: st.size.h / v.s }
    const boxes = s.items.filter((p) => !not.has(p.id) && st.project!.elements[p.el].type !== 'connector').map(outline).filter((b) => overlaps(b, seen))
    return targets(boxes, isFrame(s) ? pageBox(s) : undefined, isFrame(s) ? s.margin * UNITS_PER_MM : 0)
  }, [])

  const onTransform = useCallback(() => {
    const t = tr.current!, anchor = t.getActiveAnchor(), st = ed(), s = currentSurface(st)!
    for (const n of t.nodes()) {
      const p = s.items.find((i) => i.id === n.id())
      if (!p) continue
      const e = st.project!.elements[p.el], kx = n.scaleX(), ky = n.scaleY()
      let w = Math.max(6, n.width() * Math.abs(kx)), h = Math.max(6, n.height() * Math.abs(ky)), ts = n.getAttr('ts') as number
      const side = anchor?.startsWith('middle') || anchor?.endsWith('center')
      if (e.type === 'line') h = n.height()
      else if (!side && anchor !== 'rotater') { const k = Math.min(Math.abs(kx), Math.abs(ky)); ts *= k }
      if (hasText(e) && anchor !== 'rotater') {
        const need = textHeight(e, w, ts, measurer)
        if (e.type === 'text') {
          if (!side) w = Math.max(w, 10)
          const dh = need - h, a = (n.rotation() * Math.PI) / 180
          // keep the top edge where it is while words wrap
          if (side) n.position({ x: n.x() - (Math.sin(a) * dh) / 2, y: n.y() + (Math.cos(a) * dh) / 2 })
          h = need
        }
      }
      n.setAttrs({ width: w, height: h, offsetX: w / 2, offsetY: h / 2, scaleX: 1, scaleY: 1, ts })
      live.set(p.id, placementOf(n, p))
    }
    redraw()
  }, [live, redraw])
  const onTransformEnd = useCallback(() => {
    const t = tr.current!, st = ed(), s = currentSurface(st)!, turned = t.getActiveAnchor() === 'rotater'
    const boxes: BoxPatch[] = t.nodes().flatMap((n) => { const p = s.items.find((i) => i.id === n.id()); if (!p) return []; const q = placementOf(n, p); return [{ id: p.id, x: q.x, y: q.y, w: q.w, h: q.h, r: q.r, s: q.s }] })
    resize.current = null; guides.current = []
    st.set({ busy: false })
    st.run({ type: turned ? 'ELEMENT_ROTATE' : 'ELEMENT_RESIZE', surface: st.surface, boxes }, turned ? 'Turn' : 'Resize')
    sync(boxes.map((b) => b.id))
  }, [sync])

  // ---- finding things under the pointer
  const toWorld = (q: Point): Point => { const v = ed().view; return { x: (q.x - v.x) / v.s, y: (q.y - v.y) / v.s } }
  const local = (e: { clientX: number; clientY: number }): Point => { const r = holder.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const hitTest = useCallback((q: Point, touch = false): Id | null => {
    const st = ed(), s = currentSurface(st)!, slack = (touch ? 10 : 4) / st.view.s
    for (let i = s.items.length - 1; i >= 0; i--) {
      const p = s.items[i], e = st.project!.elements[p.el]
      if (e.type === 'connector') {
        const ends = connectorEnds(s.items, e)
        if (ends && curveDistance(connectorCurve(ends[0], ends[1], e.straight), q) < Math.max(e.strokeW, slack * 2)) return p.id
      } else if (inside(q, p, e.type === 'line' ? slack * 1.5 : slack * 0.5)) return p.id
    }
    return null
  }, [])

  // lets the right mouse button find things as well
  useEffect(() => { (holder.current as (HTMLElement & { hitAt?: typeof hitTest }) | null)!.hitAt = hitTest }, [hitTest])

  // ---- pointer
  const cancel = useCallback(() => {
    const d = drag.current
    clearTimeout(press.current)
    drag.current = null; marquee.current = null; wire.current = null; guides.current = []
    if (d?.kind === 'move') sync(d.from.keys())
    ed().set({ busy: false }); redraw(); redrawTop()
  }, [redraw, redrawTop, sync])

  const down = (e: React.PointerEvent) => {
    const st = ed()
    if (st.cropping || (e.target as HTMLElement).closest('[data-over]')) return
    const q = local(e), w = toWorld(q), touch = e.pointerType === 'touch'
    if (st.editing) { (document.activeElement as HTMLElement | null)?.blur(); if (!touch) st.set({ editing: null }) }
    if (touch) {
      fingers.current.set(e.pointerId, q)
      if (fingers.current.size === 2) {
        cancel(); tr.current?.stopTransform()
        const [a, b] = [...fingers.current.values()]
        pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: st.view }
        return
      }
      if (fingers.current.size > 2) return
    }
    if (e.button === 2) return
    // the handles look after themselves
    const s = stage.current!
    if (s.getIntersection(q)?.getParent()?.getClassName() === 'Transformer') { resize.current = others(st.selection); return }
    holder.current!.setPointerCapture(e.pointerId)
    holder.current!.focus({ preventScroll: true })
    const hit = hitTest(w, touch)
    const pan = (h: Id | null = hit): Drag => ({ kind: 'pan', id: e.pointerId, sx: q.x, sy: q.y, view: st.view, moved: false, hit: h, touch })
    if (e.button === 1 || space.current || st.tool === 'hand' || st.readOnly) { drag.current = pan(st.readOnly && !space.current ? hit : null); setCursor('grabbing'); return }
    if (st.tool === 'connect') {
      if (hit && currentSurface(st)!.items.find((p) => p.id === hit) && st.project!.elements[currentSurface(st)!.items.find((p) => p.id === hit)!.el].type !== 'connector') {
        drag.current = { kind: 'connect', id: e.pointerId, from: hit, start: q }
        if (!wire.current) wire.current = { from: hit, to: w, over: null }
        else if (wire.current.from !== hit) { setConnector(wire.current.from, hit); drag.current = null; wire.current = null; st.set({ tool: 'move' }) }
      } else { wire.current = null; st.set({ tool: 'move' }) }
      redrawTop()
      return
    }
    const items = currentSurface(st)!.items, was = !!hit && st.selection.includes(hit)
    if (touch && !was) {
      // an element must be chosen first; until then one finger moves the board
      drag.current = pan()
      if (hit) press.current = setTimeout(() => {
        if (drag.current?.kind !== 'pan' || drag.current.moved) return
        drag.current = null
        navigator.vibrate?.(12)
        ed().select([...ed().selection, ...withGroups(currentSurface(ed())!.items, [hit])]); ed().set({ multi: true })
      }, 450)
      return
    }
    if (!hit) {
      if (!e.shiftKey) st.select([])
      drag.current = { kind: 'box', id: e.pointerId, start: w, base: e.shiftKey ? st.selection : [], moved: false }
      return
    }
    let ids = st.selection, toggle: Id | null = null
    if (e.shiftKey || (touch && st.multi)) { if (was) toggle = hit; else ids = [...ids, ...withGroups(items, [hit])] } else if (!was) ids = withGroups(items, [hit])
    if (ids !== st.selection) st.select(ids)
    const free = items.filter((p) => ids.includes(p.id) && !p.locked && st.project!.elements[p.el].type !== 'connector')
    if (!free.length) { drag.current = null; return }
    drag.current = { kind: 'move', id: e.pointerId, start: w, ids: free.map((p) => p.id), from: new Map(free.map((p) => [p.id, p])), box: union(free.map(outline))!, targets: { x: [], y: [] }, moved: false, toggle, copy: e.altKey }
  }

  const move = (e: React.PointerEvent) => {
    const q = local(e), st = ed()
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, q)
    if (pinch.current && fingers.current.size >= 2) {
      const [a, b] = [...fingers.current.values()], p = pinch.current, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const s = Math.min(8, Math.max(0.04, (p.view.s * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, p.d)))
      st.setView({ s, x: mid.x - ((p.mid.x - p.view.x) * s) / p.view.s, y: mid.y - ((p.mid.y - p.view.y) * s) / p.view.s })
      return
    }
    const w = toWorld(q), d = drag.current
    if (!d || d.id !== e.pointerId) {
      if (e.pointerType === 'mouse' && !e.buttons) {
        const over = st.cropping || st.editing ? null : hitTest(w)
        setCursor(st.tool === 'hand' || space.current ? 'grab' : st.tool === 'connect' ? 'crosshair' : over ? 'move' : 'default')
        if (over !== hover.current) { hover.current = over; redrawTop() }
        if (st.tool === 'connect' && wire.current) { wire.current.to = w; wire.current.over = over; redrawTop() }
      }
      return
    }
    if (d.kind === 'pan') {
      const dx = q.x - d.sx, dy = q.y - d.sy
      if (!d.moved && Math.hypot(dx, dy) < (d.touch ? 9 : 3)) return
      if (!d.moved) { d.moved = true; clearTimeout(press.current) }
      st.setView({ s: d.view.s, x: d.view.x + dx, y: d.view.y + dy })
    } else if (d.kind === 'connect') {
      const over = hitTest(w)
      wire.current = { from: d.from, to: w, over: over !== d.from ? over : null }
      redrawTop()
    } else if (d.kind === 'box') {
      if (!d.moved && Math.hypot(w.x - d.start.x, w.y - d.start.y) * st.view.s < 4) return
      d.moved = true
      const b = { x: Math.min(w.x, d.start.x), y: Math.min(w.y, d.start.y), w: Math.abs(w.x - d.start.x), h: Math.abs(w.y - d.start.y) }
      marquee.current = b
      const items = currentSurface(st)!.items, inBox = items.filter((p) => !p.locked && st.project!.elements[p.el].type !== 'connector' && overlaps(outline(p), b)).map((p) => p.id)
      st.select([...d.base, ...withGroups(items, inBox)])
      if (!st.busy) st.set({ busy: true })
      redrawTop()
    } else {
      let dx = w.x - d.start.x, dy = w.y - d.start.y
      if (!d.moved) {
        if (Math.hypot(dx, dy) * st.view.s < (e.pointerType === 'touch' ? 6 : 3)) return
        d.moved = true
        if (d.copy) {
          // a copy is dragged away and the original stays
          st.select(d.ids); duplicate(0, 0)
          const now = ed(), made = currentSurface(now)!.items.filter((p) => now.selection.includes(p.id))
          d.ids = made.map((p) => p.id); d.from = new Map(made.map((p) => [p.id, p]))
        }
        d.targets = others(d.ids)
        st.set({ busy: true })
      }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
      const pr = st.project!, pat = currentSurface(st)!.bg.pattern
      guides.current = []
      if (pr.snap && !e.ctrlKey && !e.metaKey) {
        const r = snapBox({ ...d.box, x: d.box.x + dx, y: d.box.y + dy }, d.targets, 6 / st.view.s, pat === 'dots' || pat === 'grid' ? 32 : undefined)
        if (!(e.shiftKey && dx === 0)) dx += r.dx
        if (!(e.shiftKey && dy === 0)) dy += r.dy
        if (pr.guides) guides.current = r.guides
      }
      for (const [id, p] of d.from) {
        const next = { ...p, x: p.x + dx, y: p.y + dy }
        live.set(id, next)
        stage.current!.findOne(`#${id}`)?.position(center(next))
      }
      tr.current?.forceUpdate()
      redraw(); redrawTop()
    }
  }

  const up = (e: React.PointerEvent) => {
    clearTimeout(press.current)
    fingers.current.delete(e.pointerId)
    if (pinch.current) { if (fingers.current.size < 2) pinch.current = null; drag.current = null; return }
    const d = drag.current, st = ed(), q = local(e), w = toWorld(q)
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    let still = true
    if (d.kind === 'pan') {
      still = !d.moved
      setCursor(space.current ? 'grab' : 'default')
      if (still && (d.touch || st.readOnly)) {
        const items = currentSurface(st)!.items
        if (!d.hit) st.select([])
        else { const ids = withGroups(items, [d.hit]); st.select(st.multi ? [...st.selection, ...ids] : ids) }
      }
    } else if (d.kind === 'box') {
      still = !d.moved
      marquee.current = null; st.set({ busy: false }); redrawTop()
    } else if (d.kind === 'connect') {
      const over = hitTest(w)
      if (over && over !== d.from) { setConnector(d.from, over); wire.current = null; st.set({ tool: 'move' }) }
      else if (Math.hypot(q.x - d.start.x, q.y - d.start.y) > 6) wire.current = null
      redrawTop()
      return
    } else if (d.moved) {
      still = false
      guides.current = []
      const boxes = d.ids.map((id) => { const p = live.get(id) ?? d.from.get(id)!; return { id, x: p.x, y: p.y } })
      st.set({ busy: false })
      st.run({ type: 'ELEMENT_MOVE', surface: st.surface, boxes }, 'Move', d.copy ? { key: 'copy' } : {})
      sync(d.ids)
    } else if (d.toggle) {
      const off = new Set(withGroups(currentSurface(st)!.items, [d.toggle]))
      st.select(st.selection.filter((i) => !off.has(i)))
    }
    if (still) {
      // eslint-disable-next-line react-hooks/purity -- runs when a finger is lifted, not while drawing
      const l = lastTap.current, now = performance.now()
      if (now - l.t < 380 && Math.hypot(q.x - l.x, q.y - l.y) < 14) { l.t = 0; twice(w) } else lastTap.current = { t: now, x: q.x, y: q.y }
    }
  }

  const twice = (w: Point) => {
    const st = ed()
    if (st.readOnly || st.tool !== 'move') return
    const hit = hitTest(w), p = hit ? currentSurface(st)!.items.find((i) => i.id === hit)! : null
    if (!p) { if (!st.phone) addText('paragraph', w, { edit: true, text: '' }); return }
    const e = st.project!.elements[p.el]
    st.select([p.id])
    if (p.locked) { st.toast('This is locked. Unlock it to change it.'); return }
    if (hasText(e)) st.set({ editing: p.id })
    else if (e.type === 'image') st.set({ cropping: p.id })
    else if (e.type === 'page') st.goTo(e.frame)
    else if (e.type === 'link') st.set({ dialog: 'link' })
  }

  // ---- wheel, keys that change the pointer, drops
  useEffect(() => {
    const el = holder.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const st = ed()
      if (st.cropping) return
      const step = e.deltaMode === 1 ? 24 : 1
      if (e.ctrlKey || e.metaKey) st.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * step)) * 0.0085), local(e))
      else { const v = st.view, side = e.shiftKey && !e.deltaX; st.setView({ ...v, x: v.x - (side ? e.deltaY : e.deltaX) * step, y: v.y - (side ? 0 : e.deltaY) * step }) }
    }
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input,textarea,[contenteditable=true],button,a,[role=slider],[role=dialog]')
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag.current) { cancel(); return }
      if (e.code === 'Space' && !typing(e.target)) { e.preventDefault(); space.current = e.type === 'keydown'; if (!drag.current) setCursor(space.current ? 'grab' : 'default') }
    }
    const blur = () => { space.current = false }
    el.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('blur', blur)
    return () => { el.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', blur) }
  }, [cancel])
  useEffect(() => { if (tool !== 'connect') { wire.current = null; redrawTop() } }, [tool, redrawTop])

  const paper = useCallback((c: Konva.Context) => {
    const st = ed(), s = currentSurface(st), ctx = native(c), v = st.view
    if (!s) return
    const seen: Box = { x: -v.x / v.s, y: -v.y / v.s, w: st.size.w / v.s, h: st.size.h / v.s }
    if (!isFrame(s)) {
      // far out, a pattern would only be noise
      paint(ctx, composeBackground(v.s < 0.22 && s.bg.pattern !== 'grain' ? { ...s, bg: { ...s.bg, pattern: 'plain' } } : s, seen), pictures.get)
      return
    }
    ctx.fillStyle = '#DDE6EA'; ctx.fillRect(seen.x, seen.y, seen.w, seen.h)
    const page = pageBox(s)
    ctx.save(); ctx.shadowColor = 'rgba(20,34,59,.22)'; ctx.shadowBlur = 38; ctx.shadowOffsetY = 12; ctx.fillStyle = '#fff'; ctx.fillRect(page.x, page.y, page.w, page.h); ctx.restore()
    paint(ctx, composeBackground(s, page), pictures.get)
  }, [])
  /** Around a page, whatever hangs over the edge is pale: it will be cut off. */
  const beyond = useCallback((c: Konva.Context) => {
    const st = ed(), s = currentSurface(st)
    if (!isFrame(s)) return
    const ctx = native(c), v = st.view, page = pageBox(s)
    ctx.save(); ctx.globalAlpha = 0.82; ctx.fillStyle = '#DDE6EA'
    trace(ctx, [['M', -v.x / v.s, -v.y / v.s], ['L', (st.size.w - v.x) / v.s, -v.y / v.s], ['L', (st.size.w - v.x) / v.s, (st.size.h - v.y) / v.s], ['L', -v.x / v.s, (st.size.h - v.y) / v.s], ['Z'], ['M', page.x, page.y], ['L', page.x, page.y + page.h], ['L', page.x + page.w, page.y + page.h], ['L', page.x + page.w, page.y], ['Z']])
    ctx.fill('evenodd'); ctx.restore()
    if (s.showSafe && s.margin) { const m = s.margin * UNITS_PER_MM; ctx.save(); ctx.strokeStyle = 'rgba(43,91,227,.6)'; ctx.lineWidth = 1.5 / v.s; ctx.setLineDash([5 / v.s, 4 / v.s]); ctx.strokeRect(m, m, page.w - m * 2, page.h - m * 2); ctx.restore() }
  }, [])
  const overlay = useCallback((c: Konva.Context) => {
    const st = ed(), s = currentSurface(st), ctx = native(c), px = 1 / st.view.s
    if (!s || !st.project) return
    ctx.save(); ctx.lineWidth = 2 * px; ctx.strokeStyle = PICK
    const around = (p: Placement, pad = 1) => { ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); ctx.rotate((p.r * Math.PI) / 180); ctx.strokeRect(-p.w / 2 - pad * px, -p.h / 2 - pad * px, p.w + 2 * pad * px, p.h + 2 * pad * px); ctx.restore() }
    const at = (id: Id) => live.get(id) ?? s.items.find((p) => p.id === id)
    for (const p of s.items) {
      const e = st.project.elements[p.el], on = st.selection.includes(p.id)
      if (e.type === 'connector') {
        const ends = on || hover.current === p.id ? connectorEnds(s.items, e) : null
        if (!ends) continue
        const k = connectorCurve(live.get(ends[0].id) ?? ends[0], live.get(ends[1].id) ?? ends[1], e.straight)
        ctx.globalAlpha = on ? 1 : 0.4
        ctx.beginPath(); ctx.moveTo(k.a.x, k.a.y); ctx.bezierCurveTo(k.c1.x, k.c1.y, k.c2.x, k.c2.y, k.b.x, k.b.y); ctx.stroke()
        if (on) for (const q of [k.a, k.b]) { ctx.beginPath(); ctx.arc(q.x, q.y, 5.5 * px, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke() }
        ctx.globalAlpha = 1
      } else if (hover.current === p.id && !on && !st.busy && st.tool !== 'hand') { ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5 * px; around(p); ctx.globalAlpha = 1; ctx.lineWidth = 2 * px }
      else if (on && p.locked) around(at(p.id)!)
    }
    if (marquee.current) { const b = marquee.current; ctx.fillStyle = 'rgba(43,91,227,.09)'; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.lineWidth = 1.2 * px; ctx.strokeRect(b.x, b.y, b.w, b.h) }
    if (wire.current) {
      const a = at(wire.current.from), t = wire.current.over ? at(wire.current.over) : null
      if (a) {
        ctx.lineWidth = 2 * px; around(a); if (t) around(t)
        const k = connectorCurve(a, t ?? { x: wire.current.to.x, y: wire.current.to.y, w: 0.01, h: 0.01, r: 0 })
        ctx.lineWidth = 3 * px; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(k.a.x, k.a.y); ctx.bezierCurveTo(k.c1.x, k.c1.y, k.c2.x, k.c2.y, k.b.x, k.b.y); ctx.stroke()
      }
    }
    ctx.strokeStyle = GUIDE; ctx.lineWidth = 1.5 * px; ctx.lineCap = 'butt'
    for (const g of guides.current) { ctx.beginPath(); if (g.axis === 'x') { ctx.moveTo(g.at, g.from - 12 * px); ctx.lineTo(g.at, g.to + 12 * px) } else { ctx.moveTo(g.from - 12 * px, g.at); ctx.lineTo(g.to + 12 * px, g.at) } ctx.stroke() }
    ctx.restore()
  }, [live])
  useEffect(redrawTop, [selection, redrawTop, surface])

  const drop = async (e: React.DragEvent) => {
    e.preventDefault(); setDropping(false)
    const files = [...e.dataTransfer.files], at = toWorld(local(e))
    if (files.length) await addFiles(files, at)
  }
  const big = phone ? 18 : 12

  return (
    <div
      ref={holder} tabIndex={0} role="application" aria-label={frame ? `Print frame ${frame.name}` : `Board ${project.name}`} aria-describedby="canvas-help"
      className="canvas" style={{ cursor, background: frame ? '#DDE6EA' : surface.bg.color }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { fingers.current.delete(e.pointerId); pinch.current = null; cancel() }}
      onPointerLeave={() => { if (hover.current) { hover.current = null; redrawTop() } }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files') && !readOnly) { e.preventDefault(); setDropping(true) } }} onDragLeave={() => setDropping(false)} onDrop={drop}
    >
      <p id="canvas-help" className="sr-only">Press Tab to go through the things here, arrow keys to move them, Enter to edit, and Delete to remove. Press the question mark key for all shortcuts.</p>
      {size.w > 0 && (
        <Stage ref={stage} width={size.w} height={size.h}>
          <Layer ref={content} listening={false}>
            <Shape sceneFunc={paper} perfectDrawEnabled={false} />
            {surface.items.map((p) => project.elements[p.el] && <Item key={p.id} p={p} e={project.elements[p.el]} project={project} surface={surface} live={live} hidden={p.id === editing || p.id === cropping} />)}
            {frame && <Shape sceneFunc={beyond} perfectDrawEnabled={false} />}
          </Layer>
          <Layer ref={over}>
            <Shape sceneFunc={overlay} listening={false} perfectDrawEnabled={false} />
            <Transformer
              ref={tr} enabledAnchors={anchors} rotateEnabled={!locked && !readOnly} resizeEnabled={!locked && !readOnly} keepRatio ignoreStroke flipEnabled={false}
              borderStroke={PICK} borderStrokeWidth={2} borderDash={grouped ? [6, 5] : undefined}
              anchorSize={big} anchorCornerRadius={6} anchorStroke={PICK} anchorStrokeWidth={2} anchorFill="#fff" anchorHitStrokeWidth={phone ? 26 : 12}
              rotateAnchorAngle={180} rotateAnchorOffset={phone ? 34 : 28} rotateLineVisible={false} rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]} rotationSnapTolerance={3}
              anchorStyleFunc={(a) => {
                if (a.hasName('rotater')) { const n = phone ? 34 : 26; a.size({ width: n, height: n }); a.offset({ x: n / 2, y: n / 2 }); a.cornerRadius(n / 2); a.strokeWidth(1); a.stroke('rgba(20,34,59,.16)'); a.fillPriority('pattern'); a.fillPatternImage(rotateIcon() as unknown as HTMLImageElement); a.fillPatternScale({ x: n / 52, y: n / 52 }) }
                else if (a.hasName('middle-left') || a.hasName('middle-right')) { a.size({ width: 8, height: big * 1.5 }); a.offset({ x: 4, y: big * 0.75 }); a.cornerRadius(4) }
                else if (a.hasName('top-center') || a.hasName('bottom-center')) { a.size({ width: big * 1.5, height: 8 }); a.offset({ x: big * 0.75, y: 4 }); a.cornerRadius(4) }
              }}
              anchorDragBoundFunc={(_old, pos, ev) => {
                const t = tr.current, st = ed(), n = t?.nodes()
                if (!t || !resize.current || n?.length !== 1 || n[0].rotation() % 90 || !st.project?.snap || ev.ctrlKey || t.getActiveAnchor() === 'rotater') return pos
                const v = st.view, reach = 5 / v.s, x = (pos.x - v.x) / v.s, y = (pos.y - v.y) / v.s, a = t.getActiveAnchor() ?? ''
                const sx = /center/.test(a) ? null : snapEdge(x, resize.current.x, reach), sy = /middle/.test(a) ? null : snapEdge(y, resize.current.y, reach)
                return { x: sx === null ? pos.x : sx * v.s + v.x, y: sy === null ? pos.y : sy * v.s + v.y }
              }}
              onTransformStart={() => ed().set({ busy: true })} onTransform={onTransform} onTransformEnd={onTransformEnd}
            />
          </Layer>
        </Stage>
      )}
      {dropping && <div className="dropzone"><b className="h">Drop it on the board</b></div>}
    </div>
  )
}
