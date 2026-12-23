import type { Metadata } from 'next'
import { SettingsPage } from '@/components/boards/SettingsPage'
export const metadata: Metadata = { title: 'Settings', robots: { index: false } }
export default function Page() { return <SettingsPage /> }
