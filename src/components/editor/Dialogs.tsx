'use client'
import { Download, Ruler, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createFrame, PAPER } from '@/features/document/create'
import type { PaperPreset } from '@/features/document/types'
import { BOARD } from '@/features/document/types'
import { addLink, swapPhoto } from '@/features/editor/actions'
import { saveNow } from '@/features/editor/autosave'
import { ed, restyleElements, selected, useEditor } from '@/features/editor/store'
import { exportBoard, noteBackup } from '@/features/storage/archive'
import { addPhoto, deletePhotos, unusedPhotos, type AssetInfo } from '@/features/storage/assets'
import { message } from '@/features/storage/errors'
import { bytes, fileName, saveFile } from '@/lib/format'
import { Button, Modal, NumberField, Segments } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { PhotoGrid, useFilePicker } from './Photos'
import { ShortcutList } from './ShortcutList'

const close = () => ed().set({ dialog: null })

export function Dialogs() {
  const dialog = useEditor((s) => s.dialog)
  return (
    <>
      <Modal open={dialog === 'frame'} onClose={close} title="New print frame" width={680}><NewFrame /></Modal>
      <Modal open={dialog === 'shortcuts'} onClose={close} title="Keyboard shortcuts" width={720}><ShortcutList /></Modal>
      <Modal open={dialog === 'link'} onClose={close} title={selected()[0]?.element.type === 'link' ? 'Change the link' : 'Add a link'} width={460}><LinkForm /></Modal>
      <Modal open={dialog === 'rename'} onClose={close} title="Rename this board" width={440}><Rename /></Modal>
      <Modal open={dialog === 'swap'} onClose={close} title="Swap photo" width={560}><Swap /></Modal>
      <Modal open={dialog === 'full'} onClose={close} title="This device is out of room" width={520}><Full /></Modal>
    </>
  )
}

function NewFrame() {
  const n = useEditor((s) => s.project!.frames.length), some = useEditor((s) => s.surface === BOARD && s.selection.length > 0), empty = useEditor((s) => !s.project!.board.items.length)
  const [preset, setPreset] = useState<PaperPreset>('A3'), [land, setLand] = useState(false), [w, setW] = useState(300), [h, setH] = useState(400), [name, setName] = useState('')
  const [from, setFrom] = useState<'board' | 'chosen' | 'empty'>(some ? 'chosen' : empty ? 'empty' : 'board')
  const make = () => {
    const st = ed(), size = preset === 'custom' ? { w, h } : PAPER[preset], turn = land && preset !== 'custom' && preset !== 'square'
    const f = createFrame(name.trim() || (n ? `Page ${n + 1}` : 'Poster'), preset, turn ? size.h : size.w, turn ? size.w : size.h)
    st.run({ type: 'FRAME_CREATE', frame: f, from: from === 'chosen' ? st.selection : from }, 'New print frame', { select: false })
    close(); st.goTo(f.id)
  }
  const sizes: [PaperPreset, string, string, number, number][] = [['A4', 'A4', '210 × 297 mm', 42, 59], ['A3', 'A3', '297 × 420 mm', 59, 84], ['square', 'Square', '12 × 12 in', 61, 61], ['custom', 'Custom', 'Your own size', 0, 0]]
  return (
    <form onSubmit={(e) => { e.preventDefault(); make() }}>
      <p className="mb-5 mt-1.5 text-[16px] text-soft">A page of its own. Moving things here never changes your board.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Paper size">
        {sizes.map(([id, t, m, pw, ph]) => { const turn = land && (id === 'A4' || id === 'A3'); return (
          <button key={id} type="button" aria-pressed={preset === id} className={cx('tile !block rounded-xl px-2.5 pb-3 pt-3.5 text-center', preset === id && 'picked')} onClick={() => setPreset(id)}>
            <span className="grid h-[92px] place-items-center">{pw ? <i className="bg-white shadow-[0_2px_7px_rgb(20_34_59/.18)]" style={{ width: turn ? ph : pw, height: turn ? pw : ph }} /> : <Ruler size={26} />}</span><b className="font-semibold">{t}</b><span className="block text-[13px] text-soft">{m}</span>
          </button>) })}
      </div>
      {preset === 'custom' ? <div className="mt-4 grid grid-cols-2 gap-3"><NumberField label="Width" suffix=" mm" digits={1} min={20} max={1200} value={w} onChange={setW} /><NumberField label="Height" suffix=" mm" digits={1} min={20} max={1200} value={h} onChange={setH} /></div>
        : preset !== 'square' && <Segments label="Orientation" className="mt-4 !text-[15px]" value={land ? 'l' : 'p'} options={[{ value: 'p', label: 'Portrait' }, { value: 'l', label: 'Landscape' }]} onChange={(v) => setLand(v === 'l')} />}
      <p className="lab mb-2 mt-5">Start with</p>
      <Segments label="Start with" className="!text-[15px] max-sm:flex-col" value={from} options={[{ value: 'board', label: 'Everything on the board' }, ...(some ? [{ value: 'chosen' as const, label: 'What I selected' }] : []), { value: 'empty', label: 'An empty page' }]} onChange={(v) => setFrom(v as typeof from)} />
      <label className="lab mb-2 mt-5 block" htmlFor="frame-name">Name</label>
      <input id="frame-name" className="inp" value={name} maxLength={80} placeholder={n ? `Page ${n + 1}` : 'Poster'} onChange={(e) => setName(e.target.value)} />
      <div className="mt-6 flex justify-end gap-2.5"><Button onClick={close}>Cancel</Button><Button look="sun" type="submit">Make the page</Button></div>
    </form>
  )
}

