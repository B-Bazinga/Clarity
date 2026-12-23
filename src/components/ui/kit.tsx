'use client'
// Small pieces of the interface. Behaviour and keyboard support come from Radix.
import { cx } from '@/lib/cx'
import { Dialog as D, DropdownMenu as M, Popover as P, Slider as S, Switch, Tooltip as T, ToggleGroup } from 'radix-ui'
import { Check, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'


type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: 'sun' | 'ink' | 'edge' | 'quiet' | 'risk'; size?: 'sm' | 'lg'; icon?: LucideIcon; ref?: React.Ref<HTMLButtonElement> }
export function Button({ look = 'quiet', size, icon: I, className, children, ...rest }: BtnProps) {
  return <button type="button" className={cx('btn', `btn-${look}`, size && `btn-${size}`, className)} {...rest}>{I && <I size={size === 'sm' ? 15 : size === 'lg' ? 20 : 17} strokeWidth={1.9} aria-hidden />}{children}</button>
}

type IconProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: number; keys?: string; on?: boolean; tip?: 'top' | 'bottom' | 'left' | 'right'; ref?: React.Ref<HTMLButtonElement> }
export function IconButton({ icon: I, label, size = 19, keys, on, tip = 'bottom', className, ...rest }: IconProps) {
  return (
    <Tip text={label} keys={keys} side={tip}>
      <button type="button" aria-label={label} aria-pressed={on} className={cx('ib', className)} {...rest}><I size={size} strokeWidth={1.75} aria-hidden /></button>
    </Tip>
  )
}

export function Tip({ text, keys, side = 'bottom', children }: { text: string; keys?: string; side?: 'top' | 'bottom' | 'left' | 'right'; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal><T.Content side={side} sideOffset={7} className="fade-in z-[70] rounded-md bg-[#14223B] px-2.5 py-1.5 text-[13px] font-medium text-white shadow-lg">{text}{keys && <span className="ml-2 opacity-60">{keys}</span>}</T.Content></T.Portal>
    </T.Root>
  )
}
export const Tips = ({ children }: { children: ReactNode }) => <T.Provider delayDuration={450} skipDelayDuration={200}>{children}</T.Provider>

/** The name of the app. The dot of the i is the sun. */
export function Name({ size = 27, className }: { size?: number; className?: string }) {
  return (
    <span className={cx('relative inline-block whitespace-nowrap font-head font-bold', className)} style={{ fontSize: size, lineHeight: 1, letterSpacing: '-.035em' }}>
      <span className="sr-only">Clarity</span>
      <span aria-hidden>Clar<span className="relative">ı<i className="absolute rounded-full bg-[#FFC63F]" style={{ left: '50%', top: '.17em', width: '.235em', height: '.235em', transform: 'translateX(-50%)' }} /></span>ty</span>
    </span>
  )
}

export function Slide({ label, value, min = 0, max = 100, step = 1, show, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; show?: string; onChange(v: number): void }) {
  return (
    <div>
      <div className="flex justify-between text-[14px]"><span>{label}</span><span className="text-soft tabular-nums">{show ?? value}</span></div>
      <S.Root className="relative flex h-7 touch-none select-none items-center" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)}>
        <S.Track className="relative h-1 grow rounded-full bg-line"><S.Range className="absolute h-full rounded-full bg-pick" /></S.Track>
        <S.Thumb aria-label={label} className="block size-[18px] rounded-full bg-white shadow-[0_0_0_1.5px_var(--c-pick),0_2px_5px_rgb(20_34_59/.2)]" />
      </S.Root>
    </div>
  )
}

export function Toggle({ label, on, onChange, note }: { label: string; on: boolean; onChange(v: boolean): void; note?: string }) {
  const id = useId()
  return (
    <div className="flex min-h-8 items-center justify-between gap-4 text-[14px]">
      <label htmlFor={id} className="cursor-pointer">{label}{note && <span className="block text-[13px] text-soft">{note}</span>}</label>
      <Switch.Root id={id} checked={on} onCheckedChange={onChange} className="relative h-6 w-10 flex-none rounded-full bg-edge transition-colors data-[state=checked]:bg-pick">
        <Switch.Thumb className="block size-[18px] translate-x-[3px] rounded-full bg-white transition-transform data-[state=checked]:translate-x-[19px]" />
      </Switch.Root>
    </div>
  )
}

