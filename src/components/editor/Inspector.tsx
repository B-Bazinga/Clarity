'use client'
import { AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ChevronDown, CircleCheck, RectangleHorizontal, RectangleVertical, Ruler, TriangleAlert, X } from 'lucide-react'
import { DropdownMenu as M } from 'radix-ui'
import { useEffect, useState } from 'react'
import { PAPER, paperName } from '@/features/document/create'
import { isFrame } from '@/features/document/geometry'
import { FILL_COLORS, INK_COLORS, NOTE_COLORS, PAGE_COLORS, readable } from '@/features/document/styles'
import type { Element, FontId, ImageElement, NoteElement, PaperPreset, Placement, PrintFrame, TextElement } from '@/features/document/types'
import { BOARD, UNITS_PER_MM, hasText } from '@/features/document/types'
import { dpiOf, sharpWidth, SHARP, softPhotos, type SoftPhoto } from '@/features/export/quality'
import { FONTS, FONT_GROUPS, allFaces, family, loadFaces } from '@/features/scene/fonts'
import { assetInfo, isArt, type AssetInfo } from '@/features/storage/assets'
import { align, distribute, type AlignTo } from '@/features/editor/actions'
import { currentSurface, ed, heightsFor, restyleElements, useEditor } from '@/features/editor/store'
import { bytes } from '@/lib/format'
import { IconButton, NumberField, Segments, Slide, Swatches, Toggle } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { SurfacePicture } from './Drawing'
import { Thumb } from './Photos'

const Sec = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="sec"><h3 className="lab">{title}</h3>{children}</section>

const FRAMES: { id: ImageElement['frame']; name: string; style: React.CSSProperties; box: React.CSSProperties }[] = [
  { id: 'none', name: 'None', style: { borderRadius: 4 }, box: {} },
  { id: 'polaroid', name: 'Polaroid', style: {}, box: { background: '#fff', padding: '3px 3px 8px', boxShadow: '0 1px 3px rgb(0 0 0/.25)' } },
  { id: 'circle', name: 'Circle', style: { borderRadius: 99, width: 28, height: 28 }, box: {} },
  { id: 'arch', name: 'Arch', style: { borderRadius: '99px 99px 0 0' }, box: {} },
  { id: 'border', name: 'Border', style: {}, box: { background: '#fff', padding: 3, boxShadow: '0 0 0 1px #8391A3' } },
]
export function FramePicker({ e, big }: { e: ImageElement; big?: boolean }) {
  return (
    <div className="grid grid-cols-5 gap-2" role="group" aria-label="Frame">
      {FRAMES.map((f) => (
        <button key={f.id} type="button" aria-pressed={e.frame === f.id} className="text-center text-[12px]" onClick={() => setFrame(e, f.id)}>
          <span className={cx('tile', big ? 'h-[60px]' : 'h-[46px]', e.frame === f.id && 'picked')}><span style={f.box}><Thumb id={e.asset} className="block object-cover" style={{ width: 28, height: 24, ...f.style }} /></span></span>
          <span className={cx('mt-1 block', e.frame === f.id && 'font-semibold text-pick')}>{f.name}</span>
        </button>
      ))}
    </div>
  )
}
/** Changing the frame keeps the photo about the same size, so the sheet around it grows or shrinks. */
function setFrame(e: ImageElement, frame: ImageElement['frame']) {
  const st = ed(), s = currentSurface(st), p = s?.items.find((i) => i.el === e.id && st.selection.includes(i.id))
  if (!p || e.frame === frame) return
  st.run({ type: 'STYLE_UPDATE', elements: [e.id], patch: { frame } }, 'Frame', { key: `frame:${e.id}` })
  const inner = e.frame === 'polaroid' ? p.h - p.w * 0.215 : p.h
  const ratio = e.frame === 'circle' ? 0.75 : inner / (e.frame === 'polaroid' ? p.w * 0.91 : p.w)
  let { w, h } = p
  if (frame === 'circle') h = w = Math.min(p.w, p.h)
  else if (frame === 'polaroid') h = p.w * 0.91 * ratio + p.w * 0.215
  else if (e.frame === 'polaroid' || e.frame === 'circle') h = p.w * ratio
  if (w !== p.w || h !== p.h) st.run({ type: 'ELEMENT_RESIZE', surface: st.surface, boxes: [{ id: p.id, w, h, x: p.x + (p.w - w) / 2, y: p.y + (p.h - h) / 2 }] }, 'Frame', { key: `frame:${e.id}` })
}

