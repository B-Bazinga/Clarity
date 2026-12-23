'use client'
import { ChevronDown, Copy, Ellipsis, FileDown, FolderOpen, HardDrive, Pencil, Pin, PinOff, Plus, RotateCcw, Search, Settings, Trash2, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { makePreview } from '@/features/editor/autosave'
import { exportAll, exportBoard, importFile, noteBackup } from '@/features/storage/archive'
import { message } from '@/features/storage/errors'
import { usePrefs } from '@/features/storage/prefs'
import { bringBack, deleteForGood, duplicateBoard, emptyOldTrash, getPreview, listBoards, listDeleted, pinBoard, renameBoard, requireProject, saveProject, savePreview, storageUse, throwAway, type BoardRow } from '@/features/storage/projects'
import { exampleBoard } from '@/features/templates'
import { ago, bytes, count, fileName, saveFile } from '@/lib/format'
import { Button, IconButton, Menu, Modal, Name, Tips, useBlobUrl, useLater, type MenuItem } from '@/components/ui/kit'
import { cx } from '@/lib/cx'

type Sort = 'updated' | 'name' | 'created'
const SORTS: Record<Sort, string> = { updated: 'Last changed', name: 'Name', created: 'Date made' }
type Note = { text: string; bad?: boolean; undo?: () => void }

export function BoardPicture({ row, className, eager }: { row: BoardRow; className?: string; eager?: boolean }) {
  const [blob, set] = useState<Blob | null>(null), url = useBlobUrl(blob)
  useEffect(() => {
    let on = true
    void (async () => {
      let b = await getPreview(row.id)
      // a board from a file, or an interrupted save, may have no picture yet
      if (!b) { const p = await requireProject(row.id).catch(() => null); b = p && (await makePreview(p).catch(() => null)); if (b) await savePreview(row.id, b) }
      if (on) set(b)
    })()
    return () => { on = false }
  }, [row.id, row.updated])
  return <span className={cx('block overflow-hidden', className)} style={{ background: row.color }}>{url && <img src={url} alt="" draggable={false} className="size-full object-cover object-left-top" loading={eager ? 'eager' : 'lazy'} />}</span>
}

export function useFileOpener(done: (ids: string[], text: string) => void, fail: (text: string) => void) {
  const input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false)
  const take = useCallback(async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      const r = await importFile(f)
      done(r.ids, `${r.names.length === 1 ? `“${r.names[0]}” is` : `${r.names.length} boards are`} on this device now.${r.missing ? ` ${r.missing === 1 ? 'One photo was' : `${r.missing} photos were`} not in the file.` : ''}`)
    } catch (e) { fail(message(e, 'This file could not be opened.')) } finally { setBusy(false) }
  }, [done, fail])
  return { busy, take, open: () => input.current?.click(), input: <input ref={input} type="file" accept=".vboard,.zip,application/zip" hidden data-testid="board-input" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void take(f) }} /> }
}