export function Segments<V extends string>({ label, value, options, onChange, className }: { label: string; value: V | null; options: { value: V; label: ReactNode; name?: string }[]; onChange(v: V): void; className?: string }) {
  return (
    <ToggleGroup.Root type="single" value={value ?? ''} onValueChange={(v) => v && onChange(v as V)} aria-label={label} className={cx('seg', className)}>
      {options.map((o) => <ToggleGroup.Item key={o.value} value={o.value} aria-label={o.name}>{o.label}</ToggleGroup.Item>)}
    </ToggleGroup.Root>
  )
}

export function NumberField({ label, value, onChange, suffix = '', digits = 0, min = -Infinity, max = Infinity, step = 1 }: { label: string; value: number; onChange(v: number): void; suffix?: string; digits?: number; min?: number; max?: number; step?: number }) {
  const shown = `${+value.toFixed(digits)}${suffix}`
  const [text, setText] = useState<string | null>(null)
  const commit = (raw: string) => {
    setText(null)
    const v = parseFloat(raw.replace(',', '.'))
    if (Number.isFinite(v)) { const c = Math.min(max, Math.max(min, v)); if (Math.abs(c - value) > 1e-4) onChange(c) }
  }
  return (
    <label className="fld"><span>{label}</span>
      <input inputMode="decimal" aria-label={label} value={text ?? shown} onFocus={(e) => { setText(shown.replace(suffix, '')); requestAnimationFrame(() => e.target.select()) }} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = Math.min(max, Math.max(min, value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))); setText(String(+v.toFixed(digits))); onChange(v) }
        }} />
    </label>
  )
}

export function Swatches({ label, colors, value, onChange, size = 30, none }: { label: string; colors: string[]; value?: string; onChange(c: string | undefined): void; size?: number; none?: string }) {
  const custom = !!value && !colors.some((c) => c.toLowerCase() === value.toLowerCase())
  return (
    <div role="group" aria-label={label} className="flex flex-wrap" style={{ gap: size >= 30 && colors.length > 6 ? 5 : 8 }}>
      {none && <button type="button" className="sw grid place-items-center" style={{ width: size, height: size, background: 'var(--c-paper)' }} aria-label={none} title={none} aria-pressed={!value} onClick={() => onChange(undefined)}><i className="h-[1.5px] w-[70%] -rotate-45 bg-danger" /></button>}
      {colors.map((c) => <button key={c} type="button" className="sw" style={{ background: c, width: size, height: size }} aria-label={colorName(c)} title={colorName(c)} aria-pressed={value?.toLowerCase() === c.toLowerCase()} onClick={() => onChange(c)} />)}
      <label className="sw grid cursor-pointer place-items-center overflow-hidden focus-within:outline-2 focus-within:outline-pick" title="Another colour" data-on={custom} style={{ width: size, height: size, background: custom ? value : 'conic-gradient(#E2604A,#F0B429,#8CA56B,#2E7D8C,#57334C,#E2604A)' }}>
        <input type="color" aria-label={`${label}: another colour`} value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#2E7D8C'} onChange={(e) => onChange(e.target.value)} className="size-0 opacity-0" />
      </label>
    </div>
  )
}
const NAMES: Record<string, string> = { '#EDF2F4': 'Mist', '#FFFFFF': 'White', '#EFE4CF': 'Sand', '#CBE6EE': 'Sky', '#F1B5AB': 'Pink', '#CFDDB9': 'Sage', '#1D3557': 'Navy', '#FBE08A': 'Yellow', '#BFE0E6': 'Light blue', '#FCFBF7': 'Paper white', '#14223B': 'Ink', '#2E7D8C': 'Sea', '#33614A': 'Leaf', '#E2604A': 'Coral', '#57334C': 'Plum', '#F0B429': 'Sun', '#8CA56B': 'Moss', '#BCDDE3': 'Pale sea' }
export const colorName = (c: string) => NAMES[c.toUpperCase()] ?? c

