'use client'
import dynamic from 'next/dynamic'

// The canvas only exists in a browser, and is not needed on the other pages.
export const EditorPage = dynamic(() => import('./Editor').then((m) => m.Editor), { ssr: false, loading: () => <main className="h-dvh bg-mist" aria-busy /> })
