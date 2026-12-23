'use client'
import { useEffect } from 'react'
import { applyLook, getPrefs } from '@/features/storage/prefs'

/** Lets Clarity work without a connection, and follows the system between light and dark. */
export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    const q = matchMedia('(prefers-color-scheme: dark)'), follow = () => applyLook(getPrefs())
    follow(); q.addEventListener('change', follow)
    return () => q.removeEventListener('change', follow)
  }, [])
  return null
}
