// The story the demo on the front page tells, as plain data.
// Places are in units of the stage: 1440 × 900 for a computer, 390 × 640 for a phone.

export type Pose = { cx: number; cy: number; w: number; h: number; r: number; s: number }
export type Kind = 'photo' | 'pola' | 'note' | 'text' | 'tape' | 'arrow' | 'palette' | 'link'
export type Piece = {
  id: string; kind: Kind
  /** When it shows up: 0 with the photos, then headline, handwriting, first note, other words, extras. */
  from: number
  board: Pose; mess?: Pose; page?: Pose
  src?: string; cap?: string; circle?: boolean; bold?: string; text?: string; bg?: string; font?: string; size?: number; color?: string; lh?: number; ls?: number
}
export type Spot = 'away' | 'middle' | 'text' | 'headline' | 'notes' | 'note' | 'sea' | 'seaHome' | 'rest' | 'page' | 'export' | 'board'
export type Layout = { wide: number; high: number; pieces: Piece[]; stack: { x: number; y: number }; spots: Record<Spot, [number, number]>; sheet: [number, number, number, number] }

export type Look = 'board' | 'out' | 'stack' | 'mess' | 'page'
export type State = { look: Look; show: number; cursor: Spot; tool: 'Move' | 'Text' | 'Notes'; press: boolean; pick: string | null; home: string | null; guide: boolean; together: boolean; saved: boolean }
export const REST: State = { look: 'board', show: 5, cursor: 'away', tool: 'Move', press: false, pick: null, home: null, guide: false, together: false, saved: false }
export const STEPS = ['Drop things in', 'Write it down', 'Find the order', 'Print it']

/** What changes, and when, in milliseconds. */
export const SCRIPT: { at: number; step?: number; set: Partial<State> }[] = [
  { at: 0, step: 0, set: { look: 'out', show: 0, cursor: 'away' } },
  { at: 900, set: { look: 'stack', cursor: 'middle', together: true, press: true } },
  { at: 2000, set: { look: 'mess', together: false, press: false } },
  { at: 3300, step: 1, set: { cursor: 'text' } },
  { at: 4000, set: { tool: 'Text', press: true } },
  { at: 4200, set: { cursor: 'headline', press: false } },
  { at: 4900, set: { show: 1 } },
  { at: 5600, set: { show: 2 } },
  { at: 5900, set: { cursor: 'notes', tool: 'Move' } },
  { at: 6600, set: { tool: 'Notes', press: true } },
  { at: 6800, set: { cursor: 'note', press: false } },
  { at: 7450, set: { show: 3 } },
  { at: 9300, step: 2, set: { cursor: 'sea', tool: 'Move' } },
  { at: 10000, set: { pick: 'sea', press: true } },
  { at: 10200, set: { home: 'sea', cursor: 'seaHome', together: true } },
  { at: 11000, set: { guide: true } },
  { at: 11600, set: { guide: false, press: false, pick: null, together: false } },
  { at: 11750, set: { look: 'board', home: null, cursor: 'rest' } },
  { at: 12700, set: { show: 4 } },
  { at: 13300, set: { show: 5 } },
  { at: 15000, step: 3, set: { cursor: 'page' } },
  { at: 15700, set: { press: true } },
  { at: 15850, set: { look: 'page', press: false } },
  { at: 17400, set: { cursor: 'export' } },
  { at: 18100, set: { press: true } },
  { at: 18300, set: { press: false, saved: true } },
  { at: 21000, set: { saved: false, cursor: 'board' } },
  { at: 21700, set: { look: 'board' } },
  { at: 22400, set: { cursor: 'away' } },
  { at: 23200, set: REST },
]
export const stateAt = (i: number): State => (i < 0 ? REST : SCRIPT.slice(0, i + 1).reduce<State>((s, x) => ({ ...s, ...x.set }), REST))
export const stepAt = (i: number) => (i < 0 ? -1 : SCRIPT.slice(0, i + 1).reduce((n, x) => x.step ?? n, 0))
export const startOf = (step: number) => SCRIPT.findIndex((x) => x.step === step)
export const lengthOf = (step: number) => (SCRIPT[startOf(step + 1)]?.at ?? SCRIPT[SCRIPT.length - 1].at) - SCRIPT[startOf(step)].at

const words = 'cl-worksans, sans-serif'
type Box = [x: number, y: number, w: number, h: number, r?: number, s?: number]

/** From the example board's own numbers to the stage, just as the app shows it. */
function layout(o: { k: number; x: number; y: number; pk: number; px: number; py: number }) {
  const make = (id: string, kind: Kind, from: number, b: Box, p: Box | null, mess: [number, number, number] | null, look: Partial<Piece>): Piece => {
    const scaled = ['note', 'text'].includes(kind), [x, y, w, h, r = 0] = b, W = w * o.k, H = h * o.k
    const board = { cx: o.x + (x + w / 2) * o.k, cy: o.y + (y + h / 2) * o.k, w: W, h: H, r, s: 1 }
    let page: Pose | undefined
    if (p) {
      const [px, py, pw, ph, pr = 0, ps = 1] = p, s = (ps * o.pk) / o.k
      page = scaled ? { cx: o.px + px * o.pk + (W * s) / 2, cy: o.py + py * o.pk + (H * s) / 2, w: W, h: H, r: pr, s } : { cx: o.px + (px + pw / 2) * o.pk, cy: o.py + (py + ph / 2) * o.pk, w: pw * o.pk, h: ph * o.pk, r: pr, s: 1 }
    }
    return { id, kind, from, board, page, mess: mess ? { ...board, cx: mess[0], cy: mess[1], r: mess[2] } : undefined, ...look }
  }
  return make
}
const LOOKS = {
  head: { text: '2027', font: '600 $ cl-fraunces, serif', color: '#1D3557', lh: 0.9, ls: -0.04 },
  hand: { text: 'the year I stop rushing', font: '400 $ cl-reenie, cursive', color: '#E2604A', lh: 0.9 },
  quote: { text: 'Small steps,\ntaken often.', font: 'italic 400 $ cl-garamond, serif', color: '#142238', lh: 1 },
  dates: { text: 'Mar\tfirst 5K\nJun\tthe sea\nSep\t10K, slowly\nNov\tdesk by the window', font: `400 $ ${words}`, color: '#142238', lh: 1.75 },
  save: { bold: 'Save 6,000', text: 'for the trip. 500 a month from January.', bg: '#FBE08A' },
  run: { bold: 'Run a 10K', text: 'by September. Three easy runs a week.', bg: '#BFE0E6' },
}
const cap = 'Two weeks by the sea, June'

