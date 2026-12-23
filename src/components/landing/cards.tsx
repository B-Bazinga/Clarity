'use client'
import { BringToFront, Copy, Crop, FlipHorizontal2, Lock, Replace, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { cx } from '@/lib/cx'
import { calm } from './motion'
import { Note, Pic, Scene } from './pieces'
import { u } from './units'

type Shape = { name: string; w: number; h: number; pad: [number, number, number]; paper: string; round: string; line?: string }
const FLAT = '0% 0% 0% 0% / 0% 0% 0% 0%'
const SHAPES: Shape[] = [
  { name: 'Polaroid', w: 430, h: 412, pad: [19, 19, 62], paper: '#fff', round: FLAT },
  { name: 'Circle', w: 372, h: 372, pad: [0, 0, 0], paper: 'transparent', round: '50% 50% 50% 50% / 50% 50% 50% 50%' },
  { name: 'Arch', w: 340, h: 412, pad: [0, 0, 0], paper: 'transparent', round: '50% 50% 0% 0% / 41% 41% 0% 0%' },
  { name: 'Border', w: 430, h: 344, pad: [16, 16, 16], paper: '#fff', round: FLAT, line: '#8391A3' },
]
const SMALL: [CSSProperties, CSSProperties][] = [[{ background: '#fff', padding: `${u(4)} ${u(4)} ${u(12)}`, boxShadow: '0 1px 4px rgb(0 0 0/.25)' }, {}], [{}, { borderRadius: '50%', width: u(50), height: u(50) }], [{}, { borderRadius: '99px 99px 0 0', height: u(54) }], [{ background: '#fff', padding: u(5), boxShadow: '0 0 0 1px #8391A3' }, {}]]

/** The real controls, larger. The four frames can be tried here. */
export function PhotoCard() {
  const [on, set] = useState(0), box = useRef<HTMLDivElement>(null), mine = useRef(false), f = SHAPES[on]
  // shows each frame once when it comes into view, unless someone is already choosing
  useEffect(() => {
    if (calm()) return
    const t: ReturnType<typeof setTimeout>[] = []
    const o = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; o.disconnect(); [1, 2, 3, 0].forEach((n, i) => t.push(setTimeout(() => { if (!mine.current) set(n) }, 900 + i * 1300))) }, { threshold: 0.6 })
    o.observe(box.current!)
    return () => { o.disconnect(); t.forEach(clearTimeout) }
  }, [])
  const dot = (x: number, y: number, long = false, up = false) => <i key={`${x}${y}`} className="absolute rounded-full bg-white shadow-[0_0_0_2px_#2B5BE3]" style={{ left: `${x}%`, top: `${y}%`, width: long && !up ? u(20) : u(13), height: long && up ? u(20) : u(13), translate: '-50% -50%', scale: long ? '1 .7' : undefined }} />
  return (
    <div ref={box} className="u overflow-hidden rounded-[22px] bg-[#EFE4CF]"><div className="relative" style={{ '--u': 'calc(100cqw / 632)', height: u(632) } as CSSProperties}>
      <div aria-hidden className="morph absolute" style={{ left: u(255 - f.w / 2), top: u(338 - f.h / 2), width: u(f.w), height: u(f.h), rotate: '2deg', boxShadow: '0 0 0 2px #2B5BE3' }}>
        <div className="morph size-full" style={{ background: f.paper, padding: `${u(f.pad[0])} ${u(f.pad[1])} ${u(f.pad[2])}`, boxShadow: f.paper === '#fff' ? `0 2px 4px rgb(20 34 59/.12), 0 6px 16px rgb(20 34 59/.16), inset 0 0 0 1px ${f.line ?? 'transparent'}` : '0 0 0 rgb(20 34 59/0), 0 0 0 rgb(20 34 59/0), inset 0 0 0 1px transparent' }}><img src="/art/sea.svg" alt="" className="morph block size-full object-cover" style={{ borderRadius: f.round }} /></div>
        <span className="absolute inset-x-0 whitespace-nowrap text-center transition-opacity duration-300" style={{ bottom: u(10), font: `400 ${u(40.8)}/1.2 cl-reenie, cursive`, color: '#1D3557', opacity: on ? 0 : 1 }}>Two weeks by the sea, June</span>
        {[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => dot(x, y))}{dot(50, 0, true)}{dot(50, 100, true)}{dot(0, 50, true, true)}{dot(100, 50, true, true)}<i className="absolute grid place-items-center rounded-full bg-white text-[#2B5BE3] shadow-md" style={{ left: '50%', bottom: u(-46), width: u(28), height: u(28), translate: '-50%' }}><RotateCw size="60%" /></i>
        <i className="absolute bg-[#F0B429] opacity-80" style={{ left: '50%', top: u(-20), width: u(140), height: u(38), translate: '-50%', rotate: '-6deg' }} />
      </div>
      <div aria-hidden className="absolute flex items-center rounded-xl bg-[#14223B] text-white" style={{ left: u(108), top: u(42), padding: `${u(12)} ${u(8)}`, borderRadius: u(14) }}>{[Crop, FlipHorizontal2, Replace, BringToFront, Lock, Copy].map((I, i) => <I key={i} style={{ width: u(21), height: u(21), margin: `0 ${u(11)}` }} />)}</div>
      <div role="group" aria-label="Try a frame" className="absolute rounded-2xl bg-white" style={{ right: u(24), top: u(172), width: u(200), padding: u(18), boxShadow: '0 8px 24px rgb(20 34 59/.14)' }}><p className="font-semibold" style={{ fontSize: u(14), marginBottom: u(12) }}>Frame</p><div className="grid grid-cols-2" style={{ gap: u(12) }}>{SHAPES.map((x, i) => <button key={x.name} type="button" aria-pressed={on === i} className="text-center font-medium" style={{ fontSize: u(13) }} onClick={() => { mine.current = true; set(i) }}><span className={cx('grid place-items-center transition-[background,box-shadow] duration-200', on === i ? 'bg-[#E4ECFE] shadow-[0_0_0_2px_#2B5BE3]' : 'bg-[#F0F4F6] hover:bg-[#E3EAEE]')} style={{ height: u(74), borderRadius: u(9) }}><span style={SMALL[i][0]}><img src="/art/sea.svg" alt="" className="block object-cover" style={{ width: u(48), height: u(42), ...SMALL[i][1] }} /></span></span><span className="block" style={{ marginTop: u(6) }}>{x.name}</span></button>)}</div></div>
    </div></div>
  )
}

