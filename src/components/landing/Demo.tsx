'use client'
import { ArrowLeft, Check, ChevronDown, Download, Ellipsis, Image as ImageIcon, Link2, Maximize, Minus, MousePointer2, Palette, Pause, Play, Plus, Redo2, Shapes, Spline, StickyNote, Type, Undo2, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { cx } from '@/lib/cx'
import { calm, Loose, tidy } from './motion'
import { u } from './units'
import { DESK, lengthOf, PHONE, SCRIPT, startOf, stateAt, stepAt, STEPS, type Layout, type Piece, type Pose, type State } from './tour'

const PAGES: [string, string, number][] = [['Board', 'example', 46], ['Year poster', 'poster', 26], ['Postcard', 'postcard', 48], ['Hallway', 'square', 37]]
const SHORT = ['Add', 'Write', 'Arrange', 'Print']
const TOOLS: [LucideIcon, string][] = [[MousePointer2, 'Move'], [ImageIcon, 'Photos'], [Type, 'Text'], [StickyNote, 'Notes'], [Shapes, 'Shapes'], [Spline, 'Connect'], [Palette, 'Style']]
const box = (x: number, y: number, w?: number, h?: number): CSSProperties => ({ left: u(x), top: u(y), width: w === undefined ? undefined : u(w), height: h === undefined ? undefined : u(h) })
const icon = (n: number): CSSProperties => ({ width: u(n), height: u(n), flex: 'none' })

/** A small working picture of the editor. It tells its story once, and anything on it can be picked up. */
export function Demo({ phone, className }: { phone?: boolean; className?: string }) {
  const L = phone ? PHONE : DESK
  const [at, setAt] = useState(-1), [playing, setPlaying] = useState(false), [touched, setTouched] = useState(false)
  const root = useRef<HTMLDivElement>(null), told = useRef(false)
  const s = stateAt(at), step = stepAt(at), over = at < 0 || at === SCRIPT.length - 1

  // the first time it is in view it plays by itself, and it waits while nobody can see it
  useEffect(() => {
    const el = root.current!
    if (calm()) return
    let t: ReturnType<typeof setTimeout> | undefined
    const o = new IntersectionObserver(([e]) => {
      clearTimeout(t)
      if (e.isIntersecting && !told.current) t = setTimeout(() => { if (told.current) return; told.current = true; setAt(0); setPlaying(true) }, 900)
      if (!e.isIntersecting && told.current) setPlaying(false)
    }, { threshold: phone ? 0.6 : 0.5 })
    o.observe(el)
    return () => { clearTimeout(t); o.disconnect() }
  }, [phone])
  useEffect(() => {
    if (!playing) return
    const last = at >= SCRIPT.length - 1, t = setTimeout(() => (last ? setPlaying(false) : setAt(at + 1)), last ? 0 : at < 0 ? 0 : SCRIPT[at + 1].at - SCRIPT[at].at)
    return () => clearTimeout(t)
  }, [playing, at])

  const jump = (n: number) => { told.current = true; setTouched(false); tidy(root.current); setAt(startOf(n)); setPlaying(!calm()); if (calm()) setAt([2, 11, 19, 22][n]) }
  const toggle = () => { if (over) jump(0); else setPlaying(!playing) }
  const pick = () => { told.current = true; setTouched(true); setPlaying(false); setAt((i) => (i < 0 || stateAt(i).look === 'page' ? i : -1)) }

  return (
    <div ref={root} className={className} data-tour={at >= 0 || undefined} role="group" aria-label="A short tour of Clarity">
      <Loose snap onPick={pick} className={cx('u demo relative overflow-hidden', phone ? 'rounded-[26px]' : 'rounded-[20px]')}>
        <p className="sr-only">A board in Clarity: the year 2027 in large letters, with photos, notes and quotes around it.</p>
        <div aria-hidden className="relative select-none" data-page={s.look === 'page' || undefined} style={{ '--u': `calc(100cqw / ${L.wide})`, height: u(L.high) } as CSSProperties}>
          <i className="demo-sheet absolute bg-[#FCFBF7]" data-on={s.look === 'page' || undefined} style={box(...L.sheet)} />
          {L.pieces.map((p, i) => <Thing key={p.id} p={p} i={i} s={s} L={L} />)}
          <i className="absolute w-px bg-[#E0357A] transition-opacity duration-150" style={{ ...(phone ? box(272, 70, undefined, 470) : box(865.4, 70, undefined, 760)), opacity: s.guide ? 1 : 0 }} />
          {phone ? <PhoneTools s={s} /> : <DeskTools s={s} />}
          <div className="demo-toast absolute flex items-center bg-[#14223B] font-medium text-white" data-on={s.saved || undefined} style={{ left: '50%', bottom: u(phone ? 92 : 96), gap: u(9), padding: `${u(11)} ${u(17)}`, borderRadius: u(11), fontSize: u(15) }}><Check style={icon(18)} strokeWidth={2.4} />Year poster.pdf is in your downloads</div>
          <div className="demo-hand absolute left-0 top-0" data-press={s.press || undefined} data-together={s.together || undefined} style={{ transform: `translate(${u(L.spots[s.cursor][0])},${u(L.spots[s.cursor][1])})`, opacity: s.cursor === 'away' ? 0 : 1 }}>
            {phone ? <i className="block rounded-full border-2 border-white bg-[#14223B]/40" style={{ width: u(34), height: u(34), margin: `${u(-17)} 0 0 ${u(-17)}` }} /> : <svg viewBox="0 0 24 24" style={{ width: u(34), height: u(34), margin: `${u(-5)} 0 0 ${u(-5)}` }}><path d="M4 3l15 8.2-6.6 1.7L9 19z" fill="#14223B" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>}
          </div>
        </div>
      </Loose>
      <div className={cx('flex flex-wrap items-center gap-x-1 gap-y-2', phone ? 'mt-3.5' : 'mt-5')}>
        <button type="button" className="ib !size-11 hover:!bg-[#14223B]/10" aria-label={playing ? 'Pause the tour' : over ? 'Play the tour' : 'Go on with the tour'} onClick={toggle}>{playing ? <Pause size={19} fill="currentColor" strokeWidth={0} /> : <Play size={19} fill="currentColor" strokeWidth={0} />}</button>
        <div className="flex flex-1 max-md:justify-between md:flex-none md:gap-1">
          {STEPS.map((t, n) => { const on = !over && step === n; return <button key={t} type="button" aria-current={on ? 'step' : undefined} className="relative min-h-11 rounded-lg px-2.5 text-[15px] font-medium hover:bg-[#14223B]/10 md:px-3.5 md:text-[16px]" onClick={() => jump(n)}><span className="md:hidden">{SHORT[n]}</span><span className="max-md:hidden">{t}</span><i aria-hidden className="absolute inset-x-2.5 bottom-1.5 h-[2.5px] overflow-hidden rounded-full bg-[#14223B]/15 md:inset-x-3.5" style={{ opacity: on ? 1 : 0 }}>{on && <b key={at < 0 ? 0 : startOf(step)} className="demo-bar block h-full bg-[#14223B]" style={{ animationDuration: `${lengthOf(n)}ms`, animationPlayState: playing ? 'running' : 'paused' }} />}</i></button> })}
        </div>
        <span className="flex-1 max-md:hidden" />
        <p className="text-[15px] max-md:w-full max-md:pl-1.5 md:text-[16px]">{touched ? 'That’s how it feels. Snap included.' : 'Or pick something up and move it.'}</p>
      </div>
    </div>
  )
}

const put = (p: Pose) => `translate(${u(p.cx - p.w / 2)},${u(p.cy - p.h / 2)}) rotate(${p.r}deg) scale(${p.s})`

function Thing({ p, i, s, L }: { p: Piece; i: number; s: State; L: Layout }) {
  const photo = p.from === 0, gone = (s.look === 'page' && !p.page) || s.show < p.from
  let pose = p.board
  if (s.look === 'page' && p.page) pose = p.page
  else if (s.look === 'mess' && p.mess && s.home !== p.id) pose = p.mess
  else if (photo && (s.look === 'out' || s.look === 'stack')) pose = { ...p.board, cx: (s.look === 'out' ? -260 : L.stack.x) + ((i * 37) % 5) * 5, cy: L.stack.y + (s.look === 'out' ? 180 : 0) + ((i * 23) % 5) * 4, r: ((i * 29) % 7) * 3 - 9 }
  const wipes = p.kind === 'text' && p.id !== 'head' && p.id !== 'dates'
  return (
    <div data-loose={p.kind === 'tape' ? 'small' : ''} data-kind={p.kind} data-gone={gone || undefined} data-wipe={wipes || undefined} data-with={s.together && (photo && s.look === 'stack' || s.home === p.id) || undefined} className="demo-thing absolute left-0 top-0"
      style={{ width: u(pose.w), height: u(pose.h), transform: put(pose), '--i': i } as CSSProperties}>
      <Inside p={p} pose={pose} />
      {s.pick === p.id && <span className="absolute inset-0 shadow-[0_0_0_2px_#2B5BE3]">{[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => <i key={`${x}${y}`} className="absolute rounded-full bg-white shadow-[0_0_0_2px_#2B5BE3]" style={{ left: `${x}%`, top: `${y}%`, width: u(L.wide > 500 ? 11 : 9), height: u(L.wide > 500 ? 11 : 9), translate: '-50% -50%' }} />)}</span>}
    </div>
  )
}
/** Letters that arrive one after another when the words show up. */
const typed = (t: string, from = 0) => [...t].map((c, i) => <span key={i} className="demo-letter" style={{ '--n': i + from } as CSSProperties}>{c}</span>)

function Inside({ p, pose }: { p: Piece; pose: Pose }) {
  if (p.kind === 'photo') return <img src={`/art/${p.src}.svg`} alt="" draggable={false} className="size-full object-cover" style={{ borderRadius: p.circle ? '50%' : undefined }} />
  if (p.kind === 'pola') return <div className="paper size-full bg-white" style={{ padding: u(pose.w * 0.045) }}><img src={`/art/${p.src}.svg`} alt="" draggable={false} className="block w-full object-cover" style={{ height: `calc(100% - ${u(pose.w * 0.12)})` }} /><span className="block whitespace-nowrap text-center" style={{ font: `400 ${u(pose.w * 0.095)}/1.2 cl-reenie, cursive`, color: '#1D3557', marginTop: u(pose.w * 0.012) }}>{p.cap}</span></div>
  if (p.kind === 'note') return <div className="paper size-full" style={{ background: p.bg, color: '#142238', padding: u(p.board.w * 0.09), font: `400 ${u(p.size!)}/1.3 cl-worksans, sans-serif` }}><b className="font-semibold">{typed(p.bold!)}</b><br />{typed(p.text!, p.bold!.length)}</div>
  if (p.kind === 'text') return <div style={{ font: p.font!.replace('$', `${u(p.size!)}/${p.lh}`), color: p.color, letterSpacing: p.ls ? `${p.ls}em` : undefined, whiteSpace: 'pre', tabSize: `calc(var(--u) * ${p.size! * 3.2})` }}>{p.id === 'head' ? typed(p.text!) : p.id === 'dates' ? p.text!.split('\n').map((l) => { const [a, b] = l.split('\t'); return <div key={a} className="flex"><b className="font-semibold" style={{ width: u(48) }}>{a}</b>{b}</div> }) : p.text}</div>
  if (p.kind === 'tape') return <i className="block size-full bg-[#F0B429] opacity-85" />
  if (p.kind === 'palette') return <div className="flex size-full flex-col overflow-hidden" style={{ borderRadius: u(4) }}>{['#33614A', '#8CA56B', '#EFE4CF', '#F1B5AB', '#E2604A'].map((c) => <i key={c} className="flex-1" style={{ background: c }} />)}</div>
  if (p.kind === 'arrow') return <svg viewBox="0 0 160 72" className="size-full" fill="none" stroke="#1D3557" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M12 58Q52 2 120 18" /><path pathLength={1} d="M102 3L120 18L102 33" /></svg>
  return <div className="flex size-full items-center bg-white shadow-[0_0_0_1px_rgb(20_34_59/.1)]" style={{ gap: u(9), padding: `0 ${u(12)}`, borderRadius: u(6), font: `400 ${u(11)}/1.3 cl-worksans, sans-serif`, color: '#142238' }}><Link2 style={icon(15)} /><span><b className="block font-semibold">Coast path, seven-day route</b><span className="text-soft">coastpath.example</span></span></div>
}

const sheet = (r = 14): CSSProperties => ({ borderRadius: u(r) })

function DeskTools({ s }: { s: State }) {
  const page = s.look === 'page'
  return (
    <>
      <div className="sheet absolute flex items-center" style={{ ...box(16, 16, 310, 52), ...sheet(), padding: `0 ${u(17)}`, gap: u(9) }}><ArrowLeft style={icon(18)} strokeWidth={1.8} /><b className="font-head font-bold" style={{ fontSize: u(20), marginLeft: u(6) }}>2027</b><ChevronDown style={icon(16)} /><i className="bg-line" style={{ width: 1, height: u(20), margin: `0 ${u(4)}` }} /><Check style={icon(15)} className="text-ok" /><span className="whitespace-nowrap text-soft" style={{ fontSize: u(14) }}>Saved on this device</span></div>
      <div className="sheet absolute flex items-center" style={{ ...box(1210, 16, 214, 52), ...sheet(), padding: `0 ${u(7)} 0 ${u(17)}`, gap: u(20) }}><Undo2 style={icon(18)} className={s.show ? '' : 'opacity-40'} /><Redo2 style={icon(18)} className="opacity-40" /><span className="ml-auto flex items-center bg-[#FFC63F] font-semibold transition-transform duration-150" style={{ height: u(40), gap: u(9), padding: `0 ${u(17)}`, borderRadius: u(8), fontSize: u(15), transform: s.press && s.cursor === 'export' ? 'scale(.94)' : undefined }}><Download style={icon(17)} />Export</span></div>
      <div className="sheet absolute flex flex-col" style={{ ...box(16, 242, 74), ...sheet(), padding: u(6), gap: u(2) }}>{TOOLS.map(([I, t]) => <span key={t} className={cx('flex flex-col items-center justify-center font-medium transition-colors duration-150', s.tool === t && 'bg-pick-soft text-pick')} style={{ height: u(56), gap: u(5), borderRadius: u(9), fontSize: u(12) }}><I style={icon(20)} strokeWidth={1.75} />{t}</span>)}</div>
      <div className="sheet absolute flex items-center whitespace-nowrap font-medium" style={{ ...box(343, 828, 668, 56), ...sheet(), padding: u(6), fontSize: u(14) }}>{PAGES.map(([t, src, w], i) => <span key={t} className={cx('flex items-center transition-colors duration-150', (page ? 1 : 0) === i && 'bg-pick-soft text-pick')} style={{ height: u(44), gap: u(9), padding: `0 ${u(12)} 0 ${u(6)}`, borderRadius: u(9) }}><img src={`/previews/${src}.webp`} alt="" draggable={false} className="object-cover shadow-[0_0_0_1px_rgb(20_34_59/.12)]" style={{ width: u(w), height: u(34), borderRadius: u(4) }} />{t}</span>)}<i className="bg-line" style={{ width: 1, height: u(24), margin: `0 ${u(10)}` }} /><Plus style={icon(16)} /><span style={{ marginLeft: u(7) }}>New print frame</span></div>
      <div className="sheet absolute flex items-center justify-between" style={{ ...box(1262, 840, 162, 44), ...sheet(), padding: `0 ${u(14)}`, fontSize: u(14) }}><Minus style={icon(17)} /><span className="tabular-nums">{page ? '41%' : '73%'}</span><Plus style={icon(17)} /><Maximize style={icon(17)} /></div>
    </>
  )
}
function PhoneTools({ s }: { s: State }) {
  const page = s.look === 'page', tools: [LucideIcon, string][] = [[ImageIcon, 'Photos'], [Type, 'Text'], [StickyNote, 'Notes'], [Shapes, 'Shapes'], [Palette, 'Style']]
  return (
    <>
      <div className="sheet absolute flex items-center" style={{ ...box(10, 10, 370, 52), ...sheet(), padding: `0 ${u(6)} 0 ${u(13)}` }}><ArrowLeft style={icon(20)} /><span className="leading-tight" style={{ marginLeft: u(13) }}><b className="flex items-center font-head font-bold" style={{ fontSize: u(18), gap: u(4) }}>{page ? 'Year poster' : '2027'}<ChevronDown style={icon(15)} /></b><span className="block text-soft" style={{ fontSize: u(11.5) }}>{page ? 'A3' : 'Saved on this phone'}</span></span><span className="flex-1" /><Undo2 style={icon(20)} className={s.show ? '' : 'opacity-40'} /><Ellipsis style={{ ...icon(20), margin: `0 ${u(18)}` }} /><span className="grid place-items-center bg-[#FFC63F] transition-transform duration-150" style={{ width: u(46), height: u(40), borderRadius: u(9), transform: s.press && s.cursor === 'export' ? 'scale(.92)' : undefined }}><Download style={icon(20)} /></span></div>
      <div className="sheet absolute flex" style={{ ...box(10, 568, 370, 62), ...sheet(), padding: u(5) }}>{tools.map(([I, t]) => <span key={t} className={cx('flex flex-1 flex-col items-center justify-center font-medium transition-colors duration-150', s.tool === t && 'bg-pick-soft text-pick')} style={{ gap: u(4), borderRadius: u(10), fontSize: u(12) }}><I style={icon(21)} strokeWidth={1.75} />{t === 'Notes' ? 'Note' : t}</span>)}</div>
    </>
  )
}
