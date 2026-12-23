// The .vboard file: a ZIP with the board, its photos and a list of what is inside.
import { unzip, zip, type AsyncZippable } from 'fflate'
import { z } from 'zod'
import { newId } from '@/lib/id'
import { NewerVersion, readProject } from '@/features/document/schema'
import { assetsOf } from '@/features/document/commands'
import type { Id, Project } from '@/features/document/types'
import { getAsset, hashOf, isArt, readPhoto } from './assets'
import { db } from './db'
import { PlainError } from './errors'
import { getPreview, listBoards, loadProject, rowOf } from './projects'
import { setPrefs } from './prefs'

const FORMAT = 'clarity-vboard'
const LIMIT = { files: 6000, one: 120 * 1024 * 1024, all: 3 * 1024 * 1024 * 1024, json: 60 * 1024 * 1024 }
const manifestSchema = z.object({
  format: z.literal(FORMAT), formatVersion: z.number(), kind: z.enum(['board', 'backup']), made: z.string().max(60),
  files: z.record(z.string().max(300), z.object({ sha256: z.string().length(64), size: z.number(), name: z.string().max(500).optional() })),
})
type Manifest = z.infer<typeof manifestSchema>

const buffer = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer
const ext = (mime: string) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' })[mime] ?? 'bin'

async function pack(projects: Project[], kind: Manifest['kind'], preview?: Blob | null): Promise<Blob> {
  const files: AsyncZippable = {}, manifest: Manifest = { format: FORMAT, formatVersion: 1, kind, made: new Date().toISOString(), files: {} }
  const put = async (path: string, data: Uint8Array, squeeze: boolean, name?: string) => {
    files[path] = [data, { level: squeeze ? 6 : 0 }]
    manifest.files[path] = { sha256: await hashOf(buffer(data)), size: data.length, ...(name ? { name } : {}) }
  }
  const json = (d: unknown) => new TextEncoder().encode(JSON.stringify(d))
  if (kind === 'board') await put('workspace.json', json(projects[0]), true)
  else for (const p of projects) await put(`boards/${p.id}.json`, json(p), true)
  for (const id of new Set(projects.flatMap(assetsOf))) {
    if (isArt(id)) continue
    const a = await getAsset(id)
    if (!a) continue
    await put(`assets/${id}.${ext(a.mime)}`, new Uint8Array(await a.blob.arrayBuffer()), false, a.name)
    const t = await db.thumbs.get(id)
    if (t && kind === 'board') await put(`thumbnails/${id}`, new Uint8Array(await t.small.arrayBuffer()), false)
  }
  if (preview) await put('preview.png', new Uint8Array(await preview.arrayBuffer()), false)
  files['manifest.json'] = [json(manifest), { level: 6 }]
  const data = await new Promise<Uint8Array>((ok, no) => zip(files, (e, d) => (e ? no(e) : ok(d))))
  return new Blob([data as BlobPart], { type: 'application/zip' })
}

export async function exportBoard(p: Project): Promise<Blob> {
  const blob = await pack([p], 'board', await getPreview(p.id))
  return blob
}
export async function exportAll(): Promise<{ blob: Blob; count: number }> {
  const out: Project[] = []
  for (const row of await listBoards()) { const got = await loadProject(row.id).catch(() => null); if (got) out.push(got.project) }
  if (!out.length) throw new PlainError('There are no boards to back up yet.')
  const blob = await pack(out, 'backup')
  return { blob, count: out.length }
}
/** Remembered so the boards page can say how old the last backup is. */
export const noteBackup = () => setPrefs({ lastBackup: Date.now() })

