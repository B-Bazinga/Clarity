import type { Id, ImageElement, Placement, PrintFrame, Project } from '@/features/document/types'
import { UNITS_PER_MM } from '@/features/document/types'
import { cropRect } from '@/features/scene/canvas'

/** Below this many photo pixels for each printed inch, a print looks soft up close. */
export const SHARP = 200
export type Size = { w: number; h: number }

/** The part of the box the photo itself fills, inside its frame. */
export function photoBox(e: ImageElement, w: number, h: number): Size {
  if (e.frame === 'polaroid') return { w: w * 0.91, h: Math.max(4, h - w * 0.215) }
  if (e.frame === 'border') { const p = Math.min(w, h) * 0.1; return { w: w - p, h: h - p } }
  return { w, h }
}
/** Photo pixels across the part that is shown. */
export function pixelsAcross(e: ImageElement, p: Pick<Placement, 'w' | 'h'>, asset: Size): number {
  const b = photoBox(e, p.w, p.h)
  return cropRect(asset.w, asset.h, b.w, b.h, e.zoom, e.fx, e.fy).sw
}
export const dpiOf = (e: ImageElement, p: Pick<Placement, 'w' | 'h'>, asset: Size) => pixelsAcross(e, p, asset) / (photoBox(e, p.w, p.h).w / UNITS_PER_MM / 25.4)
/** How wide it can be printed and stay sharp, in centimetres. */
export const sharpWidth = (e: ImageElement, p: Pick<Placement, 'w' | 'h'>, asset: Size) => (pixelsAcross(e, p, asset) / SHARP) * 2.54

export type SoftPhoto = { placement: Id; element: Id; name: string; dpi: number; cm: number }
export async function softPhotos(project: Project, frame: Pick<PrintFrame, 'items'>, find: (id: Id) => Promise<(Size & { name: string }) | null>): Promise<SoftPhoto[]> {
  const out: SoftPhoto[] = []
  for (const p of frame.items) {
    const e = project.elements[p.el]
    if (e?.type !== 'image' || e.asset.startsWith('art:')) continue
    const a = await find(e.asset)
    if (!a) continue
    const dpi = dpiOf(e, p, a)
    if (dpi < SHARP) out.push({ placement: p.id, element: e.id, name: a.name, dpi: Math.round(dpi), cm: sharpWidth(e, p, a) })
  }
  return out
}
