import type { CSSProperties, ReactNode } from 'react'
import { cx } from '@/lib/cx'

import { u } from './units'
export { u }
type Spot = { x: number; y: number; w: number; h?: number; r?: number; className?: string; /** can be picked up */ loose?: boolean; /** an end of a line that follows */ end?: boolean; /** the same piece in the pile and in the plan */ pair?: string; k?: number }
const spot = ({ x, y, w, h, r, k }: Spot): CSSProperties => ({ ...(k === undefined ? {} : { '--k': k }), position: 'absolute', left: u(x), top: u(y), width: u(w), height: h === undefined ? undefined : u(h), rotate: r ? `${r}deg` : undefined })
const marks = (s: Pick<Spot, 'loose' | 'end' | 'pair'>) => ({ 'data-loose': s.loose ? '' : undefined, 'data-end': s.end ? '' : undefined, 'data-pair': s.pair })
const SHADOW = '0 2px 4px rgb(20 34 59/.12), 0 6px 16px rgb(20 34 59/.16)'

/** A scene with its own units: `wide` units always fill the width it is given. */
export function Scene({ wide, high, children, className, label, toss }: { toss?: boolean; wide: number; high: number; children: ReactNode; className?: string; label?: string }) {
  return <div className={cx('u', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><div className={cx('relative', toss && 'toss')} style={{ '--u': `calc(100cqw / ${wide})`, height: u(high) } as CSSProperties}>{children}</div></div>
}
export function Pola({ src, cap, ...s }: Spot & { src: string; cap: string }) {
  return <div {...marks(s)} className={s.className} style={{ ...spot(s), background: '#fff', boxShadow: SHADOW, padding: u(s.w * 0.045) }}><img draggable={false} src={`/art/${src}.svg`} alt="" className="block w-full object-cover" style={{ height: `calc(100% - ${u(s.w * 0.12)})` }} /><span className="block text-center" style={{ font: `400 ${u(s.w * 0.095)}/1.2 cl-reenie, cursive`, color: '#1D3557', whiteSpace: 'nowrap', marginTop: u(s.w * 0.008) }}>{cap}</span></div>
}
export function Pic({ src, flat, round, edge, ...s }: Spot & { src: string; flat?: boolean; round?: boolean | number; edge?: number }) {
  return <img {...marks(s)} draggable={false} src={`/art/${src}.svg`} alt="" className={cx('object-cover', s.className)} style={{ ...spot(s), boxShadow: flat ? undefined : SHADOW, borderRadius: round === true ? '50%' : round ? u(round) : undefined, border: edge ? `${u(edge)} solid #fff` : undefined }} />
}
export function Note({ bold, text, bg, size = 20, ...s }: Spot & { bold: string; text: string; bg: string; size?: number }) {
  return <div {...marks(s)} className={s.className} style={{ ...spot(s), background: bg, boxShadow: SHADOW, color: '#142238', padding: u(s.w * 0.09), font: `400 ${u(size)}/1.3 cl-worksans, sans-serif` }}><b className="font-semibold">{bold}</b><br />{text}</div>
}
export function Say({ children, font, size, color, lh = 1, ...s }: Omit<Spot, 'w'> & { children: ReactNode; font: string; size: number; color: string; lh?: number; ls?: number }) {
  return <div className={s.className} style={{ position: 'absolute', left: u(s.x), top: u(s.y), font: `${font.replace('$', `${u(size)}/${lh}`)}`, letterSpacing: s.ls ? `${s.ls}em` : undefined, color, whiteSpace: 'nowrap' }}>{children}</div>
}
/** The same nine pieces, twice. */
export const Before = () => (
  <Scene wide={630} high={480} label="Nine photos and notes in a loose pile">
    <Pola pair="sea" k={0} src="sea" cap="Two weeks by the sea, June" x={20} y={60} w={250} h={240} r={-11} /><Pic pair="track" k={2} src="track" x={190} y={30} w={250} h={186} r={9} /><Pic pair="cabin" k={1} src="cabin" x={70} y={250} w={240} h={180} r={7} />
    <Note pair="save" k={5} bold="Save 6,000" text="for the trip" bg="#FBE08A" x={330} y={150} w={150} h={130} r={-12} size={18} /><Pic pair="chair" k={3} src="chair" x={400} y={220} w={150} h={192} r={-6} /><Note pair="run" k={6} bold="Run a 10K" text="by September" bg="#BFE0E6" x={250} y={330} w={150} h={130} r={13} size={18} />
    <Pic pair="books" k={4} src="books" flat round x={470} y={60} w={130} h={130} r={15} /><Pic pair="lemons" k={7} src="lemons" x={480} y={360} w={140} h={110} r={-9} />
  </Scene>
)
export const After = () => (
  <Scene wide={695} high={450} label="The same photos and notes, arranged into a board that says 2027">
    <Say className="written" font="600 $ cl-fraunces, serif" size={118} color="#1D3557" lh={0.9} ls={-0.04} x={0} y={0}>2027</Say>
    <Pola pair="sea" k={0} src="sea" cap="Two weeks by the sea, June" x={300} y={8} w={240} h={228} r={2} /><Pic pair="cabin" k={1} src="cabin" flat x={4} y={128} w={270} h={192} /><Pic pair="track" k={2} src="track" flat x={300} y={262} w={240} h={180} /><Pic pair="chair" k={3} src="chair" flat x={564} y={8} w={128} h={170} />
    <Pic pair="books" k={4} src="books" flat round x={564} y={200} w={128} h={128} /><Note pair="save" k={5} bold="Save 6,000" text="for the trip" bg="#FBE08A" x={10} y={340} w={130} h={106} r={-2} size={17} /><Note pair="run" k={6} bold="Run a 10K" text="by September" bg="#BFE0E6" x={156} y={340} w={130} h={106} r={2} size={17} /><Pic pair="lemons" k={7} src="lemons" flat x={564} y={350} w={128} h={92} />
  </Scene>
)
export function Poster({ src, w, h, name, size, className, ...s }: { src: string; x: number; y: number; w: number; h: number; name: string; size: string; className?: string }) {
  return <div style={{ position: 'absolute', left: u(s.x), top: u(s.y) }}><img src={`/previews/${src}.webp`} alt="" className={className} style={{ width: u(w + 18), height: u(h + 18), border: `${u(9)} solid #14223B`, boxShadow: '0 12px 22px rgb(90 55 0/.32)' }} /><p className="mt-2.5 text-[14px] leading-snug lg:text-[15px]"><b className="block font-semibold">{name}</b>{size}</p></div>
}
