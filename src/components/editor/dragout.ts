'use client'
import { useCallback, useEffect, useRef } from 'react'
import { ed } from '@/features/editor/store'

/**
 * Lets a thing in a panel be dragged onto the board with a mouse. A plain click
 * still works, and is what touch and the keyboard use.
 */
export function useDragOut<T>(drop: (item: T, at: { x: number; y: number }) => void) {
  const latest = useRef(drop)
  useEffect(() => { latest.current = drop }, [drop])
  return useCallback((item: T) => ({
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      if (e.pointerType !== 'mouse' || e.button) return
      const from = e.currentTarget, sx = e.clientX, sy = e.clientY, r = from.getBoundingClientRect()
      let ghost: HTMLElement | null = null
      const move = (m: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(m.clientX - sx, m.clientY - sy) < 6) return
          ghost = from.cloneNode(true) as HTMLElement
          // a copied canvas is blank until it is drawn again
          const a = from.querySelectorAll('canvas'), b = ghost.querySelectorAll('canvas')
          a.forEach((c, i) => b[i].getContext('2d')?.drawImage(c, 0, 0))
          Object.assign(ghost.style, { position: 'fixed', left: '0', top: '0', width: `${r.width}px`, height: `${r.height}px`, margin: '0', zIndex: '80', pointerEvents: 'none', opacity: '.9', boxShadow: '0 12px 28px rgb(20 34 59/.28)', transition: 'none' })
          ghost.removeAttribute('id')
          document.body.append(ghost)
          document.body.style.cursor = 'grabbing'
        }
        ghost.style.transform = `translate(${m.clientX - (sx - r.left)}px,${m.clientY - (sy - r.top)}px) rotate(2deg)`
      }
      const end = (m: PointerEvent) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end)
        document.body.style.cursor = ''
        if (!ghost) return
        ghost.remove()
        // the click that follows a drag is not a click
        const stop = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault() }
        window.addEventListener('click', stop, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', stop, true), 50)
        if (m.type === 'pointercancel') return
        const canvas = document.elementFromPoint(m.clientX, m.clientY)?.closest('.canvas')
        if (!canvas) return
        const c = canvas.getBoundingClientRect(), v = ed().view
        latest.current(item, { x: (m.clientX - c.left - v.x) / v.s, y: (m.clientY - c.top - v.y) / v.s })
      }
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end)
    },
    onDragStart(e: React.DragEvent) { e.preventDefault() },
  }), [])
}
