'use client'
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Download, LoaderCircle, Share, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { paperName } from '@/features/document/create'
import { grow } from '@/features/document/geometry'
import { assetsOf } from '@/features/document/commands'
import { BOARD, UNITS_PER_MM, type Project } from '@/features/document/types'
import { softPhotos, type SoftPhoto } from '@/features/export/quality'
import { Cancelled, cropMarks, DPI, guessSize, MARKS, render, sheet, type Kind, type Result } from '@/features/export/render'
import { composeSurface, facesNeeded } from '@/features/scene/compose'
import { forgetMeasurements, measurer, paint } from '@/features/scene/canvas'
import { loadFaces } from '@/features/scene/fonts'
import { exportBoard, noteBackup } from '@/features/storage/archive'
import { assetInfo, pictures, type AssetInfo } from '@/features/storage/assets'
import { message } from '@/features/storage/errors'
import { loadProject } from '@/features/storage/projects'
import { bytes, fileName, saveFile } from '@/lib/format'
import { Button, IconButton, Menu, Modal, Segments, Tips, Toggle } from '@/components/ui/kit'
import { cx } from '@/lib/cx'

type Format = Kind | 'board'
const FORMATS: [Format, string, string][] = [['pdf', 'PDF', 'Print'], ['png', 'PNG', 'Picture'], ['jpeg', 'JPEG', 'Smaller'], ['board', 'Board', 'Backup']]

