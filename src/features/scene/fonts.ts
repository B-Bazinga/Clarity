import type { FontId, Run, TextLook, Weight } from '@/features/document/types'

export type FontInfo = { id: FontId; name: string; group: 'Serif' | 'Sans' | 'Handwritten' | 'Display'; weights: Weight[]; italic: boolean; fallback: string }

export const FONTS: Record<FontId, FontInfo> = {
  fraunces: { id: 'fraunces', name: 'Fraunces', group: 'Display', weights: [400, 600, 700], italic: true, fallback: 'serif' },
  anton: { id: 'anton', name: 'Anton', group: 'Display', weights: [400], italic: false, fallback: 'sans-serif' },
  familjen: { id: 'familjen', name: 'Familjen Grotesk', group: 'Display', weights: [400, 600, 700], italic: true, fallback: 'sans-serif' },
  playfair: { id: 'playfair', name: 'Playfair Display', group: 'Serif', weights: [400, 600, 700], italic: true, fallback: 'serif' },
  garamond: { id: 'garamond', name: 'EB Garamond', group: 'Serif', weights: [400, 600, 700], italic: true, fallback: 'serif' },
  lora: { id: 'lora', name: 'Lora', group: 'Serif', weights: [400, 600, 700], italic: true, fallback: 'serif' },
  worksans: { id: 'worksans', name: 'Work Sans', group: 'Sans', weights: [400, 600, 700], italic: true, fallback: 'sans-serif' },
  hanken: { id: 'hanken', name: 'Hanken Grotesk', group: 'Sans', weights: [400, 600, 700], italic: true, fallback: 'sans-serif' },
  reenie: { id: 'reenie', name: 'Reenie Beanie', group: 'Handwritten', weights: [400], italic: false, fallback: 'cursive' },
  caveat: { id: 'caveat', name: 'Caveat', group: 'Handwritten', weights: [400, 600, 700], italic: false, fallback: 'cursive' },
}
export const FONT_GROUPS = ['Serif', 'Sans', 'Handwritten', 'Display'] as const

/** One font file: family, weight and slant. Also the file's name in public/fonts. */
export type Face = { font: FontId; weight: Weight; italic: boolean }
export const faceFile = (f: Face) => `${f.font}-${f.weight}${f.italic ? 'i' : ''}`
export const family = (id: FontId) => `cl-${id}`
export const cssFont = (f: Face, size: number) => `${f.italic ? 'italic ' : ''}${f.weight} ${size}px ${family(f.font)}, ${FONTS[f.font].fallback}`

/** The file that will really be used, since not every font has every style. */
export function face(look: Pick<TextLook, 'font' | 'weight' | 'italic'>, run?: Run): Face {
  const info = FONTS[look.font]
  let weight: Weight = run?.b ? (look.weight >= 600 ? 700 : 600) : look.weight
  const italic = info.italic && (!!look.italic !== !!run?.i)
  if (!info.weights.includes(weight)) weight = 400
  if (italic && weight === 700) weight = 600
  return { font: look.font, weight, italic }
}

export function facesOf(look: TextLook): Face[] {
  return look.runs.map((r) => face(look, r))
}

const loaded = new Set<string>()
/** Loads font files so that measuring and drawing use the right letters. */
export async function loadFaces(faces: Face[]): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return false
  const need = [...new Map(faces.map((f) => [faceFile(f), f])).values()].filter((f) => !loaded.has(faceFile(f)))
  if (!need.length) return false
  await Promise.all(need.map(async (f) => {
    try { await document.fonts.load(cssFont(f, 20), 'Ağ1'); loaded.add(faceFile(f)) } catch { /* the fallback font is drawn */ }
  }))
  return true
}
export const allFaces = (): Face[] => Object.values(FONTS).flatMap((f) => [{ font: f.id, weight: f.weights[0], italic: false }])
