import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Offline } from '@/components/ui/Offline'

export const metadata: Metadata = {
  metadataBase: new URL('https://clarity-coral-omega.vercel.app'),
  title: { default: 'Clarity: make a vision board, then print it', template: '%s – Clarity' },
  description: 'Gather the photos, notes and plans that matter to you on a board that stays on your device. Arrange them, then print the result. Free, with no account.',
  applicationName: 'Clarity',
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192' }], apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Clarity', statusBarStyle: 'default' },
  referrer: 'no-referrer',
  openGraph: { type: 'website', siteName: 'Clarity', title: 'Put your year on the wall', description: 'Make a vision board that stays on your device, then print it. Free, with no account.', images: [{ url: '/previews/share.jpg', width: 1200, height: 630, alt: 'The front page of Clarity, with loose photos and notes' }] },
  twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#CBE6EE' }, { media: '(prefers-color-scheme: dark)', color: '#1A2537' }] }

// Sets the chosen appearance before the first paint. Same rules as applyLook in storage/prefs.ts.
const look = `try{var p=JSON.parse(localStorage.getItem('clarity.prefs')||'{}'),d=document.documentElement.dataset;d.theme=p.theme==='dark'||(p.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';d.accent=p.accent||'sun';d.panels=p.panels||'solid'}catch(e){}`

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: look }} /></head>
      <body>{children}<Offline /></body>
    </html>
  )
}