export function Modal({ open, onClose, title, children, width = 520, hideTitle, sheet }: { open: boolean; onClose(): void; title: string; children: ReactNode; width?: number; hideTitle?: boolean; sheet?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <D.Portal>
        <D.Overlay className="fade-in fixed inset-0 z-50 bg-[rgb(20_34_59/.42)]" />
        <D.Content aria-describedby={undefined} style={{ maxWidth: sheet ? undefined : width }}
          className={sheet ? 'rise scroll fixed inset-x-0 bottom-0 z-50 max-h-[86dvh] rounded-t-[22px] bg-paper px-[18px] pb-[max(24px,env(safe-area-inset-bottom))] pt-2.5 shadow-2xl' : 'rise scroll fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[calc(100dvh-24px)] rounded-[22px] bg-paper p-6 shadow-2xl sm:inset-0 sm:my-auto sm:h-fit sm:p-[30px]'}>
          {sheet && <i className="mx-auto mb-2 block h-[5px] w-[38px] rounded-full bg-line" />}
          {hideTitle ? <D.Title className="sr-only">{title}</D.Title> : (
            <div className="flex items-start justify-between gap-4"><D.Title className="h text-[28px]">{title}</D.Title><D.Close asChild><button type="button" className="ib -mr-2 -mt-1" aria-label="Close"><X size={20} /></button></D.Close></div>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

export type MenuItem = { label: string; icon?: LucideIcon; keys?: string; run(): void; bad?: boolean; off?: boolean; on?: boolean } | '-'
export function MenuItems({ items }: { items: (MenuItem | false | null | undefined)[] }) {
  return <>{items.map((it, i) => !it ? null : it === '-' ? <hr key={i} /> : (
    <M.Item key={it.label} disabled={it.off} onSelect={it.run} className={it.bad ? 'text-danger' : undefined}>{it.icon && <it.icon size={17} strokeWidth={1.75} aria-hidden />}{it.label}{it.on && <Check size={16} className="ml-auto text-pick" aria-label="chosen" />}{it.keys && <kbd>{it.keys}</kbd>}</M.Item>
  ))}</>
}
export function Menu({ trigger, items, align = 'start', side, onOpen }: { trigger: ReactNode; items: (MenuItem | false | null | undefined)[]; align?: 'start' | 'end' | 'center'; side?: 'top' | 'bottom'; onOpen?(o: boolean): void }) {
  return (
    <M.Root onOpenChange={onOpen}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal><M.Content align={align} side={side} sideOffset={6} collisionPadding={10} className="sheet menu fade-in"><MenuItems items={items} /></M.Content></M.Portal>
    </M.Root>
  )
}
/** A menu that opens at a point, for the right mouse button. */
export function PointMenu({ at, items, onClose }: { at: { x: number; y: number } | null; items: (MenuItem | false | null | undefined)[]; onClose(): void }) {
  return (
    <M.Root open={!!at} onOpenChange={(o) => { if (!o) onClose() }}>
      <M.Trigger asChild><span aria-hidden tabIndex={-1} className="pointer-events-none fixed size-0" style={{ left: at?.x ?? 0, top: at?.y ?? 0 }} /></M.Trigger>
      <M.Portal><M.Content align="start" sideOffset={2} collisionPadding={10} className="sheet menu fade-in" onCloseAutoFocus={(e) => e.preventDefault()}><MenuItems items={items} /></M.Content></M.Portal>
    </M.Root>
  )
}

export function Pop({ trigger, children, side = 'top', width }: { trigger: ReactNode; children: ReactNode; side?: 'top' | 'bottom'; width?: number }) {
  return (
    <P.Root>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal><P.Content side={side} sideOffset={9} collisionPadding={10} style={{ width }} className="sheet fade-in z-[60] p-4 outline-none">{children}</P.Content></P.Portal>
    </P.Root>
  )
}

/** Keeps a value for a moment, so typing does not run a search on every letter. */
export function useLater<V>(v: V, ms = 150): V {
  const [w, set] = useState(v)
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => { t.current = setTimeout(() => set(v), ms); return () => clearTimeout(t.current) }, [v, ms])
  return w
}

export function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, set] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) { queueMicrotask(() => set(null)); return }
    const u = URL.createObjectURL(blob)
    queueMicrotask(() => set(u))
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}
