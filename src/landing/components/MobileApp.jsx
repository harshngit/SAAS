import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icon'
import { GradText, PhoneFrame, Reveal, SectionHead } from './ui'
import { mobileScreens } from '../data/content'

const DURATION = 4500
const EASE = [0.22, 1, 0.36, 1]

// full class names so Tailwind keeps them
const tones = {
  blue: { icon: 'bg-blue-100 text-blue-600', on: 'bg-blue-600 text-white', ring: 'ring-blue-200', glow: 'bg-blue-300/60' },
  violet: { icon: 'bg-violet-100 text-violet-600', on: 'bg-violet-600 text-white', ring: 'ring-violet-200', glow: 'bg-violet-300/60' },
  rose: { icon: 'bg-rose-100 text-rose-600', on: 'bg-rose-600 text-white', ring: 'ring-rose-200', glow: 'bg-rose-300/60' },
  amber: { icon: 'bg-amber-100 text-amber-600', on: 'bg-amber-500 text-white', ring: 'ring-amber-200', glow: 'bg-amber-300/60' },
  emerald: { icon: 'bg-emerald-100 text-emerald-600', on: 'bg-emerald-600 text-white', ring: 'ring-emerald-200', glow: 'bg-emerald-300/60' },
  orange: { icon: 'bg-orange-100 text-orange-600', on: 'bg-orange-500 text-white', ring: 'ring-orange-200', glow: 'bg-orange-300/60' },
  teal: { icon: 'bg-teal-100 text-teal-600', on: 'bg-teal-600 text-white', ring: 'ring-teal-200', glow: 'bg-teal-300/60' },
  indigo: { icon: 'bg-indigo-100 text-indigo-600', on: 'bg-indigo-600 text-white', ring: 'ring-indigo-200', glow: 'bg-indigo-300/60' },
  sky: { icon: 'bg-sky-100 text-sky-600', on: 'bg-sky-600 text-white', ring: 'ring-sky-200', glow: 'bg-sky-300/60' },
}

const badges = [
  { icon: 'phone', text: 'Android & iOS' },
  { icon: 'cloud', text: 'Same live data as the web app' },
  { icon: 'shield', text: 'Role-based access' },
]

