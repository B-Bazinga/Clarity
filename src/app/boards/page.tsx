import type { Metadata } from 'next'
import { BoardsPage } from '@/components/boards/BoardsPage'
export const metadata: Metadata = { title: 'Your boards', robots: { index: false } }
export default function Page() { return <BoardsPage /> }