export function FontPicker({ value, onChange }: { value: FontId; onChange(f: FontId): void }) {
  return (
    <M.Root onOpenChange={(o) => { if (o) void loadFaces(allFaces()) }}>
      <M.Trigger asChild><button type="button" className="fld w-full justify-between" aria-label="Font"><b className="truncate font-medium">{FONTS[value].name}</b><ChevronDown size={16} /></button></M.Trigger>
      <M.Portal><M.Content align="end" sideOffset={6} collisionPadding={10} className="sheet menu fade-in w-[252px]" data-keep-editing>
        {FONT_GROUPS.map((g) => <M.Group key={g}><M.Label className="px-2.5 pb-1 pt-2 text-[12px] text-soft">{g}</M.Label>
          {Object.values(FONTS).filter((f) => f.group === g).map((f) => <M.Item key={f.id} onSelect={() => onChange(f.id)} className={cx(f.id === value && 'text-pick')} style={{ fontFamily: `${family(f.id)}, ${f.fallback}`, fontSize: f.id === 'reenie' ? 24 : 18, lineHeight: 1.2 }}>{f.name}</M.Item>)}
        </M.Group>)}
      </M.Content></M.Portal>
    </M.Root>
  )
}

function Words({ els, placements }: { els: (TextElement | NoteElement)[]; placements: Placement[] }) {
  const e = els[0], p = placements[0], ids = els.map((x) => x.id), info = FONTS[e.font]
  const setSize = (v: number) => {
    const st = ed(), s = currentSurface(st)!
    st.run({ type: 'ELEMENT_RESIZE', surface: st.surface, boxes: placements.map((q) => {
      const el = st.project!.elements[q.el] as TextElement | NoteElement, k = v / el.size
      return { id: q.id, s: k }
    }) }, 'Size', { key: `size:${ids.join()}`, select: false })
    // the boxes follow their words
    const now = ed().project!
    st.run({ type: 'ELEMENT_RESIZE', surface: st.surface, boxes: placements.map((q) => ({ id: q.id, h: heightsFor(now, now.elements[q.el])[q.id] ?? s.items.find((i) => i.id === q.id)!.h })) }, 'Size', { key: `size:${ids.join()}` })
  }
  const set = (patch: Parameters<typeof restyleElements>[1], key?: string) => restyleElements(ids, patch, 'Text look', key)
  return (
    <Sec title="Words">
      <FontPicker value={e.font} onChange={(font) => set({ font })} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Size" value={e.size * p.s} digits={1} min={4} max={2000} onChange={setSize} />
        <NumberField label="Line" value={e.lh} digits={2} min={0.5} max={4} step={0.05} onChange={(lh) => set({ lh }, 'lh')} />
      </div>
      <NumberField label="Letter spacing" value={e.ls * 100} suffix="%" digits={1} min={-20} max={100} onChange={(v) => set({ ls: v / 100 }, 'ls')} />
      {info.weights.length > 1 && <Segments label="Weight" value={String(e.weight)} options={[{ value: '400', label: 'Regular' }, { value: '600', label: 'Semibold' }, { value: '700', label: 'Bold' }]} onChange={(v) => set({ weight: Number(v) as 400 | 600 | 700 })} />}
      <Segments label="Alignment" value={e.align} options={[{ value: 'left', label: <AlignLeft size={16} />, name: 'Left' }, { value: 'center', label: <AlignCenter size={16} />, name: 'Centre' }, { value: 'right', label: <AlignRight size={16} />, name: 'Right' }]} onChange={(v) => set({ align: v })} />
      {e.type === 'note' && <Segments label="Position in the note" value={e.valign ?? 'top'} options={[{ value: 'top', label: <AlignVerticalJustifyStart size={16} />, name: 'Top' }, { value: 'middle', label: <AlignVerticalJustifyCenter size={16} />, name: 'Middle' }, { value: 'bottom', label: <AlignVerticalJustifyEnd size={16} />, name: 'Bottom' }]} onChange={(v) => set({ valign: v })} />}
      <div className="flex gap-5">{info.italic && <div className="grow"><Toggle label="Italic" on={!!e.italic} onChange={(v) => set({ italic: v })} /></div>}<div className="grow"><Toggle label="Underline" on={!!e.underline} onChange={(v) => set({ underline: v })} /></div></div>
      <Swatches label="Text colour" size={26} colors={INK_COLORS} value={e.color} onChange={(c) => c && set({ color: c }, 'color')} />
    </Sec>
  )
}