export function BoardsPage() {
  const router = useRouter(), prefs = usePrefs()
  const [boards, setBoards] = useState<BoardRow[] | null>(null), [trash, setTrash] = useState<BoardRow[]>([]), [used, setUsed] = useState<number | null>(null), [failed, setFailed] = useState<string | null>(null)
  const [find, setFind] = useState(''), [searching, setSearching] = useState(false), q = useLater(find, 100).trim().toLowerCase(), [sort, setSort] = useState<Sort>('updated')
  const [note, setNote] = useState<Note | null>(null), [renaming, setRenaming] = useState<BoardRow | null>(null), [deleting, setDeleting] = useState<BoardRow | null>(null), [gone, setGone] = useState<BoardRow[] | null>(null), [over, setOver] = useState(false), [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [b, t, s] = await Promise.all([listBoards(), listDeleted(), storageUse()])
      setBoards(b); setTrash(t); setUsed(s.used)
    } catch { setFailed('This browser is not letting Clarity keep anything. A private window can cause this. Open Clarity in a normal window to see your boards.') }
  }, [])
  useEffect(() => {
    void emptyOldTrash().catch(() => {}).then(load)
    const back = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), note.undo ? 9000 : 6000); return () => clearTimeout(t) }, [note])

  const onDone = useCallback((_: string[], text: string) => { setNote({ text }); void load() }, [load]), onFail = useCallback((text: string) => setNote({ text, bad: true }), [])
  const file = useFileOpener(onDone, onFail)
  const go = (id: string, page?: string) => router.push(`/board?id=${id}${page ? `&page=${page}` : ''}`)

  const list = useMemo(() => {
    const l = (boards ?? []).filter((b) => !q || b.name.toLowerCase().includes(q) || b.pages.some((p) => p.name.toLowerCase().includes(q)))
    return l.sort((a, b) => b.pinned - a.pinned || (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]))
  }, [boards, q, sort])
  const latest = useMemo(() => (boards ?? []).reduce<BoardRow | null>((m, b) => (!m || b.updated > m.updated ? b : m), null), [boards])
  const hero = q ? null : latest, rest = hero ? list.filter((b) => b.id !== hero.id) : list
  const changed = (boards ?? []).filter((b) => b.updated > prefs.lastBackup).length

  const backup = async (row: BoardRow) => { try { const p = await requireProject(row.id); saveFile(await exportBoard(p), `${fileName(p.name)}.vboard`); setNote({ text: `${fileName(p.name)}.vboard is in your downloads.` }) } catch (e) { onFail(message(e, 'The backup file could not be made.')) } }
  const backupAll = async () => { setBusy(true); try { const { blob, count: n } = await exportAll(); saveFile(blob, `Clarity backup ${new Date().toISOString().slice(0, 10)}.vboard`); noteBackup(); setNote({ text: `${n === 1 ? 'Your board is' : `All ${n} boards are`} in one backup file, in your downloads.` }) } catch (e) { onFail(message(e, 'The backup file could not be made.')) } finally { setBusy(false) } }
  const remove = async (row: BoardRow) => { setDeleting(null); await throwAway(row.id); await load(); setNote({ text: `“${row.name}” deleted. It is kept for 30 days.`, undo: async () => { await bringBack(row.id); await load() } }) }
  const items = (row: BoardRow): MenuItem[] => [
    { label: 'Rename', icon: Pencil, run: () => setRenaming(row) },
    { label: 'Duplicate', icon: Copy, run: async () => { try { await duplicateBoard(row.id); await load() } catch (e) { onFail(message(e, 'The board could not be duplicated.')) } } },
    { label: row.pinned ? 'Do not keep at the top' : 'Keep at the top', icon: row.pinned ? PinOff : Pin, run: async () => { await pinBoard(row.id, !row.pinned); await load() } },
    { label: 'Save a backup file', icon: FileDown, run: () => void backup(row) },
    '-', { label: 'Delete', icon: Trash2, bad: true, run: () => setDeleting(row) },
  ]
  const example = async () => { setBusy(true); try { const p = await exampleBoard(); await saveProject(p); const b = await makePreview(p); if (b) await savePreview(p.id, b); go(p.id) } catch (e) { onFail(message(e, 'The example could not be opened.')); setBusy(false) } }

  const empty = boards && !boards.length
  return (
    <Tips>
      <div className="min-h-dvh pb-28 md:pb-10" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }} onDrop={(e) => { e.preventDefault(); setOver(false); void file.take(e.dataTransfer.files[0]) }}>
        {file.input}
        <header className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-3 px-[18px] md:h-[76px] md:px-14">
          <Link href="/" aria-label="Clarity, front page"><Name size={27} /></Link><span className="flex-1" />
          {!empty && <>
            <div className="fld hidden !h-10 w-[260px] md:flex"><Search size={17} className="text-soft" /><input aria-label="Find a board" placeholder="Find a board" value={find} onChange={(e) => setFind(e.target.value)} />{find && <button type="button" aria-label="Clear" onClick={() => setFind('')}><X size={15} /></button>}</div>
            <IconButton icon={Search} label="Find a board" size={22} className="!size-11 md:!hidden" on={searching} onClick={() => { setSearching(!searching); setFind('') }} />
          </>}
          <Button icon={FolderOpen} className="max-md:hidden" disabled={file.busy} onClick={file.open}>{file.busy ? 'Opening' : 'Open a file'}</Button>
          <Link href="/settings" className="ib max-md:!size-11" aria-label="Settings"><Settings size={20} strokeWidth={1.75} /></Link>
          {!empty && <Link href="/new" className="btn btn-sun max-md:!hidden"><Plus size={17} />New board</Link>}
        </header>
        {searching && <div className="px-[18px] pb-3 md:hidden"><div className="fld !h-11"><Search size={17} className="text-soft" /><input autoFocus aria-label="Find a board" placeholder="Find a board" value={find} onChange={(e) => setFind(e.target.value)} /></div></div>}

        <main className="mx-auto max-w-[1440px] px-[18px] md:px-14 md:pt-5">
          {failed && <div className="grid min-h-[50vh] place-items-center text-center"><div className="max-w-lg"><h1 className="h text-[42px]">Nothing can be kept here</h1><p className="mt-4 text-[17px]">{failed}</p></div></div>}
          {empty && !failed && <Empty busy={busy || file.busy} onExample={example} onFile={file.open} />}
          {hero && <section className="overflow-hidden rounded-[20px] bg-sky md:grid md:h-[420px] md:grid-rows-1 md:grid-cols-[minmax(340px,1fr)_minmax(0,1.32fr)] md:rounded-[22px]">
            <div className="hidden flex-col py-10 pl-11 pt-11 md:flex">
              <h1 className="h line-clamp-3 text-[clamp(40px,4.2vw,60px)]">Carry on with {hero.name}</h1>
              <p className="mt-4 max-w-[340px] text-[17px] leading-[1.45]">{heroWords(hero)}</p><span className="flex-1" />
              <div className="flex gap-2.5"><Link className="btn btn-ink" href={`/board?id=${hero.id}`}>Keep going</Link>{hero.pages[0] && <Link className="btn btn-quiet min-w-0" href={`/board?id=${hero.id}&page=${hero.pages[0].id}`}><span className="truncate">Open {hero.pages[0].name}</span></Link>}</div>
            </div>
            <div className="relative min-h-0 p-3.5 md:p-0"><button type="button" tabIndex={-1} aria-hidden className="block w-full md:h-full" onClick={() => go(hero.id)}><BoardPicture eager row={hero} className={cx('aspect-[1.55] rounded-xl md:aspect-auto md:h-full md:rounded-none', hero.clear && 'on-sky')} /></button><Menu align="end" trigger={<button type="button" className="ib absolute right-5 top-5 bg-paper shadow-md md:right-4 md:top-4" aria-label={`More for ${hero.name}`}><Ellipsis size={19} /></button>} items={items(hero)} /></div>
            <div className="flex items-end justify-between gap-3 px-[18px] pb-3.5 leading-tight md:hidden"><div className="min-w-0"><b className="h block truncate text-[32px]">{hero.name}</b><span className="block text-[14.5px] first-letter:uppercase">{ago(hero.updated)}</span></div><Link className="btn btn-ink" href={`/board?id=${hero.id}`}>Keep going</Link></div>
          </section>}

          {boards && !empty && <>
            {(rest.length > 0 || q) && <div className="mb-3 mt-6 flex items-center justify-between md:mb-[18px] md:mt-9"><h2 className="h text-[23px] md:text-[28px]">{q ? `${list.length ? count(list.length, 'board').replace(/^./, (c) => c.toUpperCase()) : 'No boards'} called “${find.trim()}”` : 'Other boards'}</h2>
              <Menu align="end" trigger={<button type="button" className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-[14.5px] hover:bg-fill">{SORTS[sort]}<ChevronDown size={16} /></button>} items={(Object.keys(SORTS) as Sort[]).map((s) => ({ label: SORTS[s], on: s === sort, run: () => setSort(s) }))} /></div>}
            <ul className={cx('grid grid-cols-2 gap-x-3.5 gap-y-4 md:grid-cols-3 md:gap-x-6 md:gap-y-7 xl:grid-cols-4', !rest.length && !q && 'mt-8')}>
              {rest.map((b) => (
                <li key={b.id} className="group min-w-0">
                  <Link href={`/board?id=${b.id}`} aria-label={`Open ${b.name}`}><BoardPicture row={b} className="aspect-[1.39] rounded-xl shadow-[0_0_0_1px_rgb(20_34_59/.08)] transition-shadow group-hover:shadow-[0_0_0_1px_rgb(20_34_59/.1),0_10px_26px_rgb(20_34_59/.14)]" /></Link>
                  <div className="mt-2 flex items-center justify-between md:mt-[11px]"><div className="min-w-0 leading-[1.35]"><Link href={`/board?id=${b.id}`} className="flex items-center gap-1.5 text-[15px] font-semibold md:text-[16px]" tabIndex={-1}><span className="truncate">{b.name}</span>{!!b.pinned && <Pin size={13} className="flex-none text-soft" aria-label="Kept at the top" />}</Link><span className="block text-[13.5px] text-soft first-letter:uppercase md:text-[14px]">{ago(b.updated)}</span></div>
                    <Menu align="end" trigger={<button type="button" className="ib" aria-label={`More for ${b.name}`}><Ellipsis size={19} /></button>} items={items(b)} /></div>
                </li>
              ))}
              {!q && <li className="max-md:hidden"><Link href="/new" className="grid aspect-[1.39] place-items-center rounded-xl border-2 border-dashed border-edge text-center text-[16px] font-semibold hover:bg-fill"><span><Plus size={26} className="mx-auto mb-1" />New board</span></Link></li>}
            </ul>
          </>}

          {boards && !failed && (!empty || trash.length > 0) && <footer className="mt-10 grid gap-3 border-t border-line pt-5 text-[15px] md:mt-11 md:flex md:items-center">
            <HardDrive size={19} className="max-md:hidden" /><p>{used !== null && `${bytes(used)} on this device. `}<span className="text-soft">{backupWords(prefs.lastBackup, changed, boards.length)}</span></p><span className="flex-1" />
            <div className="flex flex-wrap gap-2">{trash.length > 0 && <Button size="sm" icon={Trash2} onClick={() => setGone(trash)}>Recently deleted</Button>}<Button size="sm" icon={FolderOpen} className="md:!hidden" onClick={file.open}>Open a file</Button>{!empty && <Button size="sm" look="edge" disabled={busy} onClick={backupAll}>{busy ? 'Making the file' : 'Back up now'}</Button>}</div>
          </footer>}
        </main>
        {!empty && boards && <div className="pointer-events-none fixed inset-x-0 bottom-0 bg-gradient-to-t from-paper from-55% to-transparent px-[18px] pb-[max(20px,env(safe-area-inset-bottom))] pt-11 md:hidden"><Link href="/new" className="btn btn-sun btn-lg pointer-events-auto w-full"><Plus size={20} />New board</Link></div>}

        {over && <div className="fixed inset-3 z-40 grid place-items-center rounded-[22px] border-[3px] border-dashed border-pick bg-pick-soft/90 text-center"><p className="h text-[34px]">Let go to open the board file</p></div>}
        {note && <div role="status" className="ctx rise fixed bottom-24 left-1/2 z-40 w-max max-w-[92vw] -translate-x-1/2 !whitespace-normal !py-2 !pl-4 !pr-2 text-[14.5px] md:bottom-6"><span className="py-1 pr-2">{note.text}</span>{note.undo && <button type="button" className="w font-semibold text-[#FFC63F]" onClick={() => { note.undo!(); setNote(null) }}>Undo</button>}<button type="button" className="ib !size-8" aria-label="Close" onClick={() => setNote(null)}><X size={16} /></button></div>}

        <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename this board" width={440}>{renaming && <form className="mt-4 grid gap-5" onSubmit={async (e) => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get('name')).trim(), r = renaming; setRenaming(null); if (name && name !== r.name) { try { await renameBoard(r.id, name) } catch (x) { onFail(message(x, 'The name could not be saved.')) } await load() } }}><input name="name" className="inp" autoFocus aria-label="Name" maxLength={120} defaultValue={renaming.name} onFocus={(e) => e.target.select()} /><div className="flex justify-end gap-2.5"><Button onClick={() => setRenaming(null)}>Cancel</Button><Button look="sun" type="submit">Rename</Button></div></form>}</Modal>
        <Modal open={!!deleting} onClose={() => setDeleting(null)} title={`Delete “${deleting?.name ?? ''}”?`} width={460}>{deleting && <><p className="mt-3 text-[16px]">{deleting.pages.length ? `Its ${count(deleting.pages.length, 'print frame')} ${deleting.pages.length === 1 ? 'goes' : 'go'} with it. ` : ''}You can bring it back for 30 days. After that it is gone from this device.</p><div className="mt-6 flex justify-end gap-2.5"><Button autoFocus onClick={() => setDeleting(null)}>Keep it</Button><Button look="risk" onClick={() => void remove(deleting)}>Delete the board</Button></div></>}</Modal>
        <Modal open={!!gone} onClose={() => setGone(null)} title="Recently deleted" width={540}>{gone && <Deleted rows={gone} onBack={async (id) => { await bringBack(id); const l = gone.filter((r) => r.id !== id); setGone(l.length ? l : null); await load() }} onForGood={async (ids) => { await deleteForGood(ids); const l = gone.filter((r) => !ids.includes(r.id)); setGone(l.length ? l : null); await load() }} />}</Modal>
      </div>
    </Tips>
  )
}

