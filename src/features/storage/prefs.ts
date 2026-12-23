// Small choices that belong to this browser. Kept in localStorage; never boards or photos.
import { useSyncExternalStore } from 'react'
import type { StyleId } from '@/features/document/types'

export type Prefs = {
  theme: 'light' | 'dark' | 'system'
  accent: 'sun' | 'coral' | 'leaf' | 'sky'
  panels: 'solid' | 'clear'
  boardColor: string
  style: StyleId
  lastBackup: number
  seenTips: boolean
}
export const DEFAULTS: Prefs = { theme: 'system', accent: 'sun', panels: 'solid', boardColor: '#EDF2F4', style: 'own', lastBackup: 0, seenTips: false }
export const PREFS_KEY = 'clarity.prefs'

let current: Prefs | null = null
const listeners = new Set<() => void>()

export function getPrefs(): Prefs {
  if (typeof window === 'undefined') return DEFAULTS
  if (!current) {
    try { current = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') } } catch { current = DEFAULTS }
  }
  return current!
}

/** Kept in step with the small script in app/layout.tsx that runs before the first paint. */
export function applyLook(p: Prefs) {
  const dark = p.theme === 'dark' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const d = document.documentElement.dataset
  d.theme = dark ? 'dark' : 'light'; d.accent = p.accent; d.panels = p.panels
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...getPrefs(), ...patch }
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(current)) } catch { /* private window: the choice lasts until it closes */ }
  applyLook(current)
  for (const f of listeners) f()
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  const other = (e: StorageEvent) => { if (e.key === PREFS_KEY) { current = null; applyLook(getPrefs()); f() } }
  window.addEventListener('storage', other)
  return () => { listeners.delete(f); window.removeEventListener('storage', other) }
}
export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs, () => DEFAULTS)
