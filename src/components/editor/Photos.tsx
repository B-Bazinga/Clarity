'use client'
import { Camera, Images, Plus, Search, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ART, artId, assetInfo, deletePhotos, isArt, listPhotos, thumbBlob, type AssetInfo } from '@/features/storage/assets'
import { addFiles, addPicture } from '@/features/editor/actions'
import { currentSurface, ed, useEditor } from '@/features/editor/store'
import { Button, useLater } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { useDragOut } from './dragout'

const urls = new Map<string, string>()
export function Thumb({ id, className, style, alt = '' }: { id: string; className?: string; style?: React.CSSProperties; alt?: string }) {
  const [src, set] = useState<string | null>(() => (isArt(id) ? `/art/${id.slice(4)}.svg` : urls.get(id) ?? null))
  useEffect(() => {
    if (isArt(id)) { queueMicrotask(() => set(`/art/${id.slice(4)}.svg`)); return }
    const have = urls.get(id)
    if (have) { queueMicrotask(() => set(have)); return }
    let on = true
    void thumbBlob(id).then((b) => { if (!b) return; const u = urls.get(id) ?? URL.createObjectURL(b); urls.set(id, u); if (on) set(u) })
    return () => { on = false }
  }, [id])
  return src ? <img src={src} alt={alt} draggable={false} className={className} style={style} /> : <span className={cx('block bg-fill', className)} style={style} />
}

type Filter = 'all' | 'board' | 'unused' | 'ours'
export function usePhotos() {
  const [photos, set] = useState<AssetInfo[] | null>(null)
  const load = useCallback(() => { void listPhotos().then(set) }, [])
  useEffect(load, [load])
  return { photos, load }
}

const ours: AssetInfo[] = Object.entries(ART).map(([k, name]) => ({ id: artId(k), name, w: 800, h: 600, size: 0, mime: '', added: 0 }))

export function useFilePicker(onFiles: (f: File[]) => void) {
  const input = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null)
  const take = (e: React.ChangeEvent<HTMLInputElement>) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f) }
  return {
    open: () => input.current?.click(), openCamera: () => camera.current?.click(),
    inputs: <><input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={take} data-testid="photo-input" /><input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={take} /></>,
  }
}

