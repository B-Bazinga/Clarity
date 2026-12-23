import type { FontId, ImageFrame, StyleId, Weight } from './types'

export type BoardStyle = {
  id: StyleId
  name: string
  bg: string
  heading: { font: FontId; weight: Weight; italic?: boolean; color: string; size: number; lh: number; ls: number }
  body: { font: FontId; color: string }
  frame: ImageFrame
  tape: boolean
  shadow: boolean
  grey: boolean
  note: string
  accent: string
}

const ink = '#14223B'

export const STYLES: Record<StyleId, BoardStyle> = {
  editorial: { id: 'editorial', name: 'Editorial', bg: '#FFFFFF', heading: { font: 'playfair', weight: 600, color: ink, size: 120, lh: 0.96, ls: -0.03 }, body: { font: 'worksans', color: ink }, frame: 'none', tape: false, shadow: false, grey: false, note: '#EFE4CF', accent: '#E2604A' },
  minimalist: { id: 'minimalist', name: 'Minimalist', bg: '#F4F4F2', heading: { font: 'hanken', weight: 600, color: ink, size: 84, lh: 1.06, ls: -0.03 }, body: { font: 'hanken', color: ink }, frame: 'none', tape: false, shadow: false, grey: false, note: '#FFFFFF', accent: ink },
  scrapbook: { id: 'scrapbook', name: 'Scrapbook', bg: '#CBE6EE', heading: { font: 'reenie', weight: 400, color: '#1D3557', size: 132, lh: 0.8, ls: 0 }, body: { font: 'worksans', color: ink }, frame: 'polaroid', tape: true, shadow: true, grey: false, note: '#FBE08A', accent: '#E2604A' },
  colourful: { id: 'colourful', name: 'Colourful', bg: '#F1B5AB', heading: { font: 'anton', weight: 400, color: '#57334C', size: 140, lh: 1, ls: 0 }, body: { font: 'worksans', color: ink }, frame: 'border', tape: false, shadow: false, grey: false, note: '#F0B429', accent: '#33614A' },
  monochrome: { id: 'monochrome', name: 'Monochrome', bg: '#FCFBF7', heading: { font: 'fraunces', weight: 400, italic: true, color: '#1B1B1B', size: 116, lh: 1, ls: -0.03 }, body: { font: 'worksans', color: '#1B1B1B' }, frame: 'none', tape: false, shadow: false, grey: true, note: '#E9E8E3', accent: '#1B1B1B' },
  own: { id: 'own', name: 'Your own', bg: '#EDF2F4', heading: { font: 'fraunces', weight: 600, color: '#1D3557', size: 130, lh: 0.94, ls: -0.04 }, body: { font: 'worksans', color: ink }, frame: 'none', tape: false, shadow: false, grey: false, note: '#FBE08A', accent: '#E2604A' },
}
export const STYLE_ORDER: StyleId[] = ['editorial', 'minimalist', 'scrapbook', 'colourful', 'monochrome', 'own']

export const NOTE_COLORS = ['#FBE08A', '#BFE0E6', '#F1B5AB', '#CFDDB9', '#EFE4CF', '#FFFFFF', '#1D3557']
export const BOARD_COLORS = ['#EDF2F4', '#FFFFFF', '#EFE4CF', '#CBE6EE', '#F1B5AB', '#CFDDB9', '#1D3557']
export const PAGE_COLORS = ['#FCFBF7', '#FFFFFF', '#EFE4CF', '#CBE6EE', '#F1B5AB', '#1D3557']
export const INK_COLORS = ['#14223B', '#1D3557', '#2E7D8C', '#33614A', '#E2604A', '#57334C', '#F0B429', '#FFFFFF']
export const FILL_COLORS = ['#E2604A', '#F0B429', '#33614A', '#8CA56B', '#2E7D8C', '#BCDDE3', '#F1B5AB', '#57334C', '#14223B', '#FFFFFF']

/** Black or white, whichever can be read on the colour. */
export function readable(hex: string): string {
  const n = parseInt(hex.slice(1, 7), 16)
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return l > 0.24 ? '#14223B' : '#FFFFFF'
}
