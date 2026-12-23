'use client'
import { Menu as Bars } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Menu } from '@/components/ui/kit'
export function PhoneNav() {
  const router = useRouter(), to = (h: string) => () => document.getElementById(h)?.scrollIntoView()
  return <Menu align="end" trigger={<button type="button" className="ib !size-11" aria-label="Menu"><Bars size={23} /></button>} items={[{ label: 'How it works', run: to('how') }, { label: 'Templates', run: to('templates') }, { label: 'Printing', run: to('printing') }, { label: 'Privacy', run: to('privacy') }, '-', { label: 'Create your vision board', run: () => router.push('/new') }]} />
}