const K = 0.727, d = layout({ k: K, x: 218.4, y: 77.5, pk: 0.415, px: 473.5, py: 96 })
export const DESK: Layout = {
  wide: 1440, high: 900, stack: { x: 720, y: 460 }, sheet: [473.5, 96, 1188 * 0.415, 1680 * 0.415],
  spots: { away: [-70, 640], middle: [720, 460], text: [58, 398], headline: [248, 122], notes: [58, 456], note: [600, 660], sea: [610, 520], seaHome: [866, 290], rest: [1010, 500], page: [530, 862], export: [1366, 48], board: [410, 862] },
  pieces: [
    d('cabin', 'photo', 0, [50, 640, 440, 330], null, [360, 600, 9], { src: 'cabin' }),
    d('chair', 'photo', 0, [1096, 40, 290, 368], [800, 1040, 312, 400], [1190, 280, -9], { src: 'chair' }),
    d('track', 'photo', 0, [800, 488, 400, 300], [76, 960, 600, 450], [950, 620, 11], { src: 'track' }),
    d('books', 'photo', 0, [1176, 452, 270, 270], null, [900, 350, 14], { src: 'books', circle: true }),
    d('lemons', 'photo', 0, [836, 820, 200, 170], null, [1200, 610, -13], { src: 'lemons' }),
    d('sea', 'pola', 0, [640, 50, 410, 390, 2], [520, 440, 590, 540, 2], [610, 480, -9], { src: 'sea', cap }),
    d('tape', 'tape', 5, [770, 34, 130, 36, -4], [730, 418, 170, 46, -4], null, {}),
    d('head', 'text', 1, [50, 20, 560, 207], [76, 60, 1050, 388, 0, 1.875], null, { ...LOOKS.head, size: 230 * K }),
    d('hand', 'text', 2, [64, 236, 520, 54, -2], [90, 478, 400, 41.5, -3, 0.769], null, { ...LOOKS.hand, size: 60 * K }),
    d('palette', 'palette', 5, [1404, 40, 44, 368], null, null, {}),
    d('save', 'note', 3, [150, 350, 230, 190, -3], [110, 600, 330, 270, -3, 1.435], [640, 690, 5], { ...LOOKS.save, size: 21 * K }),
    d('arrow', 'arrow', 5, [400, 352, 200, 90], null, null, {}),
    d('quote', 'text', 4, [440, 474, 340, 124], [800, 1480, 320, 116.7, 0, 0.941], null, { ...LOOKS.quote, size: 62 * K }),
    d('run', 'note', 4, [1060, 690, 230, 190, 3], [540, 1200, 290, 240, 3, 1.261], null, { ...LOOKS.run, size: 21 * K }),
    d('dates', 'text', 4, [530, 700, 290, 144], [84, 1450, 359, 178, 0, 1.238], null, { ...LOOKS.dates, size: 20.6 * K }),
    d('link', 'link', 5, [1064, 926, 320, 76], null, null, {}),
  ],
}

const PK = 0.284, PX = 26, PY = 80, p = layout({ k: 1, x: 0, y: 0, pk: PK, px: PX, py: PY })
export const PHONE: Layout = {
  wide: 390, high: 640, stack: { x: 195, y: 330 }, sheet: [PX, PY, 1188 * PK, 1680 * PK],
  spots: { away: [195, 700], middle: [195, 330], text: [122, 604], headline: [60, 130], notes: [195, 604], note: [250, 470], sea: [140, 330], seaHome: [272, 290], rest: [200, 420], page: [84, 38], export: [348, 38], board: [84, 38] },
  pieces: [
    p('cabin', 'photo', 0, [16, 392, 172, 130], null, [110, 430, 9], { src: 'cabin' }),
    p('track', 'photo', 0, [204, 404, 170, 118], [76, 960, 600, 450], [270, 380, -10], { src: 'track' }),
    p('sea', 'pola', 0, [178, 196, 194, 184, 3], [520, 440, 590, 540, 2], [140, 300, -8], { src: 'sea', cap }),
    p('tape', 'tape', 5, [240, 186, 64, 17, -4], [730, 418, 170, 46, -4], null, {}),
    p('head', 'text', 1, [18, 80, 282, 104], [76, 60, 1050, 388, 0, 3.6], null, { ...LOOKS.head, size: 115 }),
    p('hand', 'text', 2, [24, 180, 244, 27, -3], [90, 470, 400, 41.5, -3, 1.86], null, { ...LOOKS.hand, size: 30 }),
    p('save', 'note', 3, [22, 240, 134, 120, -4], [110, 600, 330, 270, -3, 2.42], [250, 480, 6], { ...LOOKS.save, size: 13.5 }),
    p('quote', 'text', 4, [90, 530, 220, 28], [740, 1500, 400, 60, 0, 1.75], null, { ...LOOKS.quote, text: 'Small steps, taken often.', size: 26 }),
  ],
}