/** The page as it will come out, with its bleed and crop marks. */
function Preview({ project, id, bleed, marks, ready, className }: { project: Project; id: string; bleed: boolean; marks: boolean; ready: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [n, again] = useState(0)
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
  useEffect(() => { let t = 0; const off = pictures.onChange(() => { cancelAnimationFrame(t); t = requestAnimationFrame(() => again((x) => x + 1)) }); return () => { off(); cancelAnimationFrame(t) } }, [])
  const s = useMemo(() => sheet(project, id, bleed), [project, id, bleed])
  useEffect(() => {
    const c = canvas.current
    if (!c || !s || !size.w) return
    const pad = id !== BOARD && marks ? Math.max(MARKS * UNITS_PER_MM, s.bleed + 7 * UNITS_PER_MM) : s.bleed, area = grow(s.box, pad)
    const k = Math.min(size.w / area.w, size.h / area.h), d = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d')!
    c.width = Math.round(area.w * k * d); c.height = Math.round(area.h * k * d); c.style.width = `${area.w * k}px`; c.style.height = `${area.h * k}px`
    g.setTransform(k * d, 0, 0, k * d, -area.x * k * d, -area.y * k * d)
    const paper = grow(s.box, s.bleed)
    g.save(); g.shadowColor = 'rgba(20,34,59,.24)'; g.shadowBlur = 26 * d; g.shadowOffsetY = 8 * d; g.fillStyle = '#fff'; g.fillRect(paper.x, paper.y, paper.w, paper.h); g.restore()
    g.save(); g.beginPath(); g.rect(paper.x, paper.y, paper.w, paper.h); g.clip()
    paint(g, composeSurface(project, s.surface, measurer, 0, paper), (a, px, grey) => pictures.get(a, px, grey)); g.restore()
    const ink = getComputedStyle(c).color
    if (s.bleed) { g.strokeStyle = '#E0357A'; g.lineWidth = 1 / k; g.setLineDash([5 / k, 4 / k]); g.strokeRect(s.box.x, s.box.y, s.box.w, s.box.h); g.setLineDash([]) }
    if (pad > s.bleed) { g.strokeStyle = ink; g.lineWidth = 1.5 / k; g.beginPath(); for (const m of cropMarks(s.box, Math.max(s.bleed, 8) + 4, 20)) { g.moveTo(m[0], m[1]); g.lineTo(m[2], m[3]) } g.stroke() }
  }, [project, id, s, size, marks, n, ready])
  return <div ref={box} className={cx('grid place-items-center', className)}>{s ? <canvas ref={canvas} role="img" aria-label={`Preview of ${s.name}`} className="absolute" /> : <p className="text-center text-soft">There is nothing on the board yet.</p>}</div>
}

export function ExportPage() {
  const q = useSearchParams(), id = q.get('id') ?? '', [project, setProject] = useState<Project | null>(null), [bad, setBad] = useState<string | null>(null)
  const [kind, setKind] = useState<Format>('pdf'), [at, setAt] = useState(BOARD), [pages, setPages] = useState<string[]>([]), [bleed, setBleed] = useState(false), [marks, setMarks] = useState(false), [ready, setReady] = useState(0)
  const [soft, setSoft] = useState<(SoftPhoto & { page: string })[]>([]), [info, setInfo] = useState<Map<string, AssetInfo>>(new Map())
  const [job, setJob] = useState<{ done: number; words: string } | null>(null), stop = useRef<AbortController | null>(null), [made, setMade] = useState<(Result & { kind: Format }) | null>(null), [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const got = await loadProject(id)
        if (!got) { setBad('This board is not on this device.'); return }
        const p = got.project, want = q.get('page'), first = p.frames.some((f) => f.id === want) ? want! : BOARD
        setProject(p); setAt(first); setPages([first])
        document.title = `Export ${p.name} – Clarity`
        if (await loadFaces(facesNeeded(p))) forgetMeasurements()
        setReady(1)
        const m = new Map<string, AssetInfo>(), s: (SoftPhoto & { page: string })[] = []
        for (const a of assetsOf(p)) { const i = await assetInfo(a); if (i) m.set(a, i) }
        for (const f of p.frames) for (const x of await softPhotos(p, f, async (a) => m.get(a) ?? null)) s.push({ ...x, page: f.id })
        setInfo(m); setSoft(s)
      } catch (e) { setBad(message(e, 'This board could not be opened.')) }
    })()
    return () => stop.current?.abort()
  }, [id, q])

  const o = useMemo(() => ({ kind: kind === 'board' ? 'pdf' as const : kind, pages, bleed: bleed && kind !== 'board', marks: marks && kind === 'pdf' }), [kind, pages, bleed, marks])
  const run = useCallback(async () => {
    if (!project) return
    setFailed(null)
    try {
      if (kind === 'board') { setJob({ done: 0.5, words: 'Putting the file together' }); const blob = await exportBoard(project); setMade({ blob, name: `${fileName(project.name)}.vboard`, dpi: 0, kind }); saveFile(blob, `${fileName(project.name)}.vboard`); noteBackup(); return }
      stop.current = new AbortController()
      setJob({ done: 0, words: 'Starting' })
      const r = await render(project, o, (done, words) => setJob({ done, words }), stop.current.signal)
      saveFile(r.blob, r.name)
      setMade({ ...r, kind })
    } catch (e) { if (!(e instanceof Cancelled)) { console.error(e); setFailed(message(e, 'The file could not be made. Your board is safe. Try fewer pages, or another format.')) } } finally { setJob(null); stop.current = null }
  }, [project, kind, o])

  if (bad) return <main className="grid min-h-dvh place-items-center bg-sky p-6 text-center"><div><h1 className="h text-[42px]">Nothing to export</h1><p className="mb-7 mt-4 text-[17px]">{bad}</p><Link href="/boards" className="btn btn-ink">Your boards</Link></div></main>
  if (!project) return <main className="grid h-dvh place-items-center bg-sky" aria-busy><LoaderCircle className="animate-spin" size={26} aria-label="Opening" /></main>

  const all = [...project.frames.map((f) => f.id), BOARD], nameOf = (p: string) => project.frames.find((f) => f.id === p)?.name ?? 'The whole board', frame = project.frames.find((f) => f.id === at), sizeOf = (p: string) => { const f = project.frames.find((x) => x.id === p); return f ? paperName(f) : 'no edges' }
  const step = (d: number) => { const n = all[(all.indexOf(at) + d + all.length) % all.length]; setAt(n); if (pages.length < 2) setPages([n]) }
  const toggle = (p: string) => { setAt(p); setPages((l) => (l.includes(p) ? (l.length > 1 ? l.filter((x) => x !== p) : l) : all.filter((x) => l.includes(x) || x === p))) }
  const warn = kind === 'board' ? [] : soft.filter((s) => pages.includes(s.page)), back = `/board?id=${id}${frame ? `&page=${frame.id}` : ''}`
  const save = kind === 'board' ? 'Save a backup file' : `Save ${kind === 'jpeg' ? 'JPEG' : kind.toUpperCase()}`, bleedMm = frame?.bleed ?? 3
  const guess = kind === 'board' ? [...info.values()].reduce((n, a) => n + a.size, 30000) : guessSize(project, o, (a) => info.get(a) ?? null)
  const facts = kind === 'board' ? `The board, its pages and every original photo, about ${bytes(guess)}. Any computer can open it in Clarity.` : `${frame && pages.length === 1 ? `${frame.width === 304.8 ? '305' : +frame.width.toFixed(1)} × ${frame.height === 304.8 ? '305' : +frame.height.toFixed(1)} mm, ` : pages.length > 1 ? `${pages.length} pages, ` : ''}${DPI} DPI, about ${bytes(guess)}. Made on this device.`
  const Warning = warn.length > 0 && <div className="warn"><TriangleAlert size={18} className="flex-none" /><span><b className="font-semibold">{warn.length === 1 ? '1 photo' : `${warn.length} photos`} will print soft.</b> {warn[0].name} is sharp up to {warn[0].cm.toFixed(1)} cm wide. <Link className="link" href={`/board?id=${id}&page=${warn[0].page}&select=${warn[0].placement}`}>Make it smaller</Link></span></div>
  const action = job ? <div role="status"><div className="mb-2 flex justify-between text-[14.5px]"><span>{job.words}</span><span className="tabular-nums text-soft">{Math.round(job.done * 100)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-fill"><i className="block h-full rounded-full bg-pick transition-[width] duration-200" style={{ width: `${Math.max(3, job.done * 100)}%` }} /></div><Button look="edge" className="mt-3 w-full" onClick={() => stop.current?.abort()}>Cancel</Button></div>
    : <Button look="sun" size="lg" icon={Download} className="w-full" onClick={run}>{save}</Button>
  const problem = failed && <p role="alert" className="mb-3 text-[14.5px] font-medium text-danger">{failed}</p>
  const shop = kind !== 'board' && pages.some((p) => p !== BOARD) && <><Toggle label={`Add ${bleedMm} mm bleed`} on={bleed} onChange={setBleed} />{kind === 'pdf' && <Toggle label="Crop marks" on={marks} onChange={setMarks} />}</>

  return (
    <Tips>
      <main className="flex min-h-dvh flex-col bg-sky md:grid md:h-dvh md:grid-rows-1 md:grid-cols-[1fr_minmax(340px,420px)]">
        <section aria-label="Preview" className="relative h-[56dvh] flex-none md:h-auto">
          <Link href={back} className="btn btn-quiet absolute left-2 top-[max(8px,env(safe-area-inset-top))] z-10 max-md:!px-3 md:left-6 md:top-6"><ArrowLeft size={18} /><span className="max-md:sr-only">Back to the board</span></Link>
          <Preview project={project} id={at} bleed={o.bleed} marks={o.marks} ready={ready} className="absolute inset-x-6 bottom-12 top-14 md:bottom-[76px] md:top-[76px]" />
          <div className="absolute inset-x-0 bottom-[22px] flex items-center justify-center gap-1.5 text-[14px] font-medium max-md:hidden"><IconButton icon={ChevronLeft} label="Page before" size={18} disabled={all.length < 2} onClick={() => step(-1)} />{nameOf(at)}{all.length > 1 && `, ${all.indexOf(at) + 1} of ${all.length}`}<IconButton icon={ChevronRight} label="Next page" size={18} disabled={all.length < 2} onClick={() => step(1)} /></div>
        </section>

        <aside className="hidden flex-col bg-paper md:scroll md:flex md:px-[34px] md:pb-9 md:pt-9">
          <h1 className="h text-[38px]">Export</h1>
          <div role="group" aria-label="Format" className="mb-5 mt-6 grid grid-cols-4 gap-2">{FORMATS.map(([f, t, m]) => <button key={f} type="button" aria-pressed={kind === f} className={cx('tile !block rounded-[10px] px-1 pb-3 pt-[13px] text-center leading-[1.3]', kind === f && 'picked')} onClick={() => setKind(f)}><b className="block font-semibold">{t}</b><span className="text-[12.5px] text-soft">{m}</span></button>)}</div>
          {kind !== 'board' && <section className="sec"><h2 className="lab">Pages</h2>{all.map((p) => { const on = pages.includes(p); return <label key={p} className="flex cursor-pointer items-center gap-[11px] text-[15px]"><input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggle(p)} /><i aria-hidden className={cx('grid size-5 flex-none place-items-center rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pick', on ? 'bg-pick text-[var(--c-on-ink)]' : 'shadow-[inset_0_0_0_1.5px_var(--c-line-strong)]')}>{on && <Check size={14} />}</i><span className="truncate">{nameOf(p)}, {sizeOf(p)}</span></label> })}</section>}
          {shop && <section className="sec"><h2 className="lab">For the print shop</h2>{shop}</section>}
          {Warning}<span className="min-h-6 flex-1" />
          <p className="mb-3 text-[14px] text-soft">{facts}</p>{problem}{action}
        </aside>

        <section className="relative flex flex-1 flex-col rounded-t-[22px] bg-paper px-[18px] pb-[max(24px,env(safe-area-inset-bottom))] pt-5 md:hidden">
          <div className="flex items-center justify-between gap-3"><h1 className="h text-[28px]">Export</h1><Menu align="end" trigger={<button type="button" className="flex min-w-0 items-center gap-1 text-[15px] font-medium"><span className="truncate">{pages.length > 1 ? `${pages.length} pages` : `${nameOf(at)}, ${sizeOf(at)}`}</span><ChevronDown size={16} className="flex-none" /></button>} items={[...all.map((p) => ({ label: `${nameOf(p)}, ${sizeOf(p)}`, on: pages.length === 1 && pages[0] === p, run: () => { setAt(p); setPages([p]) } })), project.frames.length > 1 && { label: 'All print frames', on: pages.length > 1, run: () => { setPages(project.frames.map((f) => f.id)); setAt(project.frames[0].id) } }]} /></div>
          <Segments label="Format" className="my-3.5 !text-[15px] [&_button]:!min-h-10" value={kind} options={FORMATS.map(([f, t]) => ({ value: f, label: f === 'board' ? 'Backup' : t }))} onChange={(v) => setKind(v as Format)} />
          {Warning}{shop && <div className="mt-2">{shop}</div>}
          <p className="mt-3 text-[14px] text-soft">{facts}</p><span className="min-h-5 flex-1" />{problem}{action}
        </section>
      </main>
      <Modal open={!!made} onClose={() => setMade(null)} title={made?.kind === 'board' ? 'Backed up' : made?.kind === 'pdf' ? 'Ready for the wall' : 'Your picture is ready'} width={660}>{made && <Done made={made} back={back} project={project} at={at} ready={ready} onBackup={() => { setMade(null); setKind('board') }} />}</Modal>
    </Tips>
  )
}

