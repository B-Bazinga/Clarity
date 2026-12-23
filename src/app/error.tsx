'use client'
export default function Problem({ reset }: { error: Error; reset(): void }) {
  return <main className="grid min-h-dvh place-items-center bg-sky p-6 text-center"><div className="max-w-md"><h1 className="h text-[42px]">Something went wrong</h1><p className="mb-7 mt-3 text-[17px]">Your boards are saved on this device. Opening the page again usually helps.</p><button type="button" className="btn btn-ink" onClick={() => { reset(); location.reload() }}>Open it again</button><a href="/boards" className="btn btn-quiet ml-2">Your boards</a></div></main>
}
