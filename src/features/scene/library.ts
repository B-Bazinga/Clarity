// Shapes, doodles and paper stickers. All drawn for Clarity.
import type { ShapeKind } from '@/features/document/types'
import { ellipse, parse, polygon, rect, transform, type Path } from './path'

const unit = (d: string): Path => transform(parse(d), 1 / 100, 1 / 100)

const UNIT_SHAPES: Partial<Record<ShapeKind, Path>> = {
  triangle: unit('M50 0L100 100H0Z'),
  star: polygon(Array.from({ length: 10 }, (_, i): [number, number] => {
    const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.215 : 0.5
    return [0.5 + (Math.cos(a) * r) / 0.951, 0.5525 + (Math.sin(a) * r) / 0.905]
  })),
  heart: unit('M50 100C18 74 0 54 0 30C0 12 13 0 28 0C38 0 46 6 50 15C54 6 62 0 72 0C87 0 100 12 100 30C100 54 82 74 50 100Z'),
  hexagon: unit('M50 0L100 25V75L50 100L0 75V25Z'),
  cloud: unit('M26 100C10 100 0 88 0 74C0 60 9 50 21 48C22 20 38 0 57 0C73 0 85 13 88 32C96 37 100 48 100 62C100 84 90 100 76 100Z'),
  bubble: unit('M10 0H90C96 0 100 5 100 12V66C100 73 96 78 90 78H34L12 100V78H10C4 78 0 73 0 66V12C0 5 4 0 10 0Z'),
}

export function shapePath(kind: ShapeKind, w: number, h: number, radius = 0): Path {
  if (kind === 'rect') return rect(0, 0, w, h, radius)
  if (kind === 'ellipse') return ellipse(0, 0, w, h)
  return transform(UNIT_SHAPES[kind]!, w, h)
}

/** One piece of a sticker, in a 100 × 100 box. `ink` pieces take the colour the person picks. */
type Piece = { d: string; fill?: string; stroke?: string; sw?: number }
export type Sticker = { name: string; kind: 'doodle' | 'sticker'; color?: string; pieces: Piece[] }
const INK = 'ink'
const doodle = (name: string, color: string, ...ds: string[]): Sticker => ({ name, kind: 'doodle', color, pieces: ds.map((d) => ({ d, stroke: INK, sw: 5.5 })) })
const cut = (name: string, ...pieces: [string, string][]): Sticker => ({ name, kind: 'sticker', pieces: pieces.map(([d, fill]) => ({ d, fill })) })

