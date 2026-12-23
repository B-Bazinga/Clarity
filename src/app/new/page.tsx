import type { Metadata } from 'next'
import { Suspense } from 'react'
import { NewBoard } from '@/components/boards/NewBoard'
export const metadata: Metadata = { title: 'New board', robots: { index: false } }
export default function Page() { return <Suspense><NewBoard /></Suspense> }
