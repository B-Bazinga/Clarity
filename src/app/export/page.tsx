import type { Metadata } from 'next'
import dynamic from 'next/dynamic'
import { Suspense } from 'react'
export const metadata: Metadata = { title: 'Export', robots: { index: false } }
const ExportPage = dynamic(() => import('@/components/boards/ExportPage').then((m) => m.ExportPage), { loading: () => <main className="h-dvh bg-sky" aria-busy /> })
export default function Page() { return <Suspense><ExportPage /></Suspense> }
