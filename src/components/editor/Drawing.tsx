'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Project, Surface, Placement } from '@/features/document/types'
import { contentBox, grow, isFrame, pageBox } from '@/features/document/geometry'
import { composeContents, composeSurface, facesNeeded, fontsChanged, type Op } from '@/features/scene/compose'
import { forgetMeasurements, measurer, paint } from '@/features/scene/canvas'
import { loadFaces } from '@/features/scene/fonts'
import { pictures } from '@/features/storage/assets'

/** A small canvas that draws steps and redraws when pictures arrive. */
export function Drawing({ make, w, h, className, style }: { make: () => { ops: Op[]; k: number; x: number; y: number }; w: number; h: number; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let queued = 0
    const draw = () => {
      queued = 0
      const c = ref.current
      if (!c) return
      const r = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r) }
      const g = c.getContext('2d')!, m = make()
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height)
      g.scale(r * m.k, r * m.k); g.translate(-m.x, -m.y)
      paint(g, m.ops, pictures.get)
    }
    const later = () => { queued ||= requestAnimationFrame(draw) }
    later()
    const stop = pictures.onChange(later)
    return () => { stop(); cancelAnimationFrame(queued) }
  }, [make, w, h])
  return <canvas ref={ref} aria-hidden className={className} style={{ width: w, height: h, ...style }} />
}

export function ElementPicture({ project, p, w, h, version }: { project: Project; p: Placement; w: number; h: number; version?: number }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version means the fonts have arrived
  const make = useMemo(() => () => fitElement(project, p, w, h), [project, p, w, h, version])
  return <Drawing make={make} w={w} h={h} />
}
function fitElement(project: Project, p: Placement, w: number, h: number) {
  const k = Math.min(w / p.w, h / p.h) * 0.94
  return { ops: composeContents(project, { ...p, r: 0 }, measurer), k, x: -(w / k - p.w) / 2, y: -(h / k - p.h) / 2 }
}

/** A board or page made small. It waits for a pause, so it never slows the work. */
export function SurfacePicture({ project, surface, w, h, className }: { project: Project; surface: Surface; w: number; h: number; className?: string }) {
  const [make, set] = useState(() => () => fitSurface(project, surface, w, h))
  useEffect(() => {
    const t = setTimeout(async () => { if (await loadFaces(facesNeeded(project))) { forgetMeasurements(); fontsChanged() } set(() => () => fitSurface(project, surface, w, h)) }, 500)
    return () => clearTimeout(t)
  }, [project, surface, w, h])
  return <Drawing make={make} w={w} h={h} className={className} />
}
function fitSurface(project: Project, s: Surface, w: number, h: number) {
  const b = isFrame(s) ? pageBox(s) : contentBox(project, s.items)
  const box = isFrame(s) ? b! : grow(b ?? { x: 0, y: 0, w: 800, h: 600 }, b ? Math.max(b.w, b.h) * 0.05 : 0)
  const k = Math.min(w / box.w, h / box.h), area = { x: box.x - (w / k - box.w) / 2, y: box.y - (h / k - box.h) / 2, w: w / k, h: h / k }
  return { ops: composeSurface(project, s, measurer, 0, isFrame(s) ? pageBox(s) : area), k, x: area.x, y: area.y }
}