function open(data: Uint8Array): Promise<Record<string, Uint8Array>> {
  let count = 0, total = 0, problem = ''
  return new Promise((ok, no) => {
    unzip(data, {
      filter(f) {
        if (f.name.endsWith('/')) return false
        count++; total += f.originalSize
        if (f.name.includes('..') || f.name.startsWith('/') || f.name.includes('\\')) problem = 'This file has unsafe contents, so it was not opened.'
        if (count > LIMIT.files || total > LIMIT.all || f.originalSize > (f.name.endsWith('.json') ? LIMIT.json : LIMIT.one)) problem = 'This file is too large to be a Clarity board.'
        return !problem
      },
    }, (e, d) => { if (problem) no(new PlainError(problem)); else if (e) no(new PlainError('This file is damaged, or it is not a Clarity board.')); else ok(d) })
  })
}

/**
 * Opens a board or backup file. Everything is checked before anything is written,
 * and written in one go, so a bad file leaves no half-imported board behind.
 */
export async function importFile(file: Blob): Promise<{ ids: Id[]; names: string[]; missing: number }> {
  if (file.size > LIMIT.all) throw new PlainError('This file is too large to be a Clarity board.')
  const files = await open(new Uint8Array(await file.arrayBuffer()))
  const text = (path: string): unknown => { try { return JSON.parse(new TextDecoder().decode(files[path])) } catch { throw new PlainError('This file is damaged.') } }
  if (!files['manifest.json']) throw new PlainError('This is not a Clarity board file.')
  const m = manifestSchema.safeParse(text('manifest.json'))
  if (!m.success) throw new PlainError('This is not a Clarity board file.')
  if (m.data.formatVersion > 1) throw new PlainError('Made with a newer Clarity. Update to open it.')
  for (const [path, meta] of Object.entries(m.data.files)) {
    const f = files[path]
    if (!f || f.length !== meta.size || (await hashOf(buffer(f))) !== meta.sha256) throw new PlainError('This file is damaged: part of it is missing or was changed.')
  }
  const paths = m.data.kind === 'board' ? ['workspace.json'] : Object.keys(m.data.files).filter((p) => /^boards\/[^/]+\.json$/.test(p))
  if (!paths.length) throw new PlainError('There is no board in this file.')
  const projects = paths.map((p) => {
    if (!m.data.files[p]) throw new PlainError('This file is damaged.')
    try { return readProject(text(p)) } catch (e) { throw new PlainError(e instanceof NewerVersion ? e.message : 'The board in this file is damaged.') }
  })
  // photos are decoded here, so only real pictures get in
  const need = new Set(projects.flatMap(assetsOf).filter((id) => !isArt(id)))
  const have = new Set(await db.assets.where('id').anyOf([...need]).primaryKeys())
  const photos: Awaited<ReturnType<typeof readPhoto>>[] = []
  let missing = 0
  for (const id of need) {
    if (have.has(id)) continue
    const path = Object.keys(m.data.files).find((p) => p.startsWith(`assets/${id}.`))
    if (!path) { missing++; continue }
    const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }[path.split('.').pop()!] ?? 'image/jpeg'
    const got = await readPhoto(new Blob([files[path] as BlobPart], { type }), m.data.files[path].name ?? 'Photo')
    if (got.asset.id !== id) throw new PlainError('A photo in this file does not match its name, so nothing was opened.')
    photos.push(got)
  }
  // a board that is already here is kept; the one from the file comes in beside it
  const taken = new Set(await db.boards.toCollection().primaryKeys())
  const ready = projects.map((p) => (taken.has(p.id) ? { ...p, id: newId(), name: `${p.name} (from file)` } : p))
  await db.transaction('rw', [db.boards, db.documents, db.assets, db.thumbs, db.previews], async () => {
    for (const f of photos) { await db.assets.put(f.asset); await db.thumbs.put({ id: f.asset.id, small: f.small, medium: f.medium }) }
    for (const p of ready) { await db.documents.put({ id: p.id, project: p, savedAt: Date.now() }); await db.boards.put(rowOf(p)) }
    const pic = files['preview.png']
    if (pic && ready.length === 1) await db.previews.put({ id: ready[0].id, blob: new Blob([pic as BlobPart], { type: 'image/png' }) })
  })
  return { ids: ready.map((p) => p.id), names: ready.map((p) => p.name), missing }
}
