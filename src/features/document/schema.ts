// Checks every project that comes from outside: a file, or an older version.
import { z } from 'zod'
import type { Project } from './types'
import { SCHEMA_VERSION } from './types'

const id = z.string().min(1).max(120)
const num = z.number().finite().min(-1e7).max(1e7)
const size = z.number().finite().min(0).max(1e6)
const color = z.string().max(40).regex(/^(#[0-9a-fA-F]{3,8}|transparent)$/)
const font = z.enum(['fraunces', 'playfair', 'garamond', 'lora', 'worksans', 'hanken', 'familjen', 'reenie', 'caveat', 'anton'])
const flag = z.boolean().optional()
const base = { id, opacity: z.number().min(0).max(1).optional() }

const text = {
  runs: z.array(z.object({ t: z.string().max(20000), b: flag, i: flag, u: flag })).max(2000),
  font, size: z.number().min(1).max(4000), weight: z.union([z.literal(400), z.literal(600), z.literal(700)]), color,
  align: z.enum(['left', 'center', 'right']), valign: z.enum(['top', 'middle', 'bottom']).optional(),
  ls: z.number().min(-1).max(4), lh: z.number().min(0.3).max(6), italic: flag, underline: flag,
}

const element = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('image'), asset: id, zoom: z.number().min(1).max(40), fx: z.number().min(0).max(1), fy: z.number().min(0).max(1), flipX: flag, flipY: flag, frame: z.enum(['none', 'polaroid', 'circle', 'arch', 'border']), caption: z.string().max(500).optional(), radius: size.optional(), shadow: flag, tape: flag, grey: flag, borderW: size.optional(), borderColor: color.optional(), alt: z.string().max(1000).optional() }),
  z.object({ ...base, ...text, type: z.literal('text'), role: z.enum(['heading', 'subheading', 'paragraph', 'quote', 'affirmation', 'label', 'date', 'milestone']), bg: color.optional() }),
  z.object({ ...base, ...text, type: z.literal('note'), paper: color, shadow: flag, curl: flag, lined: flag }),
  z.object({ ...base, type: z.literal('shape'), shape: z.enum(['rect', 'ellipse', 'triangle', 'star', 'heart', 'hexagon', 'cloud', 'bubble']), fill: color.optional(), stroke: color.optional(), strokeW: size, dash: flag, radius: size.optional() }),
  z.object({ ...base, type: z.literal('line'), style: z.enum(['solid', 'dashed', 'dots', 'wavy', 'double']), stroke: color, strokeW: size, start: flag, end: flag }),
  z.object({ ...base, type: z.literal('sticker'), ref: z.string().max(60), color: color.optional() }),
  z.object({ ...base, type: z.literal('tape'), pattern: z.enum(['plain', 'stripes', 'diagonal', 'dots']), color }),
  z.object({ ...base, type: z.literal('paper'), paper: z.enum(['torn', 'lined', 'grid', 'ticket']), color, shadow: flag }),
  z.object({ ...base, type: z.literal('palette'), colors: z.array(color).min(1).max(12) }),
  z.object({ ...base, type: z.literal('link'), url: z.string().max(4000), title: z.string().max(500) }),
  z.object({ ...base, type: z.literal('connector'), from: id, to: id, stroke: color, strokeW: size, dash: flag, end: flag, start: flag, straight: flag }),
  z.object({ ...base, type: z.literal('page'), frame: id }),
])

const placement = z.object({ id, el: id, x: num, y: num, w: size, h: size, r: num, s: z.number().min(0.0001).max(1000), locked: flag, group: id.optional() })
const bg = z.object({ color, color2: color.optional(), pattern: z.enum(['plain', 'dots', 'grid', 'grain']) })
const surface = { id, bg, items: z.array(placement).max(5000) }

const project = z.object({
  v: z.literal(SCHEMA_VERSION), id, name: z.string().max(300), created: z.number(), updated: z.number(),
  style: z.enum(['editorial', 'minimalist', 'scrapbook', 'colourful', 'monochrome', 'own']), note: color, snap: z.boolean(), guides: z.boolean(),
  elements: z.record(id, element), board: z.object(surface),
  frames: z.array(z.object({ ...surface, name: z.string().max(200), preset: z.enum(['A4', 'A3', 'square', 'custom']), width: z.number().min(10).max(2000), height: z.number().min(10).max(2000), margin: z.number().min(0).max(500), bleed: z.number().min(0).max(50), showSafe: z.boolean() })).max(200),
})

export class NewerVersion extends Error {}

/** Steps from an older version to the next one. None are needed yet. */
const steps: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {}

export function readProject(data: unknown): Project {
  if (!data || typeof data !== 'object') throw new Error('This is not a Clarity board.')
  let d = data as Record<string, unknown>
  const v = Number(d.v)
  if (!Number.isInteger(v) || v < 1) throw new Error('This is not a Clarity board.')
  if (v > SCHEMA_VERSION) throw new NewerVersion('Made with a newer Clarity. Update to open it.')
  for (let n = v; n < SCHEMA_VERSION; n++) d = steps[n](d)
  const p = project.parse(d) as Project
  // Drop anything that points nowhere, so a damaged file still opens.
  for (const [key, e] of Object.entries(p.elements)) if (e.id !== key) delete p.elements[key]
  for (const s of [p.board, ...p.frames]) s.items = s.items.filter((i) => p.elements[i.el])
  return p
}
