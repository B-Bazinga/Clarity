import Link from 'next/link'
import { Pola, Scene } from '@/components/landing/pieces'
export default function NotFound() {
  return <main className="grid min-h-dvh place-items-center bg-sky p-6 text-center"><div><Scene wide={320} high={290} className="mx-auto mb-6 w-[240px]"><Pola src="road" cap="not on the map" x={30} y={10} w={250} h={248} r={-5} /></Scene><h1 className="h text-[42px] md:text-[56px]">This page is not here</h1><p className="mb-7 mt-3 text-[17px]">Your boards are safe. They are where you left them.</p><Link href="/boards" className="btn btn-ink">Your boards</Link></div></main>
}