function Feature({ m, i, on, side, onPick }) {
  const t = tones[m.tone]
  const right = side === 'left' // left column: text aligned towards the phone
  return (
    <button type="button" onClick={() => onPick(i)} aria-pressed={on}
      className={`group relative flex w-full items-start gap-4 rounded-2xl p-4 text-left transition duration-300 ${right ? 'lg:flex-row-reverse lg:text-right' : ''} ${on ? `bg-white shadow-card ring-2 ${t.ring}` : 'hover:bg-white/70'}`}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl transition duration-300 ${on ? `${t.on} scale-110 shadow-lg` : t.icon}`}>
        <Icon name={m.icon} className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <b className={`block text-[17px] font-extrabold transition ${on ? 'text-navy' : 'text-navy/80 group-hover:text-navy'}`}>{m.title}</b>
        <span className={`mt-0.5 block text-[14.5px] leading-relaxed transition ${on ? 'text-muted' : 'text-slate-500 group-hover:text-muted'}`}>{m.text}</span>
      </span>
    </button>
  )
}

export default function MobileApp() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const t = setTimeout(() => setActive((a) => (a + 1) % mobileScreens.length), DURATION)
    return () => clearTimeout(t)
  }, [active, paused])

  const cur = mobileScreens[active]
  const half = Math.ceil(mobileScreens.length / 2)
  const left = mobileScreens.slice(0, half)
  const right = mobileScreens.slice(half)

  return (
    <section id="mobile-app" className="relative isolate scroll-mt-20 overflow-hidden bg-gradient-to-b from-sidebar via-white to-white py-20 lg:py-28">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(#047857_1px,transparent_1px)] opacity-[0.06] [background-size:22px_22px]" />
      <div className="container-x">
        <SectionHead eyebrow="Mobile app"
          title={<>Your field team gets a <GradText>powerful mobile app</GradText></>}
          text="Delivery partners and field staff work from their phone. Every delivery, payment and check-in reaches the office instantly." />

        <Reveal delay={160} className="mt-7 flex flex-wrap justify-center gap-3">
          {badges.map((b) => (
            <span key={b.text} className="flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[14px] font-bold text-navy shadow-card">
              <Icon name={b.icon} className="h-4 w-4 text-brand" />{b.text}
            </span>
          ))}
        </Reveal>

        <div className="mt-14 grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-10"
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          {/* left features (desktop) */}
          <div className="hidden space-y-3 lg:block">
            {left.map((m, i) => <Feature key={m.title} m={m} i={i} on={i === active} side="left" onPick={setActive} />)}
          </div>

          {/* phone */}
          <div className="relative mx-auto flex flex-col items-center">
            <div className="relative w-[260px] sm:w-[290px] lg:w-[310px]">
              {/* colour glow + halo rings, centred behind the phone */}
              <AnimatePresence>
                <motion.div key={`glow-${cur.tone}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}
                  className={`absolute left-1/2 top-1/2 -z-10 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${tones[cur.tone].glow}`} />
              </AnimatePresence>
              <div className="absolute left-1/2 top-1/2 -z-10 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-brand/20 motion-safe:animate-spinSlow" />
              <div className="absolute left-1/2 top-1/2 -z-10 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand/10" />

              <div className="relative">
                <AnimatePresence mode="wait">
                  <motion.div key={cur.src} initial={{ opacity: 0, y: 30, rotateY: -12 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} exit={{ opacity: 0, y: -20, rotateY: 12 }}
                    transition={{ duration: 0.45, ease: EASE }} className="[perspective:1200px]">
                    <PhoneFrame src={cur.src} alt={`${cur.title} screen in the Beas Suite mobile app`} />
                  </motion.div>
                </AnimatePresence>

              </div>
            </div>

            {/* progress dots */}
            <div className="mt-8 flex items-center gap-2">
              {mobileScreens.map((m, i) => (
                <button key={m.title} type="button" onClick={() => setActive(i)} aria-label={`Show ${m.title}`}
                  className={`relative h-2 overflow-hidden rounded-full transition-all duration-300 ${i === active ? 'w-10 bg-brand/20' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}>
                  {i === active && (
                    <motion.span key={`${active}-${paused}`} initial={{ width: '0%' }} animate={{ width: '100%' }}
                      transition={{ duration: paused ? 0 : DURATION / 1000, ease: 'linear' }} className="absolute inset-y-0 left-0 rounded-full bg-brand" />
                  )}
                </button>
              ))}
            </div>

            {/* caption (mobile / tablet) */}
            <div className="mt-6 min-h-[84px] max-w-sm text-center lg:hidden">
              <AnimatePresence mode="wait">
                <motion.div key={cur.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                  <b className="block text-xl font-extrabold text-navy">{cur.title}</b>
                  <span className="mt-1 block text-[15px] text-muted">{cur.text}</span>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* right features (desktop) */}
          <div className="hidden space-y-3 lg:block">
            {right.map((m, j) => <Feature key={m.title} m={m} i={j + half} on={j + half === active} side="right" onPick={setActive} />)}
          </div>

          {/* feature chips (mobile / tablet) */}
          <div className="flex flex-wrap justify-center gap-2.5 lg:hidden">
            {mobileScreens.map((m, i) => {
              const on = i === active
              return (
                <button key={m.title} type="button" onClick={() => setActive(i)}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-[14px] font-bold transition ${on ? `${tones[m.tone].on} shadow-lg` : 'border border-line bg-white text-slate-700'}`}>
                  <Icon name={m.icon} className="h-4 w-4" />{m.title}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
