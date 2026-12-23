import './landing.css'
import { HardDriveDownload } from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Name } from '@/components/ui/kit'
import { cx } from '@/lib/cx'
import { After, Before, Note, Pic, Pola, Poster, Say, Scene, u } from '@/components/landing/pieces'
import { ArrowCard, PhotoCard } from '@/components/landing/cards'
import { Demo } from '@/components/landing/Demo'
import { Enter, Loose, Settle } from '@/components/landing/motion'
import { PhoneNav } from '@/components/landing/PhoneNav'
import { TEMPLATES } from '@/features/templates/list'

const start = 'Create your vision board', wrap = 'mx-auto max-w-[1440px] px-5 md:px-[5cqw] xl:px-[72px]'
const H2 = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cx('h', className)}>{children}</h2>
const Sheet = ({ cut, id, className, children, label }: { cut: number; id?: string; className?: string; children: ReactNode; label?: string }) => <section id={id} aria-label={label} className={cx('u relative -mt-[30px]', `cut-${cut}`, className)}>{children}</section>

export default function Landing() {
  return (
    <div className="light overflow-x-clip">
      <div className="bg-sky">
        <header className={cx(wrap, 'flex h-[68px] items-center font-medium md:h-[88px] md:!px-[5vw] md:text-[16px] xl:!px-[72px]')}>
          <Link href="/" aria-label="Clarity" className="sunrise"><Name size={29} /></Link>
          <nav aria-label="This page" className="ml-9 hidden gap-[30px] lg:flex"><a href="#how" className="hover:underline">How it works</a><a href="#templates" className="hover:underline">Templates</a><a href="#printing" className="hover:underline">Printing</a><a href="#privacy" className="hover:underline">Privacy</a></nav>
          <span className="flex-1" /><Link href="/boards" className="btn btn-quiet !font-medium md:!text-[16px]">Your boards</Link><Link href="/new" className="btn btn-ink ml-3 max-md:!hidden md:!text-[16px]">{start}</Link><span className="-mr-2 md:hidden"><PhoneNav /></span>
        </header>
        <main id="top" className="u relative mx-auto max-w-[1440px]">
          <div className="px-5 pt-[22px] md:px-[5cqw] md:pt-[3.5cqw]">
            <h1 className="h text-[clamp(52px,16.2cqw,72px)] !font-bold !leading-[.92] !tracking-[-.045em] md:text-[8.6cqw]">Put your year<br />on the wall.</h1>
            <p className="mt-[18px] text-[18px] leading-[1.45] md:mt-7 md:w-[42cqw] md:max-w-[580px] md:text-[clamp(17px,1.46cqw,21px)]">Gather the photos, notes and plans that matter to you. Move them around until they make sense. Then print the result.</p>
            <div className="mt-[22px] md:mt-[30px] md:flex md:items-center md:gap-5"><Link href="/new" className="btn btn-sun btn-lg max-md:w-full">{start}</Link><p className="text-[16px] max-md:mt-3 max-md:text-center">Free, with no account.</p></div>
          </div>
          {/* loose things around the headline, on wide screens */}
          <Loose className="toss pointer-events-none absolute inset-x-0 top-0 z-10 hidden md:block" style={{ '--u': 'calc(100cqw / 1440)' } as CSSProperties}>
            <Drift d={-34}><Pola loose src="road" cap="the long way round" x={1010} y={32} w={250} h={248} r={-7} /></Drift><Drift d={-86} n={1}><Pic loose src="lemons" x={1236} y={212} w={190} h={170} r={6} /></Drift><Drift d={-60} n={2}><Note loose bold="Ask Mira" text="about the ferry" bg="#FBE08A" x={918} y={284} w={160} h={140} r={5} size={19} /></Drift><Drift d={-112} n={3}><Pic loose src="plant" x={1120} y={304} w={142} h={178} r={-4} /></Drift>
          </Loose>
          <div className="relative hidden pb-[7cqw] pt-[3.2cqw] md:block"><Demo className="mx-auto w-[86cqw]" />
            <Loose className="toss pointer-events-none absolute inset-0" style={{ '--u': 'calc(100cqw / 1440)' } as CSSProperties}><Drift d={-70} n={4}><Pic loose src="kayak" x={1262} y={228} w={170} h={132} r={-8} /></Drift></Loose></div>
          <Scene wide={390} high={350} className="toss-all mt-7 md:hidden"><Say font="600 $ cl-fraunces, serif" size={112} color="#1D3557" lh={0.9} ls={-0.04} x={20} y={14}>2027</Say><Pola className="n1" src="sea" cap="Two weeks by the sea" x={196} y={84} w={220} h={210} r={4} /><Note className="n2" bold="Save 6,000" text="for the trip" bg="#FBE08A" x={26} y={132} w={146} h={124} r={-4} size={18} /><Pic className="n3" src="cabin" x={-20} y={272} w={240} h={170} r={2} /><Pic className="n4" src="track" x={210} y={300} w={220} h={160} r={-3} /></Scene>
        </main>
      </div>

      <Sheet cut={0} id="how" className="bg-white" label="How it works">
        <Settle className={cx(wrap, 'pb-16 pt-[76px] md:grid md:grid-cols-[1fr_auto_1fr] md:gap-x-[3cqw] md:pb-28 md:pt-28')}>
          <div className="md:contents"><H2 className="text-[42px] md:col-start-1 md:row-start-1 md:text-[clamp(32px,4.65cqw,67px)]">Start with a mess</H2><div className="my-6 md:col-start-1 md:row-start-2 md:my-11" data-pile><Before /></div><p className="text-[17px] leading-normal md:col-start-1 md:row-start-3 md:max-w-[470px] md:text-[19px]">Drop in photos, quotes, links and half-formed thoughts. The board has no edges, so nothing has to fit yet.</p></div>
          <svg aria-hidden className="ink hidden w-[6.6cqw] max-w-24 self-center md:col-start-2 md:row-start-2 md:block" viewBox="0 0 150 90" fill="none" stroke="#E2604A" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M6 70Q62 4 142 34" /><path pathLength={1} d="M116 10l26 24-28 22" /></svg>
          <div className="mt-14 md:contents"><H2 className="text-[42px] md:col-start-3 md:row-start-1 md:text-[clamp(32px,4.65cqw,67px)]">and end with a plan</H2><div className="my-6 self-center md:col-start-3 md:row-start-2 md:my-11" data-plan><After /></div><p className="text-[17px] leading-normal md:col-start-3 md:row-start-3 md:max-w-[480px] md:text-[19px]">Drag, resize, turn and overlap. Guides show up when two things nearly line up, and stay away when you don’t need them.</p></div>
        </Settle>
        <div className="px-5 pb-20 md:hidden"><H2 className="mb-6 text-[42px]">See it come together</H2><Demo phone /></div>
      </Sheet>

      <section className="u bg-white" aria-label="What you can do"><div className={cx(wrap, 'pb-24 md:pb-[150px] md:pt-10')}>
        <H2 className="mb-8 max-w-[820px] text-[42px] md:mb-12 md:text-[clamp(40px,4.2cqw,60px)]">Everything you would do with scissors and glue</H2>
        <div className="grid gap-10 md:grid-cols-[1.03fr_1fr]">
          <Card title="Photos behave like paper." text="Crop, flip, tape, frame and layer them. The original file is never touched."><PhotoCard /></Card>
          <div className="grid gap-7">
            <Card title="Arrows hold on." text="Join a goal to the photo it is about, and the line follows when you move either."><ArrowCard /></Card>
            <Card title="Words with a voice." text="Headlines, quotes, dates and handwriting in ten good fonts."><Enter amount={0.7}><Scene wide={616} high={266} className="says overflow-hidden rounded-[22px] bg-[#F1B5AB]"><Say font="600 $ cl-fraunces, serif" size={74} color="#57334C" ls={-0.04} x={36} y={34}>2027</Say><Say font="italic 400 $ cl-garamond, serif" size={35} color="#57334C" x={250} y={44}>Small steps, taken often.</Say><Say font="400 $ cl-reenie, cursive" size={66} color="#57334C" x={40} y={146}>stop rushing</Say><Say font="400 $ cl-anton, sans-serif" size={124} color="#FCFBF7" x={330} y={108}>MOVE</Say></Scene></Enter></Card>
          </div>
        </div>
      </div></section>

      <Sheet cut={2} id="templates" className="bg-[#EDF2F4]" label="Templates">
        <div className={cx(wrap, 'flex items-end justify-between gap-6 pb-7 pt-20 md:pb-[46px] md:pt-[124px]')}><div><H2 className="text-[42px] md:text-[clamp(40px,4.2cqw,60px)]">Nine good places to start</H2><p className="mt-3 text-[17px] md:text-[19px]">Every piece can be moved, changed or thrown away.</p></div><Link href="/new" className="btn btn-edge max-md:!hidden">See them all</Link></div>
        <ul className="scroll flex snap-x scroll-px-5 gap-3.5 overflow-x-auto px-5 pb-16 [scrollbar-width:none] md:hidden">{TEMPLATES.map((x) => <Start key={x.id} t={x} className="w-[280px]" />)}</ul>
        <div className="mx-auto hidden max-w-[1800px] overflow-hidden pb-[130px] md:block" style={{ '--w': 'clamp(250px, 25.3cqw, 440px)' } as CSSProperties}><ul className="slide ml-[5cqw] flex gap-6" style={{ '--a': '7cqw', '--b': '-5cqw' } as CSSProperties}>{TEMPLATES.slice(0, 4).map((x) => <Start key={x.id} t={x} className="w-[var(--w)]" />)}</ul><ul className="slide -ml-[13.2cqw] mt-[34px] flex gap-6" style={{ '--a': '-7cqw', '--b': '7cqw' } as CSSProperties}>{TEMPLATES.slice(4).map((x) => <Start key={x.id} t={x} className="w-[var(--w)]" />)}</ul></div>
      </Sheet>

      <Sheet cut={3} id="printing" className="bg-[#FFC63F]" label="Printing"><Room /></Sheet>

      <Sheet cut={0} id="privacy" className="bg-[#14223B] text-white" label="Privacy">
        <div className={cx(wrap, 'pb-24 pt-[84px] md:grid md:grid-cols-[1.05fr_1fr] md:gap-[5cqw] md:pb-[150px] md:pt-[140px]')}><H2 className="text-[52px] md:text-[clamp(48px,5.8cqw,84px)]">Nobody sees it but you</H2>
          <div className="text-[18px] leading-normal max-md:mt-[18px] md:pt-2 md:text-[clamp(18px,1.5cqw,21px)]"><p>Your boards and photos stay in this browser, on this device. There is no account, no server that receives them, and no tracking.</p><p className="mt-5">After the first visit it works without a connection.</p><div className="mt-7 grid grid-cols-[auto_1fr] gap-4 rounded-[14px] bg-[#FFC63F] px-6 py-[22px] text-[16px] text-[#14223B] md:mt-[34px] md:text-[18px]"><HardDriveDownload size={26} aria-hidden /><p><b className="font-semibold">Worth knowing.</b> Clearing your browser’s data also deletes your boards. Clarity reminds you to save a backup file, which you can open on any computer.</p></div></div>
        </div>
      </Sheet>

      <Sheet cut={1} className="bg-sky" label="Start">
        <div className="pt-[84px] text-center md:pt-[140px]"><H2 className="px-5 text-[60px] !font-bold !tracking-[-.045em] md:text-[clamp(64px,7.5cqw,108px)]">What goes on yours?</H2><div className="mt-6 px-5 md:mt-9"><Link href="/new" className="btn btn-sun btn-lg max-md:w-full">{start}</Link></div></div>
        <Enter amount={0.5} className="mt-14 hidden md:block"><Loose><Scene toss wide={1440} high={330} className="overflow-hidden"><Pola className="n0" loose src="tent" cap="under real stars" x={90} y={20} w={280} h={270} r={-8} /><Pic className="n1" loose src="bike" x={330} y={140} w={230} h={230} r={6} /><Note className="n2" loose bold="One evening" text="a week with no phone" bg="#F1B5AB" x={560} y={180} w={190} h={170} r={-4} size={21} /><Pic className="n3" loose src="window" round={16} x={780} y={160} w={190} h={240} r={5} /><Pola className="n4" loose src="kayak" cap="source to sea" x={960} y={60} w={270} h={260} r={7} /><Pic className="n5" loose src="desk" x={1210} y={160} w={250} h={200} r={-6} /></Scene></Loose></Enter>
        <Enter amount={0.5} className="mt-9 md:hidden"><Loose><Scene toss wide={390} high={240} className="overflow-hidden"><Pola className="n0" loose src="tent" cap="under real stars" x={-10} y={20} w={210} h={200} r={-7} /><Pic className="n1" loose src="bike" x={160} y={100} w={150} h={170} r={6} /><Pola className="n2" loose src="kayak" cap="source to sea" x={240} y={30} w={190} h={180} r={8} /></Scene></Loose></Enter>
      </Sheet>

      <footer className="relative bg-white"><div className="mx-auto grid max-w-[1440px] gap-6 px-5 pb-11 pt-9 text-[16px] leading-[2.1] md:grid-cols-[1fr_auto_auto_auto] md:gap-[72px] md:px-[72px] md:pb-16 md:pt-14"><Name size={32} /><nav aria-label="More" className="grid grid-cols-2 gap-x-6 md:contents">
        <div className="grid content-start"><a href="#how">How it works</a><a href="#templates">Templates</a><a href="#printing">Printing</a></div><div className="grid content-start"><Link href="/boards">Your boards</Link><Link href="/settings#backup">Open a board file</Link><Link href="/settings#keys">Keyboard shortcuts</Link></div><div className="grid content-start"><a href="#privacy">Privacy</a><Link href="/settings#fonts">Font credits</Link></div>
      </nav></div></footer>
    </div>
  )
}