function heroWords(b: BoardRow) {
  const when = ago(b.updated), first = `You were here ${/ago|now/.test(when) ? when : /^\d/.test(when) ? `on ${when}` : when === 'Yesterday' ? 'yesterday' : `on ${when}`}.`
  const things = b.things ? `${b.things === 1 ? 'One thing' : `${b.things} things`} on the board` : 'Nothing on the board yet'
  return `${first} ${things}${b.pages.length ? `, and ${count(b.pages.length, 'page')} to print` : ''}.`
}
function backupWords(last: number, changed: number, all: number) {
  if (!all) return ''
  if (!last) return 'No backup yet. Clearing this browser’s data would delete your boards.'
  const day = ago(last).replace(/^Yesterday$/, 'yesterday')
  return changed ? `Last backup ${day}, before ${changed === all && all > 1 ? 'all' : count(changed, '').trim().replace(/ s$/, '')} of these boards changed.` : `Last backup ${day}. Everything is in it.`
}

function Empty({ busy, onExample, onFile }: { busy: boolean; onExample(): void; onFile(): void }) {
  return (
    <section className="relative overflow-hidden rounded-[22px] bg-sky px-6 pb-0 pt-14 text-center md:pt-20">
      <h1 className="h text-[clamp(44px,6.4vw,84px)]">Your first board</h1>
      <p className="mx-auto mt-4 max-w-[440px] text-[18px]">Start with one photo and see where it goes. It stays on this device.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2.5"><Link href="/new" className="btn btn-sun btn-lg">Make a board</Link><button type="button" className="btn btn-quiet btn-lg" disabled={busy} onClick={onExample}>{busy ? 'Opening' : 'Look at an example'}</button></div>
      <p className="mt-4 text-[15px]">Have a board file? <button type="button" className="link" onClick={onFile}>Open it</button></p>
      <img src="/previews/example.webp" alt="" width={1200} height={848} className="mx-auto -mb-10 mt-10 w-full max-w-[860px] rounded-t-2xl shadow-[0_0_0_1px_rgb(20_34_59/.1),0_24px_60px_rgb(20_34_59/.2)]" />
    </section>
  )
}