const W = 616, H = 266
type P = { x: number; y: number }
const curve = (a: P, b: P) => `M${a.x} ${a.y}C${a.x + (b.x - a.x) * 0.35} ${a.y - 68} ${b.x - (b.x - a.x) * 0.375} ${b.y + 66} ${b.x} ${b.y}`
/** A note and a photo joined by a line that keeps up, whoever moves them. */
export function ArrowCard() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = box.current!, [note, pic] = root.querySelectorAll<HTMLElement>('[data-end]'), line = root.querySelector('path')!, [c1, c2] = root.querySelectorAll('circle')
    const off = [{ x: 0, y: 0 }, { x: 0, y: 0 }], room = [{ l: -36, r: 120, t: -36, b: 46 }, { l: -120, r: 26, t: -32, b: 42 }]
    const draw = () => {
      const a = { x: 238 + off[0].x, y: 128 + off[0].y }, b = { x: 386 + off[1].x, y: 133 + off[1].y }
      ;[note, pic].forEach((e, i) => { e.style.translate = `calc(var(--u) * ${off[i].x}) calc(var(--u) * ${off[i].y})` })
      line.setAttribute('d', curve(a, b)); c1.setAttribute('cx', `${a.x}`); c1.setAttribute('cy', `${a.y}`); c2.setAttribute('cx', `${b.x}`); c2.setAttribute('cy', `${b.y}`)
    }
    let frame = 0, held: { i: number; id: number; x: number; y: number; from: P } | null = null
    // one slow wander when it is first seen, to show that the line follows
    const wander = () => { const t0 = performance.now(), go = (now: number) => { const t = Math.min(1, (now - t0) / 4200), k = Math.sin(t * Math.PI); off[1] = { x: -54 * k * Math.sin(t * 5), y: 36 * Math.sin(t * Math.PI * 2) }; off[0] = { x: 10 * k, y: -26 * Math.sin(t * Math.PI * 2) }; if (t === 1) { off[0] = { x: 0, y: 0 }; off[1] = { x: 0, y: 0 } } draw(); if (t < 1) frame = requestAnimationFrame(go) }; frame = requestAnimationFrame(go) }
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); if (!calm()) wander() } }, { threshold: 0.8 })
    o.observe(root)
    const down = (e: PointerEvent) => { const el = (e.target as Element).closest<HTMLElement>('[data-end]'); if (!el || e.button) return; if (e.pointerType === 'mouse') e.preventDefault(); o.disconnect(); cancelAnimationFrame(frame); const i = el === note ? 0 : 1; held = { i, id: e.pointerId, x: e.clientX, y: e.clientY, from: { ...off[i] } }; el.setPointerCapture(e.pointerId); el.dataset.held = '' }
    const move = (e: PointerEvent) => { if (!held || e.pointerId !== held.id) return; const k = W / root.clientWidth, r = room[held.i]; off[held.i] = { x: Math.max(r.l, Math.min(r.r, held.from.x + (e.clientX - held.x) * k)), y: Math.max(r.t, Math.min(r.b, held.from.y + (e.clientY - held.y) * k)) }; draw() }
    const up = () => { if (held) delete [note, pic][held.i].dataset.held; held = null }
    root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up)
    return () => { o.disconnect(); cancelAnimationFrame(frame); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up) }
  }, [])
  return (
    <div ref={box}><Scene wide={W} high={H} className="overflow-hidden rounded-[22px] bg-sky">
      <Note end bold="Save 6,000" text="for the trip. 500 a month from January." bg="#FBE08A" x={44} y={46} w={190} h={164} r={-3} size={21} /><Pic end src="sea" edge={8} x={392} y={40} w={190} h={176} r={3} />
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${W} ${H}`} fill="none" stroke="#2B5BE3" strokeWidth="4" strokeLinecap="round"><path d={curve({ x: 238, y: 128 }, { x: 386, y: 133 })} /><circle cx="238" cy="128" r="7" fill="#fff" /><circle cx="386" cy="133" r="7" fill="#fff" /></svg>
    </Scene></div>
  )
}
