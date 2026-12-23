import type { Metadata } from 'next'
import { Suspense } from 'react'
import { EditorPage } from '@/components/editor/EditorPage'

export const metadata: Metadata = { title: 'Board', robots: { index: false } }
export default function Page() { return <Suspense><EditorPage /></Suspense> }
