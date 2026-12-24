import { motion } from 'framer-motion'
import Icon from './Icon'
import { Button, Eyebrow, GradText, PhoneFrame, Reveal, shotSrcSet } from './ui'
import { SIGNUP_URL } from '../data/content'

/* ---------- Laptop + phone mockup ---------- */
function Laptop() {
  return (
    <div className="relative w-full">
      {/* screen */}
      <div className="mx-auto w-[88%] rounded-t-[18px] border-[10px] border-b-[14px] border-navy bg-navy shadow-lift">
        <div className="aspect-[16/10] overflow-hidden rounded-[4px] bg-white">
          <img src="/screens/dashboard.webp" srcSet={shotSrcSet('/screens/dashboard.webp')} sizes="(min-width: 1024px) 560px, 88vw" alt="Beas Suite on desktop" loading="lazy" decoding="async" className="h-full w-full object-cover object-left-top" />
        </div>
      </div>
      {/* base */}
      <div className="relative mx-auto h-3.5 w-full rounded-b-[14px] bg-gradient-to-b from-slate-300 to-slate-400 shadow-[0_18px_30px_-12px_rgba(11,20,55,.45)]">
        <span className="absolute left-1/2 top-0 h-1.5 w-20 -translate-x-1/2 rounded-b-md bg-slate-500/60" />
      </div>
    </div>
  )
}

export default function Devices() {
  return (
    <section className="relative overflow-hidden py-12 lg:py-14">
      <div className="pointer-events-none absolute -right-40 top-10 -z-10 h-[420px] w-[420px] rounded-full bg-emerald-200/40 blur-3xl" />
      <div className="container-x grid items-center gap-14 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <Reveal><Eyebrow>Use it anywhere</Eyebrow></Reveal>
          <Reveal as="h2" delay={60} className="mt-4 text-3xl font-black tracking-tight text-navy sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Run your business <GradText>from anywhere</GradText>
          </Reveal>
          <Reveal as="p" delay={120} className="mt-4 max-w-lg text-lg text-muted">
            Whether you're at the shop, at home or on the move — your business stays with you on every device.
          </Reveal>
          <Reveal delay={180} className="mt-8 inline-flex max-w-full items-center gap-3.5 rounded-2xl border border-line bg-white px-4 py-3.5 shadow-card sm:gap-4 sm:px-5 sm:py-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Icon name="devices" className="h-6 w-6" /></span>
            <span className="min-w-0 text-base font-bold text-navy sm:text-lg">Available on <span className="hero-word-red">PC, Web, Android &amp; iOS</span></span>
          </Reveal>
          <Reveal delay={240} className="mt-8">
            <Button href={SIGNUP_URL} variant="navy" arrow>Sign up for free</Button>
          </Reveal>
        </div>

        <motion.div initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="relative pb-6 pr-10 sm:pr-16">
          <Laptop />
          <motion.div initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }} className="absolute bottom-0 right-0">
            <div className="animate-bob"><PhoneFrame src="/screens/mobile/dashboard.webp" alt="Dashboard screen in the Beas Suite mobile app" className="w-[130px] sm:w-[170px] lg:w-[190px]" /></div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