export function PhotoGrid({ onPick, chosen, phone, columns = 2 }: { onPick(a: AssetInfo): void; chosen?: string[]; phone?: boolean; columns?: number }) {
  const { photos, load } = usePhotos(), project = useEditor((s) => s.project), [filter, setFilter] = useState<Filter>('all'), [find, setFind] = useState<string | null>(null), q = useLater(find ?? '').trim().toLowerCase()
  const [unused, setUnused] = useState<Set<string>>(new Set())
  const drag = useDragOut<AssetInfo>((a, at) => addPicture(a, at))
  const here = useMemo(() => new Set(Object.values(project?.elements ?? {}).flatMap((e) => (e.type === 'image' ? [e.asset] : []))), [project])
  useEffect(() => { void import('@/features/storage/assets').then((m) => m.unusedPhotos()).then((l) => setUnused(new Set(l.map((a) => a.id)))) }, [photos, project])
  // photos added elsewhere on this page show up here as well
  const count = here.size
  useEffect(load, [count, load])
  const mine = photos ?? [], free = (a: AssetInfo) => unused.has(a.id) && !here.has(a.id)
  const base = filter === 'ours' || (filter === 'all' && !mine.length) ? ours : filter === 'board' ? [...mine, ...ours].filter((a) => here.has(a.id)) : filter === 'unused' ? mine.filter(free) : mine
  const list = q ? base.filter((a) => a.name.toLowerCase().includes(q)) : base
  const cols: AssetInfo[][] = Array.from({ length: columns }, () => []), tall = Array(columns).fill(0)
  for (const a of list) { const i = tall.indexOf(Math.min(...tall)); cols[i].push(a); tall[i] += Math.min(1.5, Math.max(0.6, a.h / a.w)) + 0.06 }
  const chip = (f: Filter, l: string) => <button type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{l}</button>
  const empty = q ? `Nothing called “${find}”.` : filter === 'board' ? 'No photos on this board yet.' : 'Every photo is on a board.'
  return (
    <>
      <div className="scroll -mx-[18px] my-3.5 flex flex-none gap-[7px] overflow-x-auto px-[18px] pb-0.5 [scrollbar-width:none]">
        <button type="button" className="chip !px-2.5" aria-label="Search photos" aria-pressed={find !== null} onClick={() => setFind(find === null ? '' : null)}><Search size={16} /></button>
        {chip('all', mine.length ? `All ${mine.length}` : 'All')}{chip('board', 'On this board')}{mine.length > 0 && chip('unused', 'Unused')}{mine.length > 0 && chip('ours', 'Drawings')}
      </div>
      {find !== null && <div className="fld mb-3"><Search size={15} className="text-soft" /><input autoFocus aria-label="Search photos" placeholder="Search by name" value={find} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setFind(e.target.value)} />{find && <button type="button" aria-label="Clear" onClick={() => setFind('')}><X size={15} /></button>}</div>}
      {photos && !mine.length && filter === 'all' && !q && <p className="mb-3 text-[13.5px] leading-snug text-soft">Your photos will be kept here. Until then, these drawings come with Clarity.</p>}
      {filter === 'unused' && list.length > 0 && !q && <Button look="edge" size="sm" icon={Trash2} className="mb-3" onClick={async () => { const n = await deletePhotos(list.map((a) => a.id)); load(); ed().toast(n === 1 ? 'One photo removed from this device.' : `${n} photos removed from this device.`) }}>Remove these {list.length} from this device</Button>}
      {photos && !list.length && <p className="py-6 text-center text-[14px] text-soft">{empty}</p>}
      <div className="grid items-start gap-[9px] pb-4" style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))` }}>
        {cols.map((c, i) => <div key={i} className="grid gap-[9px]">{c.map((a) => {
          const n = chosen?.indexOf(a.id) ?? -1
          return (
            <button key={a.id} type="button" title={a.name} aria-label={`Add ${a.name}`} aria-pressed={chosen ? n >= 0 : undefined} className="relative block w-full overflow-hidden rounded-lg transition-opacity hover:opacity-85" style={{ aspectRatio: `${Math.min(1.7, Math.max(0.66, a.w / a.h))}` }} {...(phone ? {} : drag(a))} onClick={() => onPick(a)}>
              <Thumb id={a.id} className="size-full object-cover" />
              {n >= 0 && <><i className="absolute inset-0 rounded-lg shadow-[inset_0_0_0_3px_var(--c-pick)]" /><i className="absolute right-2 top-2 grid size-[26px] place-items-center rounded-full bg-pick text-[14px] font-semibold not-italic text-[var(--c-on-ink)]">{n + 1}</i></>}
            </button>
          )
        })}</div>)}
      </div>
    </>
  )
}

export function PhotosPanel() {
  const pick = useFilePicker((f) => void addFiles(f))
  return (
    <>
      {pick.inputs}
      <Button look="ink" icon={Plus} className="w-full flex-none" onClick={pick.open}>Add photos</Button>
      <PhotoGrid onPick={(a) => addPicture(a)} />
      <p className="sticky bottom-3 mt-auto flex-none rounded-xl bg-paper px-3.5 py-3 text-[13.5px] leading-snug shadow-[0_0_0_1px_var(--c-line)]">Photos stay on this device. The originals are never changed.</p>
    </>
  )
}

/** Phone: choose several, then add them together. */
export function PhotoSheet({ onDone }: { onDone(): void }) {
  const [chosen, set] = useState<string[]>([])
  const pick = useFilePicker((f) => { onDone(); void addFiles(f) })
  const add = async () => {
    onDone()
    const st = ed(), s = currentSurface(st)
    if (!s) return
    const v = st.view, mid = { x: (st.size.w / 2 - v.x) / v.s, y: (st.size.h / 2 - v.y) / v.s }, ids: string[] = []
    for (const [i, id] of chosen.entries()) {
      const a = await assetInfo(id)
      const made = a && addPicture(a, { x: mid.x + (i - (chosen.length - 1) / 2) * 60, y: mid.y + (i - (chosen.length - 1) / 2) * 60 })
      if (made) ids.push(made)
    }
    if (ids.length > 1) ed().select(ids)
  }
  return (
    <>
      {pick.inputs}
      <div className="mt-3 grid grid-cols-2 gap-2.5"><Button look="ink" icon={Images} onClick={pick.open}>Choose</Button><Button look="edge" icon={Camera} onClick={pick.openCamera}>Camera</Button></div>
      <PhotoGrid phone columns={3} chosen={chosen} onPick={(a) => set((c) => (c.includes(a.id) ? c.filter((x) => x !== a.id) : [...c, a.id]))} />
      {chosen.length > 0 && <div className="sticky bottom-0 bg-paper pt-2"><Button look="sun" size="lg" className="w-full" onClick={add}>{chosen.length === 1 ? 'Add 1 photo' : `Add ${chosen.length} photos`}</Button></div>}
    </>
  )
}
