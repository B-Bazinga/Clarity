// Saves about a second after the last change, and at once when the page is hidden.
import { composeSurface, facesNeeded } from '@/features/scene/compose'
import { contentBox, grow } from '@/features/document/geometry'
import type { Project } from '@/features/document/types'
import { loadFaces } from '@/features/scene/fonts'
import { makeCanvas, measurer, paint } from '@/features/scene/canvas'
import { pictures, retryUnsaved } from '@/features/storage/assets'
import { isFull } from '@/features/storage/errors'
import { askToKeep, isClear, saveLate, saveProject, savePreview } from '@/features/storage/projects'
import { ed, useEditor } from './store'

let timer: ReturnType<typeof setTimeout> | undefined
let saved: Project | null = null
let asked = false
let writing: Promise<void> = Promise.resolve()

export async function saveNow(): Promise<boolean> {
  clearTimeout(timer)
  const { project, readOnly } = ed()
  if (!project || readOnly || project === saved) { await writing; if (ed().save === 'waiting' && ed().project === saved) ed().set({ save: 'saved' }); return true }
  const job = writing.then(async () => {
    const p = ed().project
    if (!p || p === saved || ed().readOnly) return
    ed().set({ save: 'saving' })
    await retryUnsaved()
    await saveProject(p)
    saved = p
    ed().set({ save: ed().project === p ? 'saved' : 'waiting' })
  })
  writing = job.catch(() => {})
  try {
    await job
    if (!asked) { asked = true; void askToKeep() }
    return true
  } catch (e) {
    const full = isFull(e)
    const first = ed().save !== 'full'
    ed().set({ save: full ? 'full' : 'error', ...(full && first ? { dialog: 'full' as const } : {}) })
    // tries again on its own; the work stays in memory
    timer = setTimeout(saveNow, 15000)
    return false
  }
}

/** The board on screen is exactly what is stored. */
export const nowSaved = () => { saved = ed().project }

export function startAutosave(): () => void {
  saved = ed().project
  const stop = useEditor.subscribe((s, old) => {
    if (s.project === old.project || !s.project || s.project === saved || s.readOnly) return
    if (s.save !== 'full' && s.save !== 'error') s.set({ save: 'waiting' })
    clearTimeout(timer)
    timer = setTimeout(saveNow, 800)
  })
  const late = () => { const { project, readOnly } = ed(); if (project && project !== saved && !readOnly) { saveLate(project, saved); return true } return false }
  const hide = () => { if (document.visibilityState === 'hidden') { late(); void saveNow() } }
  // the browser only asks "leave?" when something could really be lost
  const leave = (e: BeforeUnloadEvent) => { if (late() && (ed().save === 'full' || ed().save === 'error')) e.preventDefault() }
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('beforeunload', leave); window.addEventListener('pagehide', late)
  return () => { stop(); clearTimeout(timer); document.removeEventListener('visibilitychange', hide); window.removeEventListener('beforeunload', leave); window.removeEventListener('pagehide', late) }
}

/** The small picture of a board on the boards page. */
export async function makePreview(p: Project, w = 1200, h = 862): Promise<Blob | null> {
  await loadFaces(facesNeeded(p))
  const c = makeCanvas(w, h), g = c.getContext('2d')!, box = contentBox(p, p.board.items)
  const area = grow(box ?? { x: 0, y: 0, w: 960, h: 690 }, box ? Math.max(box.w, box.h) * 0.035 : 0)
  const k = Math.min(w / area.w, h / area.h)
  const view = { x: area.x - (w / k - area.w) / 2, y: area.y - (h / k - area.h) / 2, w: w / k, h: h / k }
  await Promise.all([...new Set(Object.values(p.elements).flatMap((e) => (e.type === 'image' ? [`${e.asset}|${e.grey ? 1 : ''}`] : [])))].map((q) => { const [id, grey] = q.split('|'); return pictures.load(id, 'm', !!grey) }))
  g.scale(k, k); g.translate(-view.x, -view.y)
  paint(g, composeSurface(p, p.board, measurer, 0, isClear(p) ? undefined : view), (id, px, grey) => pictures.get(id, Math.min(px, 1200), grey))
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}
export async function refreshPreview() {
  const { project, readOnly } = ed()
  if (!project || readOnly) return
  const blob = await makePreview(project).catch(() => null)
  if (blob) await savePreview(project.id, blob).catch(() => {})
}
