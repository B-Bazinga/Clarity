// Runs in a page opened by scripts/previews.mjs: draws the pictures of the
// templates and the example with Clarity's own renderer.
import { composeSurface, facesNeeded } from '@/features/scene/compose'
import { contentBox } from '@/features/document/geometry'
import type { Project, Surface } from '@/features/document/types'
import { makeCanvas, measurer, paint } from '@/features/scene/canvas'
import { loadFaces } from '@/features/scene/fonts'
import { pictures } from '@/features/storage/assets'
import { exampleBoard, fromTemplate, TEMPLATES } from '@/features/templates'

async function draw(p: Project, s: Surface, box: { x: number; y: number; w: number; h: number }, w: number) {
  await loadFaces(facesNeeded(p))
  await Promise.all(Object.values(p.elements).flatMap((e) => (e.type === 'image' ? [pictures.load(e.asset, 'l', !!e.grey)] : [])))
  const k = w / box.w, c = makeCanvas(w, Math.round(box.h * k)), g = c.getContext('2d')!
  g.scale(k, k); g.translate(-box.x, -box.y)
  paint(g, composeSurface(p, s, measurer, 0, box), (id, px, grey) => pictures.get(id, px, grey))
  return c.toDataURL('image/webp', 0.86)
}
;(window as never as { make(): Promise<Record<string, string>> }).make = async () => {
  const out: Record<string, string> = {}
  for (const t of TEMPLATES) { const p = await fromTemplate(t.id, t.name); out[t.id] = await draw(p, p.board, { x: 0, y: 0, w: 1280, h: 960 }, 800) }
  const p = await exampleBoard()
  const b = contentBox(p, p.board.items)!
  out.example = await draw(p, p.board, { x: b.x - 60, y: b.y - 60, w: b.w + 120, h: b.h + 120 }, 1500)
  for (const [i, n] of ['poster', 'postcard', 'square'].entries()) { const f = p.frames[i]; out[n] = await draw(p, f, { x: 0, y: 0, w: f.width * 4, h: f.height * 4 }, i === 1 ? 700 : 800) }
  return out
}
