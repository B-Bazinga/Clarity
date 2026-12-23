import { newId } from '@/lib/id'
import { assetsOf } from '@/features/document/commands'
import { readProject } from '@/features/document/schema'
import type { Id, Project } from '@/features/document/types'
import { db, type BoardRow } from './db'
import { PlainError } from './errors'

export type { BoardRow }
const MONTH = 30 * 24 * 3600 * 1000

export function isClear({ board: { bg } }: Project) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg.color.slice(i, i + 2), 16))
  return bg.pattern === 'plain' && !bg.color2 && Math.min(r, g, b) > 225
}

export function rowOf(p: Project, old?: BoardRow): BoardRow {
  return {
    id: p.id, name: p.name, created: p.created, updated: p.updated, pinned: old?.pinned ?? 0,
    things: p.board.items.length, pages: p.frames.map((f) => ({ id: f.id, name: f.name })), color: p.board.bg.color, clear: isClear(p),
    assets: assetsOf(p),
  }
}

/** Saves in one go: either everything is written or the last good version stays. */
export async function saveProject(p: Project): Promise<void> {
  await db.transaction('rw', db.boards, db.documents, async () => {
    const [row, doc] = await Promise.all([db.boards.get(p.id), db.documents.get(p.id)])
    await db.documents.put({ id: p.id, project: p, previous: doc?.project, savedAt: Date.now() })
    await db.boards.put(rowOf(p, row))
  })
}

const LATE = 'clarity-late'
/** For a page that is about to disappear: hands the board to the database in one go, with nothing to wait for. */
export function saveLate(p: Project, previous: Project | null) {
  try {
    const t = db.backendDB().transaction('documents', 'readwrite')
    t.objectStore('documents').put({ id: p.id, project: p, previous: previous ?? undefined, savedAt: Date.now() })
    t.commit?.()
    localStorage.setItem(LATE, p.id)
  } catch { /* the usual way of saving is still running */ }
}
/** After a late save, the boards page still has to hear about it. */
async function catchUp() {
  let id: string | null = null
  try { id = localStorage.getItem(LATE); if (id) localStorage.removeItem(LATE) } catch { return }
  const got = id ? await loadProject(id).catch(() => null) : null
  if (got && !got.recovered) await saveProject(got.project)
}

export async function loadProject(id: Id): Promise<{ project: Project; recovered: boolean } | null> {
  const doc = await db.documents.get(id)
  if (!doc) return null
  try { return { project: readProject(doc.project), recovered: false } } catch (first) {
    if (!doc.previous) throw first
    return { project: readProject(doc.previous), recovered: true }
  }
}

export async function listBoards(): Promise<BoardRow[]> {
  await catchUp().catch(() => {})
  const rows = await db.boards.orderBy('updated').reverse().toArray()
  return rows.filter((r) => !r.deleted)
}
export async function listDeleted(): Promise<BoardRow[]> {
  const rows = await db.boards.filter((r) => !!r.deleted).toArray()
  return rows.sort((a, b) => b.deleted! - a.deleted!)
}

export async function renameBoard(id: Id, name: string) {
  const got = await loadProject(id)
  if (got) await saveProject({ ...got.project, name, updated: got.project.updated })
}
export const pinBoard = (id: Id, pinned: boolean) => db.boards.update(id, { pinned: pinned ? 1 : 0 })

export async function duplicateBoard(id: Id): Promise<Id | null> {
  const got = await loadProject(id)
  if (!got) return null
  const now = Date.now(), copy: Project = { ...got.project, id: newId(), name: `${got.project.name} copy`, created: now, updated: now }
  await saveProject(copy)
  const pic = await db.previews.get(id)
  if (pic) await db.previews.put({ id: copy.id, blob: pic.blob })
  return copy.id
}

export const throwAway = (id: Id) => db.boards.update(id, { deleted: Date.now() })
export const bringBack = (id: Id) => db.boards.update(id, { deleted: undefined })
export async function deleteForGood(ids: Id[]) {
  await db.transaction('rw', db.boards, db.documents, db.previews, () => Promise.all([db.boards.bulkDelete(ids), db.documents.bulkDelete(ids), db.previews.bulkDelete(ids)]))
}
export async function emptyOldTrash() {
  const old = (await listDeleted()).filter((r) => Date.now() - r.deleted! > MONTH)
  if (old.length) await deleteForGood(old.map((r) => r.id))
}

export const savePreview = (id: Id, blob: Blob) => db.previews.put({ id, blob })
export const getPreview = async (id: Id) => (await db.previews.get(id))?.blob ?? null

/** Stops two tabs from writing the same board. */
export async function holdBoard(id: Id, take: boolean, lost: () => void): Promise<(() => void) | null> {
  if (!('locks' in navigator)) return () => {}
  return new Promise((resolve) => {
    let release = () => {}
    let held = false
    navigator.locks.request(`clarity:${id}`, take ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(null); return }
      held = true
      resolve(() => { held = false; release() })
      return new Promise<void>((r) => { release = r })
    }).catch(() => { if (held) lost(); else resolve(null) })
  })
}

export async function storageUse(): Promise<{ used: number; room: number | null; kept: boolean; photos: number; photoCount: number }> {
  let photos = 0, photoCount = 0
  await db.assets.each((a) => { photos += a.size; photoCount++ })
  const e = await navigator.storage?.estimate?.().catch(() => null)
  const kept = (await navigator.storage?.persisted?.().catch(() => false)) ?? false
  return { used: Math.max(e?.usage ?? 0, photos), room: e?.quota ?? null, kept, photos, photoCount }
}
export const askToKeep = async () => (await navigator.storage?.persist?.().catch(() => false)) ?? false

export async function requireProject(id: Id): Promise<Project> {
  const got = await loadProject(id)
  if (!got) throw new PlainError('This board is not on this device.')
  return got.project
}