export function useAsset(id: string | undefined): AssetInfo | null {
  const [a, set] = useState<AssetInfo | null>(null)
  useEffect(() => { let on = true; if (id) void assetInfo(id).then((i) => on && set(i)); return () => { on = false } }, [id])
  return a?.id === id ? a : null
}

function PhotoHead({ e }: { e: ImageElement }) {
  const a = useAsset(e.asset)
  return <div className="flex items-center gap-3 pb-4"><Thumb id={e.asset} className="h-12 w-16 rounded-md object-cover" /><div className="min-w-0 text-[14px] leading-snug"><b className="block truncate font-semibold">{a?.name ?? 'Photo'}</b><span className="text-soft">{!a ? 'Not found on this device' : isArt(e.asset) ? 'Comes with Clarity' : `${a.w} × ${a.h}, ${bytes(a.size)}`}</span></div></div>
}

function Sharpness({ e, p, page }: { e: ImageElement; p: Placement; page: boolean }) {
  const a = useAsset(e.asset)
  if (!a) return null
  const cm = sharpWidth(e, p, a), across = cm * 10
  const ok = isArt(e.asset) || (page ? dpiOf(e, p, a) >= SHARP : across >= 210)
  const text = isArt(e.asset) ? 'Sharp at any size' : page ? (ok ? `Sharp at this size, ${Math.round(dpiOf(e, p, a))} DPI` : `Will print soft. Sharp up to ${cm.toFixed(1)} cm wide.`) : across >= 297 ? 'Sharp enough for A3' : across >= 210 ? 'Sharp enough for A4' : `Prints sharp up to ${cm.toFixed(1)} cm wide`
  return (
    <div className={cx('flex items-center gap-2.5 border-t border-line py-3.5 text-[13.5px]', ok ? 'text-ok' : 'text-warn')}>
      {ok ? <CircleCheck size={17} className="flex-none" /> : <TriangleAlert size={17} className="flex-none" />}<span className="grow">{text}</span>
      {page && !ok && <button type="button" className="link" onClick={() => makeSharp(p, cm)}>Make smaller</button>}
    </div>
  )
}
/** Shrinks a photo around its middle until it prints sharp. */
export function makeSharp(p: Placement, cm: number) {
  const st = ed(), k = Math.min(1, (cm * 10 * UNITS_PER_MM) / p.w)
  st.run({ type: 'ELEMENT_RESIZE', surface: st.surface, boxes: [{ id: p.id, w: p.w * k, h: p.h * k, x: p.x + (p.w * (1 - k)) / 2, y: p.y + (p.h * (1 - k)) / 2, s: p.s * k }] }, 'Make smaller')
}