const Start = ({ t, className }: { t: (typeof TEMPLATES)[number]; className: string }) => <li className={cx('flex-none snap-start', className)}><Link href={`/new?from=${t.id}`} className="lift group block"><img src={`/previews/${t.id}.webp`} alt="" width={800} height={600} loading="lazy" className="w-full rounded-[14px] transition-shadow group-hover:shadow-[0_12px_30px_rgb(20_34_59/.18)]" /><b className="mt-[11px] block text-[17px] font-semibold">{t.name}</b></Link></li>

const Card = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => <div>{children}<p className="mt-[18px] max-w-[560px] text-[17px] leading-normal md:text-[18px]"><b className="font-semibold">{title}</b> {text}</p></div>

/** Moves a little faster than the page, so loose photos seem to lie above it. */
const Drift = ({ d, n = 0, children }: { d: number; n?: number; children: ReactNode }) => <div data-layer className={cx('drift pointer-events-none absolute inset-x-0 top-0 [&>*]:pointer-events-auto', `n${n}`)} style={{ '--d': `${d}px` } as CSSProperties}>{children}</div>

/** Posters at their true sizes, next to each other. */
function Room() {
  const mm = 1.02
  return (
    <div className="u relative">
      <div className={cx(wrap, 'pt-20 md:absolute md:left-0 md:right-0 md:top-0 md:z-10 md:pt-[8.6cqw]')}><div className="md:w-[31cqw] md:max-w-[430px]"><H2 className="text-[48px] md:text-[clamp(44px,5.3cqw,76px)]">Made to be printed</H2><p className="mt-3.5 text-[17px] leading-normal md:mt-[1.5cqw] md:text-[clamp(16px,1.4cqw,20px)]">A board can be any size. Paper can’t. So each print is its own page, and rearranging it never disturbs your board.</p><p className="mt-3 text-[17px] leading-normal md:mt-4 md:text-[clamp(16px,1.4cqw,20px)]">300 DPI, true paper sizes, bleed and crop marks. Clarity tells you before you print if a photo is too small.</p></div></div>
      <Enter amount={0.45} className="hidden md:block"><div className="absolute inset-x-0 bottom-0 h-[10.4cqw] bg-[#E3A21A] xl:h-[150px]" /><Scene wide={1440} high={980} className="mx-auto max-w-[1440px]" label="An A3 poster, a square print and a postcard on a wall above a sideboard">
        <Poster className="hang" src="poster" x={590} y={110} w={297 * mm} h={420 * mm} name="A3" size="297 × 420 mm" /><Poster className="hang n1" src="square" x={960} y={140} w={305 * mm} h={305 * mm} name="Square" size="12 × 12 in" />
        <svg className="absolute" style={{ left: u(560), bottom: u(48), width: u(880) }} viewBox="0 0 880 330"><rect x="24" y="118" width="790" height="150" fill="#57334C" /><rect y="104" width="838" height="18" fill="#6B4160" /><rect x="50" y="268" width="16" height="56" fill="#14223B" /><rect x="772" y="268" width="16" height="56" fill="#14223B" /><path d="M286 122v146M552 122v146" stroke="#3F2438" strokeWidth="3" /><g fill="#F0B429"><circle cx="262" cy="194" r="6" /><circle cx="310" cy="194" r="6" /><circle cx="576" cy="194" r="6" /></g></svg>
        <img src="/previews/postcard.webp" alt="" className="lean absolute" style={{ left: u(1010), top: u(548), width: u(297 * mm * 0.62 + 16), border: `${u(8)} solid #FCFBF7`, rotate: '-3deg', boxShadow: '0 8px 14px rgb(60 30 0/.28)' }} />
        <svg className="absolute" style={{ left: u(752), top: u(556), width: u(150) }} viewBox="0 0 150 152"><path d="M44 96h62l-8 56H52z" fill="#E2604A" /><g className="sway"><path d="M75 98C70 60 74 40 78 8M75 92C58 72 36 66 14 70M76 84c14-24 34-32 58-32" stroke="#23482F" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M78 6c22 14 22 40 0 58C58 46 58 20 78 6zM12 70c10-22 40-18 52 4-18 16-42 14-52-4zM136 50c-6-22-38-20-50 6 16 18 42 14 50-6z" fill="#33614A" /></g></svg>
      </Scene></Enter>
      <Enter className="md:hidden"><Scene wide={390} high={500} className="mt-9" label="An A3 poster and a square print on a wall"><i className="absolute inset-x-0 bottom-0 bg-[#E3A21A]" style={{ height: u(90) }} /><Poster className="hang" src="poster" x={20} y={0} w={175} h={247} name="A3" size="297 × 420 mm" /><Poster className="hang n1" src="square" x={236} y={50} w={118} h={118} name="Square" size="12 × 12 in" /><i className="absolute border-t-[#6B4160] bg-[#57334C]" style={{ left: u(20), right: u(20), bottom: u(40), height: u(96), borderTopWidth: u(12) }} /></Scene></Enter>
    </div>
  )
}