export const STICKERS: Record<string, Sticker> = {
  sun: doodle('Sun', '#D99A12', 'M50 33A17 17 0 1 0 50 67A17 17 0 1 0 50 33', 'M50 8V18M50 82V92M8 50H18M82 50H92M20 20L27 27M73 73L80 80M80 20L73 27M27 73L20 80'),
  wave: doodle('Wave', '#2E7D8C', 'M6 56Q20 32 34 56T62 56T94 50'),
  heart: doodle('Heart', '#E2604A', 'M50 86C10 58 14 18 40 20Q50 24 50 38Q50 24 60 20C86 18 90 58 50 86'),
  swoosh: doodle('Swoosh arrow', '#14223B', 'M10 80C38 76 70 60 88 22', 'M60 22L88 20L92 46'),
  arrow: doodle('Curved arrow', '#14223B', 'M2 87Q30 9 75 24', 'M64 4L76 24L65 47'),
  tick: doodle('Tick', '#23704D', 'M16 54L38 78L86 22'),
  underline: doodle('Underline', '#E2604A', 'M8 42Q50 34 92 40', 'M12 62Q54 54 86 60'),
  star: doodle('Star', '#D99A12', 'M50 10L61 38L92 40L68 59L76 89L50 72L24 89L32 59L8 40L39 38Z'),
  loop: doodle('Loop', '#57334C', 'M6 64C30 70 58 66 60 42C61 26 42 24 42 42C42 66 74 70 94 48'),
  sparkle: doodle('Sparkle', '#2E7D8C', 'M42 14Q46 44 74 48Q46 52 42 84Q38 52 10 48Q38 44 42 14Z', 'M80 12V30M71 21H89'),
  ring: doodle('Circled', '#E2604A', 'M84 34C70 14 22 14 12 42C4 70 40 86 66 80C94 74 98 40 74 24C66 18 54 16 44 18'),
  spiral: doodle('Spiral', '#33614A', 'M52 50C50 44 42 46 42 54C42 66 60 68 66 54C72 36 52 26 38 32C18 40 18 72 40 80C64 88 90 68 86 42'),
  flower: doodle('Flower', '#E2604A', 'M50 42A8 8 0 1 0 50 58A8 8 0 1 0 50 42', 'M50 42C38 24 44 10 50 10C56 10 62 24 50 42M58 50C76 38 90 44 90 50C90 56 76 62 58 50M50 58C62 76 56 90 50 90C44 90 38 76 50 58M42 50C24 62 10 56 10 50C10 44 24 38 42 50'),
  burst: doodle('Burst', '#D99A12', 'M50 8V28M50 72V92M8 50H28M72 50H92M21 21L35 35M65 65L79 79M79 21L65 35M35 65L21 79'),
  zigzag: doodle('Zigzag', '#57334C', 'M6 62L22 38L38 62L54 38L70 62L94 34'),
  moon: doodle('Moon', '#1D3557', 'M64 12C34 16 20 42 28 64C36 86 64 92 84 74C56 74 42 44 64 12Z'),
  bracket: doodle('Bracket', '#14223B', 'M66 8C48 10 52 34 48 44C46 49 38 50 34 50C38 50 46 51 48 56C52 66 48 90 66 92'),
  drops: doodle('Dots', '#2E7D8C', 'M20 50A4 4 0 1 0 20 50.1M50 46A4 4 0 1 0 50 46.1M80 50A4 4 0 1 0 80 50.1'),
  cross: doodle('Cross', '#B3301D', 'M22 22Q50 48 78 80', 'M80 20Q52 50 20 78'),

  'cut-sun': cut('Paper sun', ['M50 0L59 17L75 7L77 26L95 25L87 42L100 54L84 62L88 80L70 78L64 96L50 84L36 96L30 78L12 80L16 62L0 54L13 42L5 25L23 26L25 7L41 17Z', '#F0B429'], ['M50 26A24 24 0 1 0 50 74A24 24 0 1 0 50 26Z', '#F7CD6B']),
  'cut-leaf': cut('Leaf', ['M12 90C-4 40 30 4 92 6C96 66 62 104 12 90Z', '#33614A'], ['M10 94C28 64 48 44 78 22C54 48 34 68 14 96Z', '#8CA56B']),
  'cut-heart': cut('Paper heart', ['M50 96C14 68 2 50 4 30C6 10 34 2 50 24C66 2 94 10 96 30C98 50 86 68 50 96Z', '#E2604A'], ['M22 38C20 26 28 20 36 22C28 26 26 32 26 40Z', '#F1B5AB']),
  'cut-star': cut('Paper star', ['M50 2L64 34L98 37L72 60L80 95L50 76L20 95L28 60L2 37L36 34Z', '#F0B429']),
  'cut-cloud': cut('Cloud', ['M24 82C8 82 2 72 4 60C6 50 14 46 22 46C22 28 36 16 52 18C64 20 72 28 74 40C88 38 98 48 96 62C94 76 86 82 74 82Z', '#FFFFFF'], ['M24 82C14 82 6 76 4 66C20 74 60 76 96 64C94 76 86 82 74 82Z', '#CBE6EE']),
  'cut-plane': cut('Paper plane', ['M2 50L98 6L72 92L44 64Z', '#FFFFFF'], ['M98 6L44 64L40 92L56 75L72 92Z', '#BCDDE3'], ['M98 6L44 64L40 92Z', '#2E7D8C']),
  'cut-coin': cut('Coin', ['M50 4A46 46 0 1 0 50 96A46 46 0 1 0 50 4Z', '#D99A12'], ['M50 12A38 38 0 1 0 50 88A38 38 0 1 0 50 12Z', '#F0B429'], ['M50 28L56 43L72 44L60 54L64 70L50 61L36 70L40 54L28 44L44 43Z', '#F7CD6B']),
  'cut-house': cut('House', ['M18 44H82V94H18Z', '#EFE4CF'], ['M6 50L50 8L94 50L86 56H14Z', '#E2604A'], ['M42 64H60V94H42Z', '#57334C'], ['M26 58H36V70H26ZM66 58H76V70H66Z', '#F0B429']),
  'cut-mountain': cut('Mountain', ['M2 92L40 16L62 58L72 42L98 92Z', '#2E7D8C'], ['M40 16L54 43L46 40L40 50L32 42L27 42Z', '#FFFFFF'], ['M72 42L98 92H50L62 58Z', '#246877']),
  'cut-cup': cut('Cup', ['M74 40C96 36 98 68 70 68V60C86 60 84 46 74 48Z', '#1D3557'], ['M14 34H76C76 66 72 88 58 88H32C18 88 14 66 14 34Z', '#1D3557'], ['M18 34H72C71 42 19 42 18 34Z', '#B9694A'], ['M34 6C28 14 40 18 34 28H38C44 18 32 14 38 6ZM52 6C46 14 58 18 52 28H56C62 18 50 14 56 6Z', '#BCDDE3']),
  'cut-flower': cut('Daisy', ['M50 4C62 4 64 26 56 38C68 28 88 26 92 38C96 50 76 56 62 54C74 60 88 76 80 86C70 94 58 76 54 64C54 78 48 98 36 94C24 88 32 70 42 60C30 66 8 70 6 56C4 44 26 42 40 48C30 40 20 22 30 14C40 8 48 26 48 38C44 26 40 6 50 4Z', '#F1B5AB'], ['M50 38A12 12 0 1 0 50 62A12 12 0 1 0 50 38Z', '#F0B429']),
  'cut-ribbon': cut('Rosette', ['M32 56L20 98L38 88L50 98L62 88L80 98L68 56Z', '#1D3557'], ['M50 4A30 30 0 1 0 50 64A30 30 0 1 0 50 4Z', '#E2604A'], ['M50 14A20 20 0 1 0 50 54A20 20 0 1 0 50 14Z', '#FCFBF7']),
}
export const DOODLES = Object.keys(STICKERS).filter((k) => STICKERS[k].kind === 'doodle')
export const CUTOUTS = Object.keys(STICKERS).filter((k) => STICKERS[k].kind === 'sticker')