function Look({ e, ids }: { e: Element; ids: string[] }) {
  const set = (patch: Parameters<typeof restyleElements>[1], key?: string) => restyleElements(ids, patch, 'Look', key)
  return (
    <Sec title="Look">
      {e.type === 'shape' && <>
        <span className="text-[14px]">Fill</span><Swatches label="Fill" size={26} none="No fill" colors={FILL_COLORS} value={e.fill} onChange={(fill) => set({ fill }, 'fill')} />
        <span className="text-[14px]">Outline</span><Swatches label="Outline" size={26} none="No outline" colors={INK_COLORS} value={e.strokeW ? e.stroke : undefined} onChange={(stroke) => set(stroke ? { stroke, strokeW: e.strokeW || 4 } : { strokeW: 0 }, 'stroke')} />
        {e.strokeW > 0 && <><Slide label="Outline width" min={1} max={40} value={e.strokeW} onChange={(strokeW) => set({ strokeW }, 'sw')} /><Toggle label="Dashed" on={!!e.dash} onChange={(dash) => set({ dash })} /></>}
        {e.shape === 'rect' && <Slide label="Corners" max={120} value={e.radius ?? 0} onChange={(radius) => set({ radius }, 'radius')} />}
      </>}
      {(e.type === 'line' || e.type === 'connector') && <>
        <Swatches label="Colour" size={26} colors={INK_COLORS} value={e.stroke} onChange={(c) => c && set({ stroke: c }, 'stroke')} />
        <Slide label="Width" min={1} max={30} value={e.strokeW} onChange={(strokeW) => set({ strokeW }, 'sw')} />
        <Toggle label="Arrow at the start" on={!!e.start} onChange={(start) => set({ start })} /><Toggle label="Arrow at the end" on={!!e.end} onChange={(end) => set({ end })} />
        {e.type === 'connector' ? <><Toggle label="Dashed" on={!!e.dash} onChange={(dash) => set({ dash })} /><Toggle label="Straight" on={!!e.straight} onChange={(straight) => set({ straight })} /></>
          : <Segments label="Kind of line" className="flex-wrap" value={e.style} options={[{ value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashes' }, { value: 'dots', label: 'Dots' }, { value: 'wavy', label: 'Wave' }, { value: 'double', label: 'Two' }]} onChange={(style) => set({ style })} />}
      </>}
      {e.type === 'tape' && <><Swatches label="Colour" size={26} colors={FILL_COLORS} value={e.color} onChange={(c) => c && set({ color: c }, 'color')} /><Segments label="Pattern" value={e.pattern} options={[{ value: 'plain', label: 'Plain' }, { value: 'stripes', label: 'Bars' }, { value: 'diagonal', label: 'Slant' }, { value: 'dots', label: 'Dots' }]} onChange={(pattern) => set({ pattern })} /></>}
      {e.type === 'paper' && <Swatches label="Colour" size={26} colors={[...NOTE_COLORS, '#D8C3A0']} value={e.color} onChange={(c) => c && set({ color: c }, 'color')} />}
      {e.type === 'sticker' && !e.ref.startsWith('cut-') && <Swatches label="Colour" size={26} colors={INK_COLORS} value={e.color} onChange={(c) => c && set({ color: c }, 'color')} />}
      {e.type === 'palette' && <PaletteColors e={e} />}
      <Slide label="Opacity" min={5} value={Math.round((e.opacity ?? 1) * 100)} show={`${Math.round((e.opacity ?? 1) * 100)}%`} onChange={(v) => set({ opacity: v === 100 ? undefined : v / 100 }, 'opacity')} />
      {e.type === 'image' && <>
        {e.frame !== 'circle' && e.frame !== 'arch' && <Slide label="Corners" max={150} value={Math.round(e.radius ?? 0)} onChange={(radius) => set({ radius }, 'radius')} />}
        <Toggle label="Shadow" on={!!e.shadow} onChange={(shadow) => set({ shadow })} />
        <Toggle label="Washi tape" on={!!e.tape} onChange={(tape) => set({ tape })} />
        <Toggle label="Black and white" on={!!e.grey} onChange={(grey) => set({ grey })} />
        {e.frame !== 'polaroid' && <><Slide label="Border" max={40} value={e.borderW ?? 0} onChange={(borderW) => set({ borderW }, 'border')} />{!!e.borderW && <Swatches label="Border colour" size={26} colors={['#FFFFFF', '#FCFBF7', ...INK_COLORS.slice(0, 6)]} value={e.borderColor ?? '#FFFFFF'} onChange={(borderColor) => set({ borderColor }, 'bc')} />}</>}
      </>}
      {e.type === 'note' && <><Toggle label="Shadow" on={!!e.shadow} onChange={(shadow) => set({ shadow })} /><Toggle label="Folded corner" on={!!e.curl} onChange={(curl) => set({ curl })} /><Toggle label="Lines" on={!!e.lined} onChange={(lined) => set({ lined })} /></>}
      {e.type === 'paper' && <Toggle label="Shadow" on={!!e.shadow} onChange={(shadow) => set({ shadow })} />}
      {e.type === 'text' && <><span className="text-[14px]">Background</span><Swatches label="Background" size={26} none="No background" colors={['#FFFFFF', '#FBE08A', '#F1B5AB', '#BFE0E6', '#CFDDB9', '#14223B']} value={e.bg} onChange={(bg) => set({ bg }, 'bg')} /></>}
    </Sec>
  )
}
function PaletteColors({ e }: { e: Extract<Element, { type: 'palette' }> }) {
  const set = (colors: string[]) => restyleElements([e.id], { colors }, 'Colours', 'colors')
  return (
    <div className="flex flex-wrap items-center gap-2">
      {e.colors.map((c, i) => <label key={i} className="sw cursor-pointer overflow-hidden" style={{ background: c }}><input type="color" aria-label={`Colour ${i + 1}`} className="size-0 opacity-0" value={c} onChange={(ev) => set(e.colors.map((x, j) => (j === i ? ev.target.value : x)))} /></label>)}
      {e.colors.length < 8 && <button type="button" className="btn btn-edge btn-sm" onClick={() => set([...e.colors, FILL_COLORS[e.colors.length % FILL_COLORS.length]])}>Add</button>}
      {e.colors.length > 2 && <button type="button" className="btn btn-quiet btn-sm" onClick={() => set(e.colors.slice(0, -1))}>Remove</button>}
    </div>
  )
}

function Place({ p }: { p: Placement }) {
  const page = useEditor((s) => s.surface !== BOARD), k = page ? 1 / UNITS_PER_MM : 1, unit = page ? ' mm' : ''
  const set = (patch: Partial<Placement>) => ed().run({ type: 'ELEMENT_RESIZE', surface: ed().surface, boxes: [{ id: p.id, ...patch }] }, 'Place', { key: `place:${p.id}` })
  const d = page ? 1 : 0
  return (
    <Sec title="Place">
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="X" suffix={unit} digits={d} value={p.x * k} onChange={(v) => set({ x: v / k })} /><NumberField label="Y" suffix={unit} digits={d} value={p.y * k} onChange={(v) => set({ y: v / k })} />
        <NumberField label="W" suffix={unit} digits={d} min={1} value={p.w * k} onChange={(v) => set({ w: v / k })} /><NumberField label="H" suffix={unit} digits={d} min={1} value={p.h * k} onChange={(v) => set({ h: v / k })} />
      </div>
      <NumberField label="Turn" suffix="°" digits={1} value={p.r > 180 ? p.r - 360 : p.r} min={-360} max={360} onChange={(r) => set({ r })} />
    </Sec>
  )
}

function AlsoOn({ e }: { e: Element }) {
  const project = useEditor((s) => s.project)!, surface = useEditor((s) => s.surface)
  const pages = project.frames.filter((f) => f.id !== surface && f.items.some((p) => p.el === e.id)), board = surface !== BOARD && project.board.items.some((p) => p.el === e.id)
  if (!pages.length && !board) return null
  return (
    <Sec title="Also on">
      {board && <button type="button" className="flex items-center gap-2.5 text-left text-[14px] hover:underline" onClick={() => ed().goTo(BOARD)}><SurfacePicture project={project} surface={project.board} w={36} h={26} className="rounded-[3px] shadow-[0_0_0_1px_var(--c-line)]" />The board</button>}
      {pages.map((f) => <button key={f.id} type="button" className="flex items-center gap-2.5 text-left text-[14px] hover:underline" onClick={() => ed().goTo(f.id)}><SurfacePicture project={project} surface={f} w={26} h={(26 * f.height) / f.width} className="rounded-[3px] shadow-[0_0_0_1px_var(--c-line)]" />{f.name}</button>)}
      {(hasText(e) || e.type === 'image') && <p className="text-[13px] leading-snug text-soft">{hasText(e) ? 'Changing the words' : 'Changing the photo'} here changes {hasText(e) ? 'them' : 'it'} there. Position and size stay separate.</p>}
    </Sec>
  )
}

const TITLES: Record<Element['type'], string> = { image: 'Photo', text: 'Text', note: 'Note', shape: 'Shape', line: 'Line', sticker: 'Sticker', tape: 'Washi tape', paper: 'Paper', palette: 'Colours', link: 'Link', connector: 'Connection', page: 'Print frame' }

export function useSelected() {
  const project = useEditor((s) => s.project), surface = useEditor((s) => s.surface), selection = useEditor((s) => s.selection)
  if (!project) return []
  return (currentSurface({ project, surface })?.items ?? []).filter((p) => selection.includes(p.id)).map((p) => ({ p, e: project.elements[p.el] }))
}

export function inspectorTitle(s: ReturnType<typeof useSelected>): string {
  if (s.length === 1) return TITLES[s[0].e.type]
  const g = s[0]?.p.group
  return g && s.every((x) => x.p.group === g) ? `Group of ${s.length}` : `${s.length} things`
}

export function InspectorBody({ skipFrame }: { skipFrame?: boolean }) {
  const s = useSelected(), page = useEditor((x) => x.surface !== BOARD)
  if (!s.length) return null
  if (s.every((x) => x.p.locked)) return <p className="border-t border-line py-4 text-[14px] text-soft">This is locked, so it cannot be moved or changed by accident.</p>
  if (s.length > 1) {
    const same = s.every((x) => x.e.type === s[0].e.type) && s[0].e.type !== 'connector', words = s.every((x) => hasText(x.e))
    return <><Arrange n={s.length} />{words && <Words key={s.map((x) => x.e.id).join()} els={s.map((x) => x.e as TextElement)} placements={s.map((x) => x.p)} />}{same ? <Look e={s[0].e} ids={s.map((x) => x.e.id)} /> : <Sec title="Look"><Slide label="Opacity" min={5} value={Math.round((s[0].e.opacity ?? 1) * 100)} show={`${Math.round((s[0].e.opacity ?? 1) * 100)}%`} onChange={(v) => restyleElements(s.map((x) => x.e.id), { opacity: v / 100 }, 'Opacity', 'opacity')} /></Sec>}</>
  }
  const { p, e } = s[0]
  return (
    <>
      {e.type === 'image' && <PhotoHead e={e} />}
      {e.type === 'image' && !skipFrame && <Sec title="Frame"><FramePicker e={e} />{e.frame === 'polaroid' && <Caption key={e.id} e={e} />}</Sec>}
      {e.type === 'note' && <Sec title="Paper"><Swatches label="Paper" size={28} colors={NOTE_COLORS} value={e.paper} onChange={(c) => c && restyleElements([e.id], { paper: c, ...(readable(c) !== readable(e.paper) ? { color: readable(c) } : {}) }, 'Paper', 'paper')} /></Sec>}
      {hasText(e) && <Words key={e.id} els={[e]} placements={[p]} />}
      <Look e={e} ids={[e.id]} />
      {page && e.type !== 'connector' && <Arrange n={1} />}
      {e.type !== 'connector' && <Place p={p} />}
      {e.type === 'image' && <Describe key={`d${e.id}`} e={e} />}
      <AlsoOn e={e} />
      {e.type === 'image' && <Sharpness e={e} p={p} page={page} />}
    </>
  )
}
export function Caption({ e }: { e: ImageElement }) {
  return <input className="inp !h-[38px] !text-[14px]" aria-label="Caption" placeholder="Write a caption" value={e.caption ?? ''} maxLength={120} onKeyDown={(ev) => ev.stopPropagation()} onChange={(ev) => restyleElements([e.id], { caption: ev.target.value }, 'Caption', 'caption')} />
}
function Describe({ e }: { e: ImageElement }) {
  const [v, set] = useState(e.alt ?? '')
  return <Sec title="Description"><input className="inp !h-[38px] !text-[14px]" aria-label="Description for screen readers" value={v} maxLength={300} onKeyDown={(ev) => ev.stopPropagation()} onChange={(ev) => set(ev.target.value)} onBlur={() => v !== (e.alt ?? '') && restyleElements([e.id], { alt: v }, 'Description')} /><p className="text-[13px] leading-snug text-soft">Read aloud by screen readers. Never printed.</p></Sec>
}

function Arrange({ n }: { n: number }) {
  const b = (to: AlignTo, icon: typeof AlignLeft, label: string) => <IconButton icon={icon} label={label} size={18} onClick={() => align(to)} />
  return (
    <Sec title={n > 1 ? 'Line up' : 'Line up on the page'}>
      <div className="-mx-1.5 flex justify-between">{b('left', AlignStartVertical, 'Left edges')}{b('center', AlignCenterVertical, 'Centres')}{b('right', AlignEndVertical, 'Right edges')}{b('top', AlignStartHorizontal, 'Top edges')}{b('middle', AlignCenterHorizontal, 'Middles')}{b('bottom', AlignEndHorizontal, 'Bottom edges')}</div>
      {n > 2 && <div className="grid grid-cols-2 gap-2"><button type="button" className="btn btn-edge btn-sm" onClick={() => distribute('x')}><AlignHorizontalDistributeCenter size={16} />Across</button><button type="button" className="btn btn-edge btn-sm" onClick={() => distribute('y')}><AlignVerticalDistributeCenter size={16} />Down</button></div>}
    </Sec>
  )
}

export function setPaper(f: PrintFrame, preset: PaperPreset) {
  if (preset === 'custom') { ed().run({ type: 'FRAME_UPDATE', frame: f.id, patch: { preset } }, 'Paper'); return }
  const { w, h } = PAPER[preset], land = f.width > f.height
  ed().run({ type: 'FRAME_UPDATE', frame: f.id, patch: { preset, width: land ? h : w, height: land ? w : h } }, 'Paper')
}

export function FrameBody({ f }: { f: PrintFrame }) {
  const project = useEditor((s) => s.project)!, [soft, setSoft] = useState<SoftPhoto[]>([])
  useEffect(() => { let on = true; void softPhotos(project, f, assetInfo).then((s) => on && setSoft(s)); return () => { on = false } }, [project, f])
  const set = (patch: Partial<Omit<PrintFrame, 'id' | 'items'>>, key?: string) => ed().run({ type: 'FRAME_UPDATE', frame: f.id, patch }, 'Page', { key: key && `${key}:${f.id}` })
  const land = f.width > f.height
  return (
    <>
      <Sec title="Name"><input className="inp !h-[38px] !text-[14px]" aria-label="Name of this page" value={f.name} maxLength={80} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ name: e.target.value }, 'name')} /></Sec>
      <Sec title="Paper">
        <div className="grid grid-cols-4 gap-[7px]" role="group" aria-label="Paper size">
          {([['A4', 17, 24], ['A3', 24, 34], ['square', 28, 28], ['custom', 0, 0]] as const).map(([id, w, h]) => (
            <button key={id} type="button" aria-pressed={f.preset === id} className={cx('text-center text-[12.5px] font-medium', f.preset === id && 'font-semibold text-pick')} onClick={() => setPaper(f, id)}>
              <span className={cx('tile h-[52px]', f.preset === id && 'picked')}>{w ? <i style={{ width: w, height: h }} className="bg-paper shadow-[0_0_0_1.5px_currentColor]" /> : <Ruler size={19} />}</span><span className="mt-1 block">{id === 'square' ? '12 in' : id === 'custom' ? 'Custom' : id}</span>
            </button>
          ))}
        </div>
        {f.preset !== 'square' && <Segments label="Orientation" value={land ? 'l' : 'p'} options={[{ value: 'p', label: <><RectangleVertical size={16} />Portrait</> }, { value: 'l', label: <><RectangleHorizontal size={16} />Landscape</> }]} onChange={(v) => { if ((v === 'l') !== land) set({ width: f.height, height: f.width }) }} />}
        {f.preset === 'custom' ? <div className="grid grid-cols-2 gap-2"><NumberField label="W" suffix=" mm" digits={1} min={20} max={1200} value={f.width} onChange={(width) => set({ width }, 'w')} /><NumberField label="H" suffix=" mm" digits={1} min={20} max={1200} value={f.height} onChange={(height) => set({ height }, 'h')} /></div>
          : <span className="text-[13.5px] text-soft">{f.preset === 'square' ? '12 × 12 in, 305 × 305 mm' : `${f.width} × ${f.height} mm`}</span>}
      </Sec>
      <Sec title="Page colour"><Swatches label="Page colour" size={28} colors={PAGE_COLORS} value={f.bg.color} onChange={(c) => c && ed().run({ type: 'SURFACE_UPDATE', surface: f.id, bg: { color: c } }, 'Page colour', { key: `bg:${f.id}` })} />
        <Segments label="Paper pattern" value={f.bg.pattern} options={[{ value: 'plain', label: 'Plain' }, { value: 'dots', label: 'Dots' }, { value: 'grid', label: 'Grid' }, { value: 'grain', label: 'Grain' }]} onChange={(pattern) => ed().run({ type: 'SURFACE_UPDATE', surface: f.id, bg: { pattern } }, 'Paper')} />
        <Toggle label="Fade into a second colour" on={!!f.bg.color2} onChange={(on) => ed().run({ type: 'SURFACE_UPDATE', surface: f.id, bg: { color2: on ? '#CBE6EE' : undefined } }, 'Fade')} />
        {f.bg.color2 && <Swatches label="Second colour" size={28} colors={PAGE_COLORS} value={f.bg.color2} onChange={(c) => ed().run({ type: 'SURFACE_UPDATE', surface: f.id, bg: { color2: c } }, 'Fade', { key: `bg2:${f.id}` })} />}
      </Sec>
      <Sec title="Edges">
        <div className="grid grid-cols-2 gap-2"><NumberField label="Margin" suffix=" mm" digits={1} min={0} max={80} value={f.margin} onChange={(margin) => set({ margin }, 'margin')} /><NumberField label="Bleed" suffix=" mm" digits={1} min={0} max={20} value={f.bleed} onChange={(bleed) => set({ bleed }, 'bleed')} /></div>
        <Toggle label="Show safe area" on={f.showSafe} onChange={(showSafe) => set({ showSafe })} />
      </Sec>
      {soft.length > 0 && <div className="warn mb-3.5 mt-0.5"><TriangleAlert size={18} className="flex-none" /><span><b className="font-semibold">{soft.length === 1 ? `${soft[0].name} will print soft.` : `${soft.length} photos will print soft.`}</b> {soft.length === 1 ? `It stays sharp up to ${soft[0].cm.toFixed(1)} cm wide.` : ''} <button type="button" className="link" onClick={() => ed().select([soft[0].placement])}>Show {soft.length === 1 ? 'it' : 'the first'}</button></span></div>}
    </>
  )
}

export function Inspector() {
  const s = useSelected(), project = useEditor((x) => x.project)!, surface = useEditor((x) => x.surface), hidden = useEditor((x) => !!x.cropping || x.readOnly)
  const f = currentSurface({ project, surface })
  if (hidden || (!s.length && !isFrame(f))) return null
  return (
    <aside aria-label="Properties" data-keep-editing className="sheet scroll absolute bottom-[88px] right-4 top-[84px] z-10 h-fit max-h-[calc(100%-172px)] w-[288px] px-[18px] max-lg:w-[264px]">
      <div className="sticky top-0 z-10 -mx-1 flex h-14 items-center justify-between bg-inherit px-1"><h2 className="h truncate text-[19px]">{s.length ? inspectorTitle(s) : isFrame(f) ? f.name : ''}</h2>{s.length > 0 && <button type="button" className="ib -mr-2" aria-label="Close" onClick={() => ed().select([])}><X size={17} /></button>}{!s.length && isFrame(f) && <span className="text-[13.5px] text-soft">{paperName(f)}</span>}</div>
      {s.length ? <InspectorBody /> : isFrame(f) && <FrameBody f={f} />}
    </aside>
  )
}
