'use client'
import { ArrowLeft, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { createProject } from '@/features/document/create'
import { BOARD_COLORS, STYLES, STYLE_ORDER } from '@/features/document/styles'
import type { StyleId } from '@/features/document/types'
import { makePreview } from '@/features/editor/autosave'
import { message } from '@/features/storage/errors'
import { getPrefs } from '@/features/storage/prefs'
import { savePreview, saveProject } from '@/features/storage/projects'
import { fromTemplate, TEMPLATES } from '@/features/templates'
import { Button, Swatches } from '@/components/ui/kit'
import { cx } from '@/lib/cx'

export function NewBoard() {
  const router = useRouter(), asked = useSearchParams().get('from'), first = TEMPLATES.find((t) => t.id === asked) ?? null
  const [name, setName] = useState(''), [from, setFrom] = useState<string | null>(first?.id ?? null), [style, setStyle] = useState<StyleId>(() => first?.style ?? getPrefs().style), [color, setColor] = useState(() => first?.bg ?? (getPrefs().style === 'own' ? getPrefs().boardColor : STYLES[getPrefs().style].bg))
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null)
  const start = (id: string | null) => { setFrom(id); const t = TEMPLATES.find((x) => x.id === id); if (t) { setStyle(t.style); setColor(t.bg) } }
  const make = async () => {
    setBusy(true); setBad(null)
    try {
      const title = name.trim() || TEMPLATES.find((t) => t.id === from)?.name || 'Untitled board'
      const p = from ? await fromTemplate(from, title, style, color) : createProject(title, style, color)
      await saveProject(p)
      if (from) { const b = await makePreview(p).catch(() => null); if (b) await savePreview(p.id, b) }
      router.push(`/board?id=${p.id}`)
    } catch (e) { setBad(message(e, 'The board could not be made.')); setBusy(false) }
  }
  const colors = BOARD_COLORS.includes(color.toUpperCase()) ? BOARD_COLORS : [...BOARD_COLORS, color.toUpperCase()]
  const go = <><Button look="sun" size="lg" type="submit" form="new-board" className="w-full" disabled={busy}>{busy ? 'Making it' : 'Make the board'}</Button>{bad && <p role="alert" className="mt-2 text-[14.5px] font-medium text-danger">{bad}</p>}</>
  return (
    <div className="bg-sky md:grid md:h-dvh md:grid-rows-1 md:grid-cols-[minmax(340px,432px)_1fr]">
      <form id="new-board" className="on-sky flex flex-col px-[18px] pb-5 pt-3 md:scroll md:px-11 md:pb-10 md:pt-6" onSubmit={(e) => { e.preventDefault(); if (!busy) void make() }}>
        <Link href="/boards" className="btn btn-quiet -ml-[18px] self-start"><ArrowLeft size={17} />Your boards</Link>
        <h1 className="h mb-4 mt-2 text-[44px] md:mb-7 md:mt-8 md:text-[58px]">New board</h1>
        <label className="lab mb-2" htmlFor="name">Name</label><input id="name" className="inp !h-[52px] !text-[18px]" maxLength={120} autoComplete="off" placeholder={TEMPLATES.find((t) => t.id === from)?.name ?? 'This year'} value={name} onChange={(e) => setName(e.target.value)} />
        <p className="lab mb-2.5 mt-6 md:mt-7">Style</p><div role="group" aria-label="Style" className="flex gap-2 max-md:scroll max-md:-mx-[18px] max-md:overflow-x-auto max-md:px-[18px] max-md:[scrollbar-width:none] md:flex-wrap">{STYLE_ORDER.map((s) => <button key={s} type="button" className="chip" aria-pressed={style === s} onClick={() => { setStyle(s); if (!from) setColor(STYLES[s].bg.toUpperCase()) }}>{STYLES[s].name}</button>)}</div>
        <p className="lab mb-3 mt-6 md:mt-7">Board colour</p><Swatches label="Board colour" size={34} colors={colors} value={color.toUpperCase()} onChange={(c) => c && setColor(c)} />
        <span className="flex-1" /><p className="mb-3.5 mt-8 text-[15px] max-md:hidden">All of this can be changed later.</p><div className="max-md:hidden">{go}</div>
      </form>
      <main className="bg-paper px-[18px] pb-32 pt-6 max-md:rounded-t-[22px] md:scroll md:px-12 md:pb-12 md:pt-11">
        <h2 className="h mb-4 text-[24px] md:mb-[22px] md:text-[28px]">Start empty, or from one of these</h2>
        <div role="group" aria-label="Start with" className="grid grid-cols-2 gap-x-3.5 gap-y-4 text-[14.5px] font-semibold lg:grid-cols-3 lg:gap-x-[22px] lg:gap-y-6 lg:text-[15px]">
          <button type="button" className="text-left" aria-pressed={!from} onClick={() => start(null)}><span className={cx('grid aspect-[1.4] place-items-center rounded-xl', !from ? 'shadow-[0_0_0_3px_var(--c-paper),0_0_0_6px_var(--c-pick)]' : 'shadow-[0_0_0_1px_var(--c-line)]')} style={{ background: from ? 'var(--c-mist)' : color, color: from ? undefined : parseInt(color.slice(1, 3), 16) < 110 ? '#fff' : '#14223B' }}><Plus size={28} /></span><span className={cx('mt-2 block', !from && 'text-pick')}>Empty board</span></button>
          {TEMPLATES.map((t) => <button key={t.id} type="button" className="text-left" aria-pressed={from === t.id} onClick={() => start(t.id)}><img src={`/previews/${t.id}.webp`} alt="" width={800} height={600} className={cx('aspect-[1.4] w-full rounded-xl object-cover', from === t.id ? 'shadow-[0_0_0_3px_var(--c-paper),0_0_0_6px_var(--c-pick)]' : 'shadow-[0_0_0_1px_rgb(20_34_59/.08)]')} /><span className={cx('mt-2 block', from === t.id && 'text-pick')}>{t.name}</span></button>)}
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-paper from-65% to-transparent px-[18px] pb-[max(20px,env(safe-area-inset-bottom))] pt-7 md:hidden">{go}</div>
    </div>
  )
}
