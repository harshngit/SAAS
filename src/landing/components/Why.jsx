import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icon'
import { Eyebrow, GradText, PhoneFrame, Reveal } from './ui'
import { whyItems } from '../data/content'

const DURATION = 6000
const EASE = [0.22, 1, 0.36, 1]

function PhonePanel({ active }) {
  const cur = whyItems[active]
  return (
    <div className="relative mx-auto w-full max-w-[420px] py-6">
      {/* soft glow + rings behind the phone */}
      <div className="absolute inset-x-6 inset-y-10 -z-10 rounded-[48px] bg-gradient-to-br from-emerald-200/70 via-teal-100/60 to-lime-100/70 blur-2xl" />
      <div className="absolute left-1/2 top-1/2 -z-10 h-[88%] w-[88%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-brand/20" />

      <div className="relative mx-auto w-[230px] sm:w-[270px] lg:w-[290px]">
        <AnimatePresence mode="wait">
          <motion.div key={cur.id} initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16, scale: 0.98 }}
            transition={{ duration: 0.45, ease: EASE }}>
            <PhoneFrame src={cur.mobile.src} alt={`${cur.mobile.label} screen in the Beas Suite mobile app`} />
          </motion.div>
        </AnimatePresence>

        {/* screen name chip */}
        <AnimatePresence mode="wait">
          <motion.div key={`chip-${cur.id}`} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.35, delay: 0.15 }}
            className="absolute -left-14 top-10 z-10 hidden sm:block">
            <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-white/95 px-3.5 py-2.5 shadow-card backdrop-blur">
              <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-brand text-white"><Icon name="phone" className="h-4 w-4" /></span>
              <span className="text-[13px] font-extrabold leading-tight text-navy">{cur.mobile.label}<small className="block text-[11px] font-semibold text-muted">Mobile app</small></span>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="absolute -right-4 bottom-16 z-10 sm:-right-12">
          <div className="flex animate-bob items-center gap-2 rounded-2xl border border-line bg-white/95 px-3.5 py-2.5 text-[13px] font-extrabold text-navy shadow-card backdrop-blur">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-white"><Icon name="check" className="h-3.5 w-3.5" /></span>
            Synced with web
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Why() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const t = setTimeout(() => setActive((a) => (a + 1) % whyItems.length), DURATION)
    return () => clearTimeout(t)
  }, [active, paused])

  return (
    <section id="why" className="relative isolate scroll-mt-20 overflow-hidden bg-gradient-to-b from-white via-page to-white py-12 lg:py-16">
      <div className="pointer-events-none absolute -left-40 top-24 -z-10 h-[420px] w-[420px] rounded-full bg-emerald-200/40 blur-3xl" />
      <div className="container-x">
        <div className="max-w-3xl">
          <Reveal><Eyebrow>Why Beas Suite</Eyebrow></Reveal>
          <Reveal as="h2" delay={60} className="mt-4 text-3xl font-black tracking-tight text-navy sm:text-4xl lg:text-[50px] lg:leading-[1.12]">
            Why Beas Suite is the <GradText>all-in-one</GradText> software for growing businesses
          </Reveal>
          <Reveal as="p" delay={120} className="mt-4 max-w-2xl text-lg text-muted">
            One app for the office and the field — your team uses the web dashboard, your delivery partners use the mobile app, and everyone works on the same live data.
          </Reveal>
        </div>

        <div className="mt-12 grid items-start gap-12 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16"
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <div className="space-y-3">
            {whyItems.map((w, i) => {
              const on = i === active
              return (
                <button key={w.id} onClick={() => setActive(i)} aria-expanded={on}
                  className={`group relative block w-full overflow-hidden rounded-2xl border text-left transition duration-300 ${on ? 'border-line bg-white shadow-card' : 'border-transparent hover:bg-white/70'}`}>
                  <span className={`absolute inset-y-0 left-0 w-1 theme-line transition-opacity ${on ? 'opacity-100' : 'opacity-0'}`} />
                  <div className="flex items-start gap-4 p-5 sm:gap-5 sm:p-6">
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-black tabular-nums transition ${on ? 'bg-gradient-to-br from-brand to-brand-light text-white shadow-[0_10px_20px_-8px_rgba(225,29,72,.7)]' : 'bg-slate-100 text-slate-400 group-hover:text-navy'}`}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className={`inline-block rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide ${w.tagCls}`}>{w.tag}</span>
                      <h3 className={`mt-2 font-extrabold leading-snug transition-all ${on ? 'text-xl text-navy sm:text-[22px]' : 'text-[17px] text-slate-600 group-hover:text-navy'}`}>{w.title}</h3>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
                            <p className="pt-2.5 text-[15.5px] leading-relaxed text-muted">{w.text}</p>
                            <ul className="mt-4 grid gap-2 sm:grid-cols-1">
                              {w.points.map((pt) => (
                                <li key={pt} className="flex items-center gap-2.5 text-[14.5px] font-semibold text-slate-700">
                                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-600"><Icon name="check" className="h-3 w-3" /></span>
                                  {pt}
                                </li>
                              ))}
                            </ul>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                  {on && (
                    <span className="absolute bottom-0 left-0 h-[3px] w-full bg-slate-100">
                      <motion.span key={`${active}-${paused}`} initial={{ width: '0%' }} animate={{ width: paused ? '0%' : '100%' }}
                        transition={{ duration: paused ? 0 : DURATION / 1000, ease: 'linear' }} className="block h-full bg-gradient-to-r from-brand to-emerald-500" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="order-first lg:sticky lg:top-24 lg:order-none">
            <PhonePanel active={active} />
          </div>
        </div>
      </div>
    </section>
  )
}