function LinkForm() {
  const now = selected()[0]?.element, old = now?.type === 'link' ? now : null
  const [url, setUrl] = useState(old?.url ?? ''), [title, setTitle] = useState(old?.title ?? ''), [bad, setBad] = useState(false)
  const save = () => {
    const full = /^[a-z]+:/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
    let ok = false
    try { ok = /^https?:$/.test(new URL(full).protocol) && new URL(full).hostname.includes('.') } catch { /* not an address */ }
    if (!ok) { setBad(true); return }
    if (old) restyleElements([old.id], { url: full, title: title.trim() }, 'Change link'); else addLink(full, title.trim())
    close()
  }
  return (
    <form className="mt-4 grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); save() }}>
      <div><label className="lab mb-2 block" htmlFor="link-url">Web address</label><input id="link-url" className="inp" type="url" inputMode="url" autoFocus value={url} aria-invalid={bad} aria-describedby={bad ? 'link-bad' : undefined} placeholder="example.com/a-good-page" onChange={(e) => { setUrl(e.target.value); setBad(false) }} />{bad && <p id="link-bad" className="mt-1.5 text-[14px] text-danger">That does not look like a web address.</p>}</div>
      <div><label className="lab mb-2 block" htmlFor="link-title">What it is</label><input id="link-title" className="inp" value={title} maxLength={200} placeholder="Coast path, seven-day route" onChange={(e) => setTitle(e.target.value)} /></div>
      <p className="text-[14px] text-soft">Clarity does not visit the page, so nobody learns that you saved it.</p>
      <div className="flex justify-end gap-2.5"><Button onClick={close}>Cancel</Button><Button look="sun" type="submit">{old ? 'Save' : 'Add the link'}</Button></div>
    </form>
  )
}

function Rename() {
  const [name, set] = useState(ed().project?.name ?? '')
  return (
    <form className="mt-4 grid gap-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) ed().run({ type: 'PROJECT_UPDATE', patch: { name: name.trim() } }, 'Rename'); close() }}>
      <input className="inp" autoFocus aria-label="Name" maxLength={120} value={name} onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value)} />
      <div className="flex justify-end gap-2.5"><Button onClick={close}>Cancel</Button><Button look="sun" type="submit" disabled={!name.trim()}>Rename</Button></div>
    </form>
  )
}

function Swap() {
  const target = selected()[0]?.element, phone = useEditor((s) => s.phone)
  const choose = (a: Pick<AssetInfo, 'id'>) => { if (target?.type === 'image') void swapPhoto(target.id, a.id); close() }
  const pick = useFilePicker(async ([f]) => { try { choose(await addPhoto(f, f.name)) } catch (e) { const kept = (e as { asset?: AssetInfo }).asset; if (kept) choose(kept); else ed().toast(message(e, 'That file could not be opened.'), { bad: true }) } })
  return <div className="mt-3">{pick.inputs}<Button look="ink" className="w-full" onClick={pick.open}>Choose from this device</Button><PhotoGrid phone columns={phone ? 3 : 4} onPick={choose} /></div>
}

function Full() {
  const [free, setFree] = useState<AssetInfo[]>([])
  useEffect(() => { void unusedPhotos().then(setFree).catch(() => {}) }, [])
  const room = free.reduce((t, a) => t + a.size, 0)
  const keep = async () => {
    const p = ed().project
    if (!p) return
    try { saveFile(await exportBoard(p), `${fileName(p.name)}.vboard`); noteBackup() } catch (e) { ed().toast(message(e, 'The backup file could not be made.'), { bad: true }) }
  }
  return (
    <div className="mt-3 grid gap-4 text-[15.5px]">
      <p>Your latest changes are safe while this page stays open, but they could not be written to this device. Save a backup file before you close it.</p>
      <Button look="sun" icon={Download} onClick={keep}>Save a backup file now</Button>
      {free.length > 0 && <Button look="edge" onClick={async () => { await deletePhotos(free.map((a) => a.id)); setFree([]); if (await saveNow()) { close(); ed().toast('There is room again. Everything is saved.') } }}>Remove {free.length === 1 ? 'one photo' : `${free.length} photos`} no board uses, {bytes(room)}</Button>}
      <Button look="quiet" onClick={async () => { if (await saveNow()) close(); else ed().toast('Still no room.', { bad: true }) }}>Try saving again</Button>
      <p className="warn"><TriangleAlert size={18} className="flex-none" /><span>Deleting old boards or other files on this device also makes room. <button type="button" className="link" onClick={() => window.open('/settings', '_blank')}>Open storage in a new tab</button></span></p>
    </div>
  )
}
