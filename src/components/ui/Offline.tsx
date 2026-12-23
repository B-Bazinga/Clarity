'use client'
import { useEffect } from 'react'
import { applyLook, getPrefs } from '@/features/storage/prefs'

/** Lets Clarity work without a connection, and follows the system between light and dark. */
export function Offline() {
  useEffect(() => {
    const sw = process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator ? navigator.serviceWorker : null
    // the larger files are fetched only once this page has everything it needs
    const later = () => { sw?.ready.then((r) => r.active?.postMessage('later')).catch(() => {}) }
    sw?.register('/sw.js').catch(() => {})
    sw?.addEventListener('controllerchange', later)
    if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true })
    const q = matchMedia('(prefers-color-scheme: dark)'), follow = () => applyLook(getPrefs())
    follow(); q.addEventListener('change', follow)
    return () => { q.removeEventListener('change', follow); sw?.removeEventListener('controllerchange', later); removeEventListener('load', later) }
  }, [])
  return null
}
