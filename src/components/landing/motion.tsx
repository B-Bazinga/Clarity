'use client'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Starts the movement of what is inside when it comes into view. The page is complete
 * without it: things are only hidden once we know they are still below the screen.
 */
export function Enter({ children, className, style, amount = 0.35 }: { children: ReactNode; className?: string; style?: CSSProperties; amount?: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current!
    if (calm() || el.getBoundingClientRect().top < innerHeight * 0.9) return
    el.dataset.in = 'wait'
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.in = 'on'; o.disconnect() } }, { threshold: amount })
    o.observe(el)
    return () => { o.disconnect(); delete el.dataset.in }
  }, [amount])
  return <div ref={box} className={className} style={style}>{children}</div>
}

type Edge = { at: number; from: number; to: number }
/**
 * Lets people pick up anything marked data-loose and put it somewhere else.
 * With `snap`, it lines up with its neighbours and shows the pink guides, as the app does.
 */
export function Loose({ children, className, style, snap, onPick }: { children: ReactNode; className?: string; style?: CSSProperties; snap?: boolean; onPick?(): void }) {
  const box = useRef<HTMLDivElement>(null), pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  useEffect(() => {
    const root = box.current!
    let top = 20, held: { el: HTMLElement; id: number; x: number; y: number; dx: number; dy: number; r: DOMRect; xs: Edge[]; ys: Edge[] } | null = null
    const lines = (['v', 'h'] as const).map((k) => { const i = document.createElement('i'); i.className = `guide guide-${k}`; i.ariaHidden = 'true'; if (snap) root.append(i); return i })
    const show = (i: HTMLElement, e: Edge | null, v: boolean) => { i.style.opacity = e ? '1' : '0'; if (!e) return; const r = root.getBoundingClientRect(); i.style.transform = v ? `translate(${e.at - r.left}px,${e.from - r.top}px)` : `translate(${e.from - r.left}px,${e.at - r.top}px)`; i.style[v ? 'height' : 'width'] = `${e.to - e.from}px` }
    const down = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('[data-loose]')
      if (!el || e.button || held) return
      if (e.pointerType === 'mouse') e.preventDefault()
      pick.current?.()
      const r = el.getBoundingClientRect(), xs: Edge[] = [], ys: Edge[] = []
      if (snap) for (const o of root.querySelectorAll<HTMLElement>('[data-loose]')) {
        const q = o.getBoundingClientRect()
        if (o === el || o.dataset.loose === 'small' || getComputedStyle(o).opacity === '0') continue
        for (const x of [q.left, q.left + q.width / 2, q.right]) xs.push({ at: x, from: q.top, to: q.bottom })
        for (const y of [q.top, q.top + q.height / 2, q.bottom]) ys.push({ at: y, from: q.left, to: q.right })
      }
      held = { el, id: e.pointerId, x: e.clientX, y: e.clientY, dx: Number(el.dataset.dx ?? 0), dy: Number(el.dataset.dy ?? 0), r, xs, ys }
      el.setPointerCapture(e.pointerId)
      el.dataset.held = ''; el.style.zIndex = String(++top)
      const layer = el.closest<HTMLElement>('[data-layer]'); if (layer) layer.style.zIndex = String(top)
    }
    const move = (e: PointerEvent) => {
      if (!held || held.id !== e.pointerId) return
      let mx = e.clientX - held.x, my = e.clientY - held.y
      const { r } = held, near = (l: Edge[], own: number[]) => { let best: Edge | null = null, by = 6; for (const g of l) for (const o of own) if (Math.abs(g.at - o) < Math.abs(by)) { by = g.at - o; best = g } return { best, by: best ? by : 0 } }
      const a = near(held.xs, [r.left + mx, r.left + mx + r.width / 2, r.right + mx]); mx += a.by
      const b = near(held.ys, [r.top + my, r.top + my + r.height / 2, r.bottom + my]); my += b.by
      show(lines[0], a.best && { ...a.best, from: Math.min(a.best.from, r.top + my), to: Math.max(a.best.to, r.bottom + my) }, true)
      show(lines[1], b.best && { ...b.best, from: Math.min(b.best.from, r.left + mx), to: Math.max(b.best.to, r.right + mx) }, false)
      const { el } = held; el.dataset.dx = String(held.dx + mx); el.dataset.dy = String(held.dy + my)
      el.style.translate = `${el.dataset.dx}px ${el.dataset.dy}px`
    }
    const up = (e: PointerEvent) => { if (held?.id !== e.pointerId) return; delete held.el.dataset.held; held = null; lines.forEach((l) => { l.style.opacity = '0' }) }
    root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up)
    return () => { root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); lines.forEach((l) => l.remove()) }
  }, [snap])
  return <div ref={box} className={className} style={style}>{children}</div>
}
/** Puts everything back where it was. */
export const tidy = (root: Element | null) => root?.querySelectorAll<HTMLElement>('[data-dx]').forEach((el) => { delete el.dataset.dx; delete el.dataset.dy; el.style.translate = '' })

/** The pile on one side, the plan on the other: each piece travels from its place in the first to its place in the second. */
export function Settle({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current!, plan = el.querySelector<HTMLElement>('[data-plan]')!
    if (calm() || plan.getBoundingClientRect().top < innerHeight * 0.6) return
    el.dataset.in = 'wait'
    const go = () => {
      for (const to of plan.querySelectorAll<HTMLElement>('[data-pair]')) {
        const from = el.querySelector<HTMLElement>(`[data-pile] [data-pair="${to.dataset.pair}"]`)
        if (!from) continue
        const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), turn = (e: HTMLElement) => parseFloat(e.style.rotate || '0')
        to.style.setProperty('--fx', `${a.left + a.width / 2 - b.left - b.width / 2}px`); to.style.setProperty('--fy', `${a.top + a.height / 2 - b.top - b.height / 2}px`)
        to.style.setProperty('--fs', String(from.offsetWidth / to.offsetWidth)); to.style.setProperty('--fr', `${turn(from) - turn(to)}deg`)
      }
      el.dataset.in = 'on'
    }
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); go() } }, { threshold: 0.45 })
    o.observe(plan)
    return () => { o.disconnect(); delete el.dataset.in }
  }, [])
  return <div ref={box} className={className}>{children}</div>
}