function Done({ made, back, project, at, ready, onBackup }: { made: Result & { kind: Format }; back: string; project: Project; at: string; ready: number; onBackup(): void }) {
  const file = useMemo(() => new File([made.blob], made.name, { type: made.blob.type || 'application/octet-stream' }), [made]), can = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches
  return (
    <div className="mt-3 grid gap-5 sm:grid-cols-[190px_1fr]">
      <div className="relative h-[190px] overflow-hidden rounded-[14px] bg-sun sm:h-[220px]"><div className="absolute inset-5 -rotate-3"><Preview project={project} id={at} bleed={false} marks={false} ready={ready} className="relative h-full" /></div></div>
      <div className="flex flex-col">
        <p className="text-[16px]"><b className="break-words font-semibold">{made.name}</b> is in your downloads, {bytes(made.blob.size)}.</p>
        <p className="mt-3 text-[16px] text-soft">{made.kind === 'pdf' ? 'Print it at 100%, not “fit to page”.' : made.kind === 'board' ? 'Keep it somewhere other than this device. Open it from the boards page to get everything back.' : made.dpi < DPI ? `Made at ${made.dpi} DPI, the most this device can draw at that size.` : `Made at ${DPI} DPI.`}</p>
        <span className="min-h-5 flex-1" />
        <div className="flex flex-wrap gap-2.5"><Link href={back} className="btn btn-ink">Back to the board</Link>{can ? <Button look="edge" icon={Share} onClick={() => void navigator.share({ files: [file], title: made.name }).catch(() => {})}>Share</Button> : made.kind === 'board' ? <Button look="edge" onClick={() => saveFile(made.blob, made.name)}>Save again</Button> : <Button look="edge" onClick={onBackup}>Save a backup</Button>}</div>
      </div>
    </div>
  )
}