const parsed = new Map<string, Path>()
export function stickerPath(d: string): Path {
  let p = parsed.get(d)
  if (!p) parsed.set(d, (p = parse(d)))
  return p
}

/** A torn edge that is the same every time it is drawn. */
export function tornPath(w: number, h: number, seed: number): Path {
  let s = seed || 1
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const step = 9, pts: [number, number][] = [], amp = Math.min(7, Math.min(w, h) * 0.05)
  const side = (len: number, at: (t: number, off: number) => [number, number]) => {
    const n = Math.max(3, Math.round(len / step))
    let v = rnd()
    for (let i = 0; i < n; i++) { v = v * 0.55 + rnd() * 0.45; pts.push(at(i / n, v * amp)) }
  }
  side(w, (t, o) => [t * w, o]); side(h, (t, o) => [w - o, t * h]); side(w, (t, o) => [w - t * w, h - o]); side(h, (t, o) => [o, h - t * h])
  return polygon(pts)
}

/** A ticket: a rounded card with two half-circle bites. */
export function ticketPath(w: number, h: number): Path {
  const r = Math.min(w, h) * 0.06, b = Math.min(w, h) * 0.09, m = h / 2, k = 0.5522847498
  return [
    ['M', r, 0], ['L', w - r, 0], ['C', w - r / 2, 0, w, r / 2, w, r], ['L', w, m - b],
    ['C', w - b * k, m - b, w - b, m - b * k, w - b, m], ['C', w - b, m + b * k, w - b * k, m + b, w, m + b],
    ['L', w, h - r], ['C', w, h - r / 2, w - r / 2, h, w - r, h], ['L', r, h], ['C', r / 2, h, 0, h - r / 2, 0, h - r], ['L', 0, m + b],
    ['C', b * k, m + b, b, m + b * k, b, m], ['C', b, m - b * k, b * k, m - b, 0, m - b], ['L', 0, r], ['C', 0, r / 2, r / 2, 0, r, 0], ['Z'],
  ]
}
