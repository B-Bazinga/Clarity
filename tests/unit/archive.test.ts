import 'fake-indexeddb/auto'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportAll, exportBoard, importFile } from '@/features/storage/archive'
import { db } from '@/features/storage/db'
import { duplicateBoard, listBoards, loadProject, saveProject } from '@/features/storage/projects'
import { sample } from './helpers'

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
const remade = async (b: Blob, change: (f: Record<string, Uint8Array>) => void) => { const f = unzipSync(await bytes(b)); change(f); return new Blob([zipSync(f) as BlobPart]) }

beforeEach(async () => { await Promise.all([db.boards.clear(), db.documents.clear(), db.assets.clear(), db.previews.clear(), db.thumbs.clear()]) })

describe('board files', () => {
  it('bring a board back exactly', async () => {
    const { project } = sample()
    const r = await importFile(await exportBoard(project))
    expect(r.missing).toBe(0)
    expect((await loadProject(r.ids[0]))!.project).toEqual(project)
  })
  it('never replace a board that is already here', async () => {
    const { project } = sample(); await saveProject(project)
    const r = await importFile(await exportBoard(project))
    expect(r.ids[0]).not.toBe(project.id); expect(await listBoards()).toHaveLength(2)
  })
  it('hold every board in a backup', async () => {
    const a = sample().project; await saveProject(a); await duplicateBoard(a.id)
    const { blob, count } = await exportAll()
    expect(count).toBe(2)
    await db.boards.clear(); await db.documents.clear()
    expect((await importFile(blob)).ids).toHaveLength(2)
  })
  it('are refused when changed, damaged, unsafe, too new or something else', async () => {
    const file = await exportBoard(sample().project)
    const no = async (b: Blob, why: RegExp) => { await expect(importFile(b)).rejects.toThrow(why); expect(await db.boards.count()).toBe(0) }
    await no(new Blob(['hello']), /damaged|not a Clarity/)
    await no(new Blob([(await bytes(file)).slice(0, 400) as BlobPart]), /damaged|not a Clarity/)
    await no(await remade(file, (f) => { f['workspace.json'] = strToU8('{}') }), /damaged/)
    await no(await remade(file, (f) => { delete f['manifest.json'] }), /not a Clarity/)
    await no(await remade(file, (f) => { f['../evil.txt'] = strToU8('x') }), /unsafe/)
    await no(await remade(file, (f) => { f['manifest.json'] = strToU8(strFromU8(f['manifest.json']).replace('"formatVersion":1', '"formatVersion":9')) }), /newer Clarity/)
  })
})

describe('saving', () => {
  it('goes back to the version before when the last one is damaged', async () => {
    const { project } = sample(); await saveProject(project); await saveProject({ ...project, name: 'Second' })
    await db.documents.update(project.id, { project: { broken: true } })
    const got = await loadProject(project.id)
    expect(got?.recovered).toBe(true); expect(got?.project.name).toBe('Test')
  })
})