function Deleted({ rows, onBack, onForGood }: { rows: BoardRow[]; onBack(id: string): void; onForGood(ids: string[]): void }) {
  const [sure, setSure] = useState<string[] | null>(null), [now] = useState(Date.now)
  if (sure) return <><p className="mt-3 text-[16px]">{sure.length === 1 ? `“${rows.find((r) => r.id === sure[0])?.name}” cannot be brought back after this.` : `These ${sure.length} boards cannot be brought back after this.`} Photos that no other board uses stay in your library until you remove them.</p><div className="mt-6 flex justify-end gap-2.5"><Button autoFocus onClick={() => setSure(null)}>Keep</Button><Button look="risk" onClick={() => { onForGood(sure); setSure(null) }}>Delete for good</Button></div></>
  return (
    <>
      <ul className="mt-3">{rows.map((r) => <li key={r.id} className="flex items-center gap-3.5 border-t border-line py-3"><BoardPicture row={r} className="h-[52px] w-[72px] flex-none rounded-lg" /><div className="min-w-0 flex-1 leading-snug"><b className="block truncate font-semibold">{r.name}</b><span className="text-[14px] text-soft">{Math.max(1, 30 - Math.floor((now - r.deleted!) / 86400000))} days left</span></div><Button size="sm" look="edge" icon={RotateCcw} onClick={() => onBack(r.id)}>Bring back</Button><IconButton icon={Trash2} label={`Delete ${r.name} for good`} onClick={() => setSure([r.id])} /></li>)}</ul>
      {rows.length > 1 && <Button look="quiet" className="mt-3 text-danger" onClick={() => setSure(rows.map((r) => r.id))}>Delete all {rows.length} for good</Button>}
    </>
  )
}
