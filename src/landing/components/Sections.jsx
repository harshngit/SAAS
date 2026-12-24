import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useInView } from 'framer-motion'
import Icon from './Icon'
import ZoomShot from './ZoomShot'
import DemoModal from './DemoModal'
import { BrowserFrame, Button, GradText, Reveal, SectionHead, Stagger, StaggerItem } from './ui'
import {
  industriesStrip, stats, dayTimeline, flow, appModules, tour, smarts, roles, industries,
  compareRows, faqs, APP_URL, SIGNUP_URL,
} from '../data/content'

/* ---------- Industries strip: static, drag sideways with the mouse (swipe on touch) ---------- */
export function Strip() {
  const ref = useRef(null)
  const drag = useRef(null)
  const onDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    drag.current = { x: e.clientX, left: ref.current.scrollLeft }
    ref.current.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    if (!drag.current) return
    ref.current.scrollLeft = drag.current.left - (e.clientX - drag.current.x)
  }
  const onUp = () => { drag.current = null }
  return (
    <div className="border-y border-line bg-white py-8">
      <p className="mb-4 text-center text-sm font-semibold text-muted">Made for businesses that sell, deliver and collect every day</p>
      <div ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        className="cursor-grab select-none overflow-x-auto py-1 [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)] [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex w-max gap-4 px-8 sm:px-16">
          {industriesStrip.map((t) => (
            <span key={t} className="whitespace-nowrap rounded-full border border-line bg-page px-5 py-2.5 text-[15px] font-bold text-slate-700 transition hover:border-brand hover:text-brand">{t}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- Stats with count-up ---------- */
function Counter({ to, prefix = '', suffix = '' }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!inView) return
    const c = animate(0, to, { duration: 1.6, ease: 'easeOut', onUpdate: (v) => setN(Math.round(v)) })
    return () => c.stop()
  }, [inView, to])
  return <span ref={ref}>{prefix}{n}{suffix}</span>
}

export function Stats() {
  return (
    <section className="pt-14">
      <Stagger className="container-x grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.label} className="group relative overflow-hidden rounded-[18px] border border-line bg-white p-6 text-center shadow-card transition hover:-translate-y-1 hover:shadow-lift">
            <span className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 theme-line transition-transform duration-500 group-hover:scale-x-100" />
            <b className="block text-4xl font-black text-navy"><Counter to={s.value} prefix={s.prefix} suffix={s.suffix} /></b>
            <span className="text-[15px] font-semibold text-muted">{s.label}</span>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

/* ---------- Vyapar-style day timeline ---------- */
export function DayTimeline() {
  return (
    <section className="py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="A day with Beas Suite" title={<>Your business day, <GradText>simpler & safer</GradText></>}
          text="Beas Suite supports you from the moment the first vehicle is loaded until the last rupee is approved at night." />
        <Stagger className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {dayTimeline.map((d, i) => (
            <StaggerItem key={d.time} className="relative">
              <div className="group relative h-full rounded-2xl border border-line bg-white p-6 transition duration-300 hover:-translate-y-2 hover:border-emerald-200 hover:shadow-lift">
                <span className="absolute right-5 top-3 text-5xl font-black text-slate-100 transition group-hover:text-emerald-100">{String(i + 1).padStart(2, '0')}</span>
                <div className="relative mb-5 grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white">
                  <Icon name={d.icon} className="h-6 w-6" />
                </div>
                <p className="text-[13px] font-extrabold tracking-wide text-brand">{d.time} · {d.phase}</p>
                <h4 className="mt-2 text-lg font-extrabold text-navy">{d.title}</h4>
                <p className="mt-1.5 text-[14.5px] text-muted">{d.text}</p>
                <div className="mt-5 border-t border-line pt-3 text-sm font-extrabold text-brand">{d.foot}</div>
              </div>
              {i < dayTimeline.length - 1 && <span className="absolute -right-5 top-1/2 hidden -translate-y-1/2 text-2xl text-emerald-300 lg:block">›</span>}
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

/* ---------- Animated lead-to-cash flow ---------- */
export function Flow() {
  const ref = useRef(null)
  const inView = useInView(ref, { amount: 0.4 })
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (!inView) return
    const t = setInterval(() => setStep((s) => (s + 1) % (flow.length + 2)), 900)
    return () => clearInterval(t)
  }, [inView])
  const pct = Math.min(step, flow.length - 1) / (flow.length - 1)

  return (
    <section className="bg-page py-12 lg:py-14">
      <div className="container-x" ref={ref}>
        <SectionHead eyebrow="Lead to cash" title={<>One smooth flow, <GradText>zero double entry</GradText></>}
          text="Every step passes its data to the next. Your team saves hours every week, and mistakes disappear." />
        <div className="relative mt-16 grid grid-cols-2 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
          <div className="absolute left-[8.33%] right-[8.33%] top-[38px] hidden h-[3px] rounded bg-emerald-100 lg:block">
            <motion.div className="h-full rounded bg-gradient-to-r from-green-500 via-brand to-emerald-700" animate={{ width: `${Math.max(0, pct) * 100}%` }} transition={{ duration: 0.8, ease: 'easeInOut' }} />
            <motion.span className="absolute -top-[5px] h-[13px] w-[13px] rounded-full border-[3px] border-white bg-brand shadow" animate={{ left: `calc(${Math.max(0, pct) * 100}% - 6px)` }} transition={{ duration: 0.8, ease: 'easeInOut' }} />
          </div>
          {flow.map((s, i) => {
            const on = step >= i
            return (
              <div key={s.title} className="relative text-center">
                <motion.div animate={{ scale: step === i ? 1.15 : 1, opacity: on ? 1 : 0.45 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                  className={`relative mx-auto mb-3.5 grid h-[76px] w-[76px] place-items-center rounded-full border-[5px] border-white text-white shadow-[0_12px_24px_-10px_rgba(0,0,0,.35)] ${s.color}`}>
                  {step === i && <span className={`absolute inset-0 animate-ping rounded-full opacity-40 ${s.color}`} />}
                  <Icon name={s.icon} className="relative h-[30px] w-[30px]" />
                </motion.div>
                <h4 className="font-extrabold text-navy">{s.title}</h4>
                <p className="px-2 text-[13.5px] text-muted">{s.text}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ---------- All modules grid ---------- */
export function AllModules() {
  return (
    <section id="modules" className="scroll-mt-20 py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="All modules" title={<>Everything your business needs, <GradText>already connected</GradText></>}
          text="These are the exact sections inside Beas Suite. Use what you need today and grow into the rest." />
        <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {appModules.map((m) => (
            <StaggerItem key={m.title} className="group relative overflow-hidden rounded-[18px] border border-line bg-white p-6 transition duration-300 hover:-translate-y-1.5 hover:border-transparent hover:shadow-lift">
              <span className={`absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br opacity-10 transition-all duration-500 group-hover:scale-[4] group-hover:opacity-[0.07] ${m.g}`} />
              <div className={`relative mb-4 grid h-12 w-12 place-items-center rounded-[14px] bg-gradient-to-br text-white transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110 ${m.g}`}><Icon name={m.icon} className="h-6 w-6" /></div>
              <h4 className="relative mb-3 text-lg font-extrabold text-navy">{m.title}</h4>
              <ul className="relative flex flex-wrap gap-1.5">
                {m.items.map((it) => <li key={it} className="rounded-full bg-sidebar px-2.5 py-1 text-[12.5px] font-semibold text-slate-600">{it}</li>)}
              </ul>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

/* ---------- Product tour with real screenshots ---------- */
export function Tour() {
  const [active, setActive] = useState(0)
  const [spot, setSpot] = useState(null)
  const cur = tour[active]
  const curSpot = spot != null && cur.spots ? cur.spots[spot] : null
  const pick = (i) => { setActive(i); setSpot(null) }
  return (
    <section id="tour" className="relative scroll-mt-20 overflow-hidden bg-navy py-12 lg:py-14">
      <div className="pointer-events-none absolute -left-40 top-10 h-[460px] w-[460px] animate-blob rounded-full bg-brand/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[420px] w-[420px] animate-blob rounded-full bg-teal-500/20 blur-3xl [animation-delay:-8s]" />
      <div className="container-x relative">
        <SectionHead dark eyebrow="Product tour" title="See the real Beas Suite in action"
          text="Click a tab to look around the app." />
        <div className="mt-10 flex flex-wrap justify-center gap-2.5">
          {tour.map((t, i) => (
            <button key={t.id} onClick={() => pick(i)}
              className={`relative flex items-center gap-2 rounded-full px-5 py-2.5 text-[14.5px] font-bold transition ${i === active ? 'text-navy' : 'text-slate-300 hover:text-white'}`}>
              {i === active && <motion.span layoutId="tourPill" className="absolute inset-0 rounded-full bg-white" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />}
              <Icon name={t.icon} className="relative h-[18px] w-[18px]" /><span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="mx-auto mt-10 max-w-5xl">
          <AnimatePresence mode="wait">
            <motion.div key={cur.id} initial={{ opacity: 0, y: 30, rotateX: 8 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="[perspective:1200px]">
              {cur.spots && (
                <p className="mb-4 flex items-center justify-center gap-2 text-[14.5px] font-semibold text-emerald-200">
                  <span className="relative flex h-2.5 w-2.5"><span className="absolute h-full w-full animate-ping rounded-full bg-brand-light opacity-70" /><span className="h-2.5 w-2.5 rounded-full bg-brand-light" /></span>
                  Hover over or tap any highlighted part of the screen to zoom in
                </p>
              )}
              <BrowserFrame src={cur.spots ? undefined : cur.src} alt={cur.label} url={null} className="border-white/10 shadow-[0_40px_80px_-20px_rgba(0,0,0,.6)]">
                {cur.spots && (
                  <ZoomShot src={cur.src} alt={cur.label} size={cur.size} spots={cur.spots} maxScale={cur.maxScale} fullSize={cur.fullSize}
                    active={spot} onChange={setSpot} />
                )}
              </BrowserFrame>
              <div className="mt-6 min-h-[64px] text-center">
                {curSpot ? (
                  <p className="text-lg text-slate-300"><b className="text-white">{curSpot.title}:</b> {curSpot.text}</p>
                ) : (
                  <p className="text-lg text-slate-300">{cur.caption}</p>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

/* ---------- Smart rules built in ---------- */
export function Smarts() {
  return (
    <section className="py-12 lg:py-14">
      <div className="container-x grid items-start gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal className="lg:sticky lg:top-28">
          <span className="inline-flex rounded-full bg-[#e2f7ee] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[.08em] text-[#047857]">Built-in smarts</span>
          <h2 className="mb-4 mt-4 text-3xl font-black tracking-tight text-navy sm:text-4xl lg:text-[44px] lg:leading-[1.15]">Rules that <GradText>protect your stock & cash</GradText></h2>
          <p className="text-lg text-muted">Beas Suite is not just forms and lists. It follows real business rules, so stock is never sold twice, deliveries are proven and every rupee is approved.</p>
          <div className="mt-7"><Button href={SIGNUP_URL} variant="navy" arrow>Try it Free</Button></div>
        </Reveal>
        <Stagger className="grid gap-4 sm:grid-cols-2">
          {smarts.map((s, i) => (
            <StaggerItem key={s.title} className="group flex gap-4 rounded-2xl border border-line bg-white p-5 transition hover:border-emerald-200 hover:bg-[#f7fdfa] hover:shadow-card">
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white transition group-hover:scale-110 ${['bg-violet-600', 'bg-emerald-600', 'bg-amber-500', 'bg-blue-600', 'bg-rose-600', 'bg-teal-600', 'bg-indigo-600', 'bg-pink-600'][i]}`}>
                <Icon name={s.icon} className="h-5 w-5" />
              </div>
              <div><h4 className="font-extrabold text-navy">{s.title}</h4><p className="mt-1 text-[14px] text-muted">{s.text}</p></div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

/* ---------- Roles ---------- */
export function Roles() {
  return (
    <section className="bg-page py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="Roles & Permissions" title={<>Everyone gets <GradText>their own login</GradText></>}
          text="Give each person only the modules and data they need. Every important action is saved in the Audit Log." />
        <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((r) => (
            <StaggerItem key={r.name} className="group relative rounded-2xl border border-line bg-white p-6 text-center transition duration-300 hover:-translate-y-2 hover:shadow-lift">
              <div className={`relative mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br text-white ${r.g}`}>
                <span className="absolute -inset-1.5 animate-spinSlow rounded-full border-2 border-dashed border-emerald-200 opacity-0 transition group-hover:opacity-100" />
                <Icon name={r.icon} className="h-7 w-7" />
              </div>
              <h4 className="text-lg font-extrabold text-navy">{r.name}</h4>
              <span className="mt-1 inline-block rounded-full bg-brand-soft px-3 py-0.5 text-xs font-bold text-brand">{r.scope}</span>
              <p className="mt-3 text-[14.5px] text-muted">{r.text}</p>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal className="mx-auto mt-12 max-w-4xl"><BrowserFrame src="/screens/roles.webp" alt="Roles & Permissions screen" url="beassuite.com/admin/roles" /></Reveal>
      </div>
    </section>
  )
}

/* ---------- Industries ---------- */
export function Industries() {
  return (
    <section id="industries" className="scroll-mt-20 py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="Industries" title={<>Built for the way <GradText>you do business</GradText></>}
          text="Whether you deliver water jars every morning or sell spare parts across the state, Beas Suite fits right in." />
        <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {industries.map((d) => (
            <StaggerItem key={d.title}>
              <motion.div whileHover={{ y: -8, rotate: -1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                className={`relative flex min-h-[180px] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br p-6 text-white ${d.g}`}>
                <Icon name={d.icon} className="h-9 w-9" />
                <div className="relative z-10"><h4 className="mt-4 text-lg font-extrabold">{d.title}</h4><p className="text-[13.5px] opacity-90">{d.text}</p></div>
                <span className="absolute -bottom-12 -right-10 h-36 w-36 rounded-full bg-white/10" />
              </motion.div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

/* ---------- Compare ---------- */
const Cell = ({ v, us }) => {
  const base = `px-5 py-4 text-center border-b border-line ${us ? 'bg-[#fff1f2]' : ''}`
  if (v === 'yes') return <td className={`${base} text-lg font-black text-emerald-500`}>✓</td>
  if (v === 'no') return <td className={`${base} text-lg font-black text-slate-300`}>✕</td>
  return <td className={`${base} text-[13px] font-bold text-amber-500`}>{v}</td>
}
export function Compare() {
  return (
    <section className="bg-page py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="Why switch" title={<>One app instead of <GradText>many</GradText></>}
          text="Most businesses use a billing app, a separate CRM, Excel for staff and WhatsApp for orders. Beas Suite brings them together." />
        <Reveal className="mt-12 overflow-x-auto rounded-[22px] border border-line bg-white shadow-card">
          <table className="w-full min-w-[640px] border-collapse text-[15px]">
            <thead><tr className="bg-slate-50 font-black text-navy">
              <th className="px-5 py-4 text-left">What you get</th><th className="px-5 py-4">Billing-only apps</th><th className="px-5 py-4">CRM-only tools</th>
              <th className="bg-brand px-5 py-4 text-white">Beas Suite</th></tr></thead>
            <tbody>
              {compareRows.map(([label, a, b, c]) => (
                <tr key={label} className="transition hover:bg-slate-50/70"><td className="border-b border-line px-5 py-4 text-left font-semibold text-slate-800">{label}</td><Cell v={a} /><Cell v={b} /><Cell v={c} us /></tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </div>
    </section>
  )
}

/* ---------- FAQ ---------- */
function QA({ q, a, open, onClick }) {
  return (
    <div className={`overflow-hidden rounded-2xl border bg-white transition ${open ? 'border-emerald-200 shadow-card' : 'border-line'}`}>
      <button onClick={onClick} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[16.5px] font-extrabold text-navy" aria-expanded={open}>
        {q}
        <motion.span animate={{ rotate: open ? 45 : 0 }} className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full transition-colors ${open ? 'bg-brand text-white' : 'bg-brand-soft text-brand'}`}>
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.6} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
            <p className="px-6 pb-5 text-[15.5px] text-muted">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
export function FAQ() {
  const [open, setOpen] = useState(0)
  return (
    <section id="faq" className="scroll-mt-20 bg-page py-12 lg:py-14">
      <div className="container-x">
        <SectionHead eyebrow="Help & FAQ" title="Questions? We have answers." />
        <Stagger className="mx-auto mt-12 grid max-w-3xl gap-3">
          {faqs.map((f, i) => <StaggerItem key={f.q}><QA {...f} open={open === i} onClick={() => setOpen(open === i ? -1 : i)} /></StaggerItem>)}
        </Stagger>
      </div>
    </section>
  )
}

/* ---------- CTA ---------- */
export function CTA() {
  const [demo, setDemo] = useState(false)
  return (
    <section className="container-x pt-14">
      <Reveal className="relative grid items-center gap-10 overflow-hidden rounded-[32px] theme-banner p-8 text-white sm:p-12 lg:grid-cols-[1.4fr_1fr] lg:p-16">
        <span className="absolute -right-20 -top-28 h-80 w-80 animate-blob rounded-full bg-white/10" />
        <span className="absolute -bottom-28 left-[40%] h-52 w-52 animate-blob rounded-full bg-white/10 [animation-delay:-7s]" />
        <div className="relative">
          <h2 className="mb-3.5 text-3xl font-black sm:text-4xl">Ready to grow your business with Beas Suite?</h2>
          <p className="text-[17px] opacity-90">Set up your company in minutes. Add your first lead, send your first invoice and see your profit today — free.</p>
        </div>
        <div className="relative flex flex-col items-start gap-3.5">
          <Button href={SIGNUP_URL} variant="white" arrow>Start for Free</Button>
          <Button onClick={() => setDemo(true)} aria-haspopup="dialog" variant="outline">Book a Free Demo</Button>
          <a href={APP_URL} className="text-sm font-semibold underline-offset-4 opacity-90 hover:underline">Already a user? Login →</a>
        </div>
      </Reveal>
      <DemoModal open={demo} onClose={() => setDemo(false)} />
    </section>
  )
}
