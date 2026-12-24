import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import Icon from './Icon'
import { BrowserFrame, Button, Eyebrow } from './ui'
import { APP_URL, SIGNUP_URL, heroWords } from '../data/content'

function RotatingWord() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % heroWords.length), 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <span className="relative inline-flex h-[1.15em] overflow-hidden align-bottom">
      <AnimatePresence mode="wait">
        <motion.span key={heroWords[i]} initial={{ y: '100%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-100%', opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="hero-word-red">
          {heroWords[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function Float({ className, icon, bg, title, sub, delay = 0 }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.8, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay, duration: 0.6, type: 'spring' }}
      className={`absolute z-10 ${className}`}>
      <div className="flex animate-bob items-center gap-2.5 rounded-2xl border border-line bg-white/95 px-3.5 py-3 text-[13px] font-bold text-navy shadow-card backdrop-blur">
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white ${bg}`}><Icon name={icon} /></div>
        <div className="whitespace-nowrap">{title}<small className="block text-[11.5px] font-medium text-muted">{sub}</small></div>
      </div>
    </motion.div>
  )
}

export default function Hero() {
  // Tilt the screenshot with the mouse
  const mx = useMotionValue(0), my = useMotionValue(0)
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), { stiffness: 120, damping: 14 })
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-10, 10]), { stiffness: 120, damping: 14 })
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5)
  }
  const reset = () => { mx.set(0); my.set(0) }

  return (
    <section className="relative overflow-hidden pb-12 pt-5 lg:pb-16 lg:pt-6">
      {/* moving colour blobs */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-32 -top-40 h-[520px] w-[520px] animate-blob rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="absolute -left-40 top-40 h-[420px] w-[420px] animate-blob rounded-full bg-emerald-200/50 blur-3xl [animation-delay:-6s]" />
        <div className="absolute bottom-0 right-1/3 h-[360px] w-[360px] animate-blob rounded-full bg-teal-200/40 blur-3xl [animation-delay:-12s]" />
        <div className="absolute inset-0 bg-[radial-gradient(#e11d48_1px,transparent_1px)] opacity-[0.07] [background-size:22px_22px]" />
      </div>

      <div className="container-x grid items-center gap-14 lg:grid-cols-[0.9fr_1.3fr]">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
          <Eyebrow><span className="relative flex h-2 w-2"><span className="absolute h-full w-full animate-ping rounded-full bg-[#047857] opacity-70" /><span className="h-2 w-2 rounded-full bg-[#047857]" /></span> CRM + ERP + Billing in one app</Eyebrow>
          <h1 className="mb-5 mt-5 text-4xl font-black leading-[1.1] tracking-tight text-navy sm:text-5xl lg:text-[58px]">
            Manage your<br /><RotatingWord /><br />from one smart dashboard
          </h1>
          <p className="max-w-xl text-lg text-muted lg:text-[19px]">
            Beas Suite connects your Leads, Quotations, Orders, Deliveries, GST Invoices, Collections, Expenses and Staff — so you stop jumping between five different apps and Excel sheets.
          </p>
          <div className="my-8 flex flex-wrap gap-3.5">
            <Button href={SIGNUP_URL} variant="brand" arrow>Start for Free</Button>
            <Button href="#tour" variant="ghost">
              <span className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-white"><svg viewBox="0 0 24 24" className="ml-0.5 h-3 w-3" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>Take the Tour</span>
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-[14.5px] font-semibold text-slate-700">
            {['Free plan, no card needed', 'GST-ready invoices', 'Works on mobile & desktop'].map((t, i) => (
              <motion.span key={t} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.15 }} className="flex items-center gap-1.5">
                <Icon name="check" className="h-[18px] w-[18px] text-emerald-500" />{t}
              </motion.span>
            ))}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="relative [perspective:1400px]" onMouseMove={onMove} onMouseLeave={reset}>
          <motion.div style={{ rotateX: rx, rotateY: ry }} className="[transform-style:preserve-3d]">
            <BrowserFrame src="/screens/dashboard.webp" sizes="(min-width: 1024px) 50vw, 94vw" eager alt="Beas Suite dashboard" url="beassuite.com/admin/dashboard" />
          </motion.div>
          <Float className="-bottom-6 left-2 lg:-left-10 lg:bottom-12" icon="wa" bg="bg-[#25d366]" title="New lead from WhatsApp" sub="Added to your Leads feed" delay={0.9} />
          <Float className="-top-6 right-2 [&>div]:[animation-delay:-2.5s] lg:-right-6 lg:top-14" icon="shield" bg="bg-brand" title="Business Health 100%" sub="Excellent" delay={1.1} />
          <Float className="bottom-1/3 right-0 hidden [&>div]:[animation-delay:-1.2s] xl:-right-12 xl:block" icon="rupee" bg="bg-emerald-600" title="₹20.00 collected" sub="Payment link · Paid" delay={1.3} />
        </motion.div>
      </div>
    </section>
  )
}
