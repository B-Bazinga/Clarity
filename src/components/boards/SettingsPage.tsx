'use client'
import { ArrowLeft, Download, FolderOpen, ShieldCheck, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { BOARD_COLORS, STYLES, STYLE_ORDER } from '@/features/document/styles'
import { FONTS } from '@/features/scene/fonts'
import { exportAll, noteBackup } from '@/features/storage/archive'
import { deletePhotos, unusedPhotos, type AssetInfo } from '@/features/storage/assets'
import { message } from '@/features/storage/errors'
import { setPrefs, usePrefs, type Prefs } from '@/features/storage/prefs'
import { askToKeep, storageUse } from '@/features/storage/projects'
import { ago, bytes, saveFile } from '@/lib/format'
import { Button, Modal, Segments, Swatches } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { ShortcutList } from '@/components/editor/ShortcutList'
import { Thumb } from '@/components/editor/Photos'
import { useFileOpener } from './BoardsPage'

const ACCENTS: [Prefs['accent'], string, string][] = [['sun', 'Sun', '#FFC63F'], ['coral', 'Coral', '#FF9E88'], ['leaf', 'Leaf', '#A9CF8E'], ['sky', 'Sky', '#8CCBE0']]
const Row = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => <div className="grid gap-3 border-t border-line py-5 sm:grid-cols-[1fr_minmax(0,300px)] sm:items-center"><div><h3 className="text-[16px] font-semibold">{title}</h3>{note && <p className="mt-0.5 max-w-[46ch] text-[14.5px] text-soft">{note}</p>}</div><div className="min-w-0 sm:justify-self-end">{children}</div></div>
const Part = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => <section id={id} className="scroll-mt-6 pb-10 pt-6"><h2 className="h mb-4 text-[28px]">{title}</h2>{children}</section>

export function SettingsPage() {
  const p = usePrefs(), [use, setUse] = useState<Awaited<ReturnType<typeof storageUse>> | null>(null), [free, setFree] = useState<AssetInfo[]>([]), [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  const load = useCallback(() => { void storageUse().then(setUse).catch(() => {}); void unusedPhotos().then(setFree).catch(() => {}) }, [])
  useEffect(load, [load])
  const done = useCallback((_: string[], text: string) => { setNote({ text }); load() }, [load]), fail = useCallback((text: string) => setNote({ text, bad: true }), []), file = useFileOpener(done, fail)
  const backup = async () => { setBusy(true); try { const { blob, count } = await exportAll(); saveFile(blob, `Clarity backup ${new Date().toISOString().slice(0, 10)}.vboard`); noteBackup(); setNote({ text: `${count === 1 ? 'Your board is' : `All ${count} boards are`} in one file, in your downloads.` }) } catch (e) { fail(message(e, 'The backup file could not be made.')) } finally { setBusy(false) } }
  const freeSize = free.reduce((n, a) => n + a.size, 0), part = use?.room ? Math.min(100, (use.used / use.room) * 100) : 0
  return (
    <main className="mx-auto max-w-[860px] px-[18px] pb-24 pt-4 md:px-8 md:pt-6">
      {file.input}
      <Link href="/boards" className="btn btn-quiet -ml-[18px]"><ArrowLeft size={17} />Your boards</Link>
      <h1 className="h mb-2 mt-5 text-[44px] md:text-[58px]">Settings</h1>
      {note && <p role="status" className={cx('my-3 rounded-xl px-4 py-3 text-[15px]', note.bad ? 'bg-fill font-medium text-danger' : 'bg-fill')}>{note.text}</p>}

      <Part id="look" title="How Clarity looks">
        <Row title="Light or dark" note="Only the tools change. Your boards keep their own colours."><Segments label="Light or dark" className="sm:w-[300px]" value={p.theme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'As device' }]} onChange={(theme) => setPrefs({ theme })} /></Row>
        <Row title="Colour of the main button"><div role="group" aria-label="Colour of the main button" className="flex gap-3">{ACCENTS.map(([id, name, c]) => <button key={id} type="button" className="sw !size-9" title={name} aria-label={name} aria-pressed={p.accent === id} style={{ background: c }} onClick={() => setPrefs({ accent: id })} />)}</div></Row>
        <Row title="Panels" note="Glass lets the board show through."><Segments label="Panels" className="sm:w-[300px]" value={p.panels} options={[{ value: 'solid', label: 'Paper' }, { value: 'clear', label: 'Glass' }]} onChange={(panels) => setPrefs({ panels })} /></Row>
        <Row title="New boards start with" note="You can choose something else for each board."><div className="grid gap-3"><div className="flex flex-wrap gap-2">{STYLE_ORDER.map((s) => <button key={s} type="button" className="chip" aria-pressed={p.style === s} onClick={() => setPrefs({ style: s, boardColor: s === 'own' ? p.boardColor : STYLES[s].bg.toUpperCase() })}>{STYLES[s].name}</button>)}</div>{p.style === 'own' && <Swatches label="Board colour" colors={BOARD_COLORS} value={p.boardColor} onChange={(c) => c && setPrefs({ boardColor: c })} />}</div></Row>
      </Part>

      <Part id="storage" title="On this device">
        <Row title={use ? `${bytes(use.used)} used` : 'Counting'} note={use ? `${!use.photoCount ? 'No photos of yours yet.' : `${use.photoCount === 1 ? 'One photo takes' : `${use.photoCount} photos take`} up ${bytes(use.photos)} of it.`}${use.room ? ` This browser allows about ${bytes(use.room)}.` : ''}` : undefined}><div className="h-2.5 w-full overflow-hidden rounded-full bg-fill sm:w-[300px]" role="progressbar" aria-label="Storage used" aria-valuenow={Math.round(part)} aria-valuemin={0} aria-valuemax={100}><i className="block h-full rounded-full bg-pick" style={{ width: `${Math.max(1, part)}%` }} /></div></Row>
        <Row title={use?.kept ? 'Protected from automatic clean-up' : 'Not protected yet'} note={use?.kept ? 'The browser will not remove your boards to make room.' : 'When a device runs low, browsers may remove what sites have kept. Ask yours not to.'}>{use?.kept ? <ShieldCheck className="text-ok" size={26} aria-hidden /> : <Button look="edge" onClick={async () => { const ok = await askToKeep(); load(); setNote({ text: ok ? 'Your boards are protected now.' : 'The browser said no for now. It often agrees once you have used Clarity a few times, or added it to your home screen.' }) }}>Ask the browser</Button>}</Row>
        <Row title="Photos no board uses" note={free.length ? `${free.length === 1 ? 'One photo takes' : `${free.length} photos take`} up ${bytes(freeSize)}.` : 'Every photo you keep is on a board.'}>{free.length > 0 && <Button look="edge" icon={Trash2} onClick={() => setSure(true)}>Look and remove</Button>}</Row>
      </Part>

      <Part id="backup" title="Backup">
        <p className="mb-5 max-w-[60ch] text-[16px]">Your boards exist only here. Clearing this browser’s data deletes them. A backup file holds everything, original photos included, and opens on any computer.</p>
        <Row title="Every board in one file" note={p.lastBackup ? `Last backup: ${ago(p.lastBackup)}.` : 'You have not made a backup yet.'}><Button look="sun" icon={Download} disabled={busy} onClick={backup}>{busy ? 'Making the file' : 'Back up now'}</Button></Row>
        <Row title="Open a board or backup file" note="Nothing you have is replaced. What is in the file is added."><Button look="edge" icon={FolderOpen} disabled={file.busy} onClick={file.open}>{file.busy ? 'Opening' : 'Choose a file'}</Button></Row>
      </Part>

      <Part id="privacy" title="Privacy"><p className="max-w-[62ch] text-[16px]">Clarity has no account, no server for your boards and no tracking. Photos are opened, shrunk, arranged and printed inside this browser. Nothing you add is sent anywhere. Location data inside your photos stays in the originals and is left out of the pictures and PDFs you export; a backup file keeps the originals as they are.</p></Part>
      <Part id="keys" title="Keyboard shortcuts"><ShortcutList /></Part>
      <Part id="fonts" title="Fonts and credits"><p className="max-w-[62ch] text-[16px]">The fonts come with Clarity and are never fetched from another site: {Object.values(FONTS).map((f) => f.name).join(', ')}. Each is free to use and print under the SIL Open Font License. {`${FONTS.garamond.name} and the others were made smaller, and their joined letters removed, so that print matches the screen exactly.`} Icons are from Lucide, under the ISC License. The drawings were made for Clarity and are yours to use.</p><p className="mt-3 text-[16px]"><a className="link" href="/licenses.txt">Read the licences</a></p></Part>

      <Modal open={sure} onClose={() => setSure(false)} title={free.length === 1 ? 'Remove this photo?' : `Remove these ${free.length} photos?`} width={520}><div className="scroll mt-4 grid max-h-[40vh] grid-cols-4 gap-2">{free.map((a) => <Thumb key={a.id} id={a.id} alt={a.name} className="aspect-square w-full rounded-lg object-cover" />)}</div><p className="mt-4 text-[15px]">No board shows {free.length === 1 ? 'it' : 'them'}. {free.length === 1 ? 'It' : 'They'} will be gone from this device, and cannot be brought back unless you have the original somewhere else.</p><div className="mt-5 flex justify-end gap-2.5"><Button autoFocus onClick={() => setSure(false)}>Keep</Button><Button look="risk" onClick={async () => { const n = await deletePhotos(free.map((a) => a.id)); setSure(false); setNote({ text: `${n === 1 ? 'One photo' : `${n} photos`} removed. ${bytes(freeSize)} free again.` }); load() }}>Remove {bytes(freeSize)}</Button></div></Modal>
    </main>
  )
}
