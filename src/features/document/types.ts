// The document. Plain data: no React, no canvas library, no database.
//
// An element is what something is. A placement is where it is. The board and
// each print frame are surfaces, and each surface keeps its own placements.

export type Id = string

export type FontId =
  | 'fraunces' | 'playfair' | 'garamond' | 'lora'
  | 'worksans' | 'hanken' | 'familjen'
  | 'reenie' | 'caveat'
  | 'anton'

/** A stretch of text with one look. New lines are "\n". */
export type Run = { t: string; b?: boolean; i?: boolean; u?: boolean }

export type Align = 'left' | 'center' | 'right'
export type VAlign = 'top' | 'middle' | 'bottom'
export type Weight = 400 | 600 | 700

export type TextLook = {
  runs: Run[]
  font: FontId
  /** Units at scale 1. Each placement has its own scale. */
  size: number
  weight: Weight
  color: string
  align: Align
  valign?: VAlign
  /** Letter spacing in em. */
  ls: number
  /** Line height as a multiple of the size. */
  lh: number
  italic?: boolean
  underline?: boolean
}

type Base = { id: Id; opacity?: number }

export type ImageFrame = 'none' | 'polaroid' | 'circle' | 'arch' | 'border'

export type ImageElement = Base & {
  type: 'image'
  asset: Id
  /** The part shown: how far zoomed in, and which point is kept in the middle. */
  zoom: number
  fx: number
  fy: number
  flipX?: boolean
  flipY?: boolean
  frame: ImageFrame
  caption?: string
  radius?: number
  shadow?: boolean
  tape?: boolean
  grey?: boolean
  borderW?: number
  borderColor?: string
  alt?: string
}

export type TextRole = 'heading' | 'subheading' | 'paragraph' | 'quote' | 'affirmation' | 'label' | 'date' | 'milestone'
export type TextElement = Base & TextLook & { type: 'text'; role: TextRole; bg?: string }

export type NoteElement = Base & TextLook & { type: 'note'; paper: string; shadow?: boolean; curl?: boolean; lined?: boolean }

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'star' | 'heart' | 'hexagon' | 'cloud' | 'bubble'
export type ShapeElement = Base & {
  type: 'shape'
  shape: ShapeKind
  fill?: string
  stroke?: string
  strokeW: number
  dash?: boolean
  radius?: number
}

export type LineStyle = 'solid' | 'dashed' | 'dots' | 'wavy' | 'double'
export type LineElement = Base & {
  type: 'line'
  style: LineStyle
  stroke: string
  strokeW: number
  start?: boolean
  end?: boolean
}

export type StickerElement = Base & { type: 'sticker'; ref: string; color?: string }

export type TapePattern = 'plain' | 'stripes' | 'diagonal' | 'dots'
export type TapeElement = Base & { type: 'tape'; pattern: TapePattern; color: string }

export type PaperKind = 'torn' | 'lined' | 'grid' | 'ticket'
export type PaperElement = Base & { type: 'paper'; paper: PaperKind; color: string; shadow?: boolean }

export type PaletteElement = Base & { type: 'palette'; colors: string[] }
export type LinkElement = Base & { type: 'link'; url: string; title: string }

/** Joins two elements and follows them. Drawn wherever both are present. */
export type ConnectorElement = Base & {
  type: 'connector'
  from: Id
  to: Id
  stroke: string
  strokeW: number
  dash?: boolean
  end?: boolean
  start?: boolean
  straight?: boolean
}

/** A live picture of a print frame, on the board. */
export type PageCardElement = Base & { type: 'page'; frame: Id }

export type Element =
  | ImageElement | TextElement | NoteElement | ShapeElement | LineElement | StickerElement
  | TapeElement | PaperElement | PaletteElement | LinkElement | ConnectorElement | PageCardElement

export type ElementType = Element['type']

export type Placement = {
  id: Id
  el: Id
  /** Top left corner before turning. Turning is around the middle. */
  x: number
  y: number
  w: number
  h: number
  /** Degrees, clockwise. */
  r: number
  /** Scale of text inside, so sizes on each surface stay separate. */
  s: number
  locked?: boolean
  group?: Id
}

export type Pattern = 'plain' | 'dots' | 'grid' | 'grain'
export type Background = { color: string; color2?: string; pattern: Pattern }

export type Surface = { id: Id; bg: Background; items: Placement[] }

export type PaperPreset = 'A4' | 'A3' | 'square' | 'custom'

export type PrintFrame = Surface & {
  name: string
  preset: PaperPreset
  /** Millimetres. */
  width: number
  height: number
  margin: number
  bleed: number
  showSafe: boolean
}

export type StyleId = 'editorial' | 'minimalist' | 'scrapbook' | 'colourful' | 'monochrome' | 'own'

export const SCHEMA_VERSION = 1

export type Project = {
  v: typeof SCHEMA_VERSION
  id: Id
  name: string
  created: number
  updated: number
  style: StyleId
  /** Paper colour of the next note. */
  note: string
  snap: boolean
  guides: boolean
  elements: Record<Id, Element>
  board: Surface
  frames: PrintFrame[]
}

/** On paper, one unit is a quarter of a millimetre. A3 is 1188 × 1680 units. */
export const UNITS_PER_MM = 4
export const BOARD = 'board'

export type Box = { x: number; y: number; w: number; h: number }

export const hasText = (e: Element | undefined): e is TextElement | NoteElement => e?.type === 'text' || e?.type === 'note'
