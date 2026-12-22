import { useState } from 'react'
import { motion } from 'framer-motion'
import Icon from './Icon'

// Fade-up when the element scrolls into view
export function Reveal({ as = 'div', className = '', delay = 0, y = 28, children, ...rest }) {
  const M = motion[as] || motion.div
  return (
    <M initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.7, delay: delay / 1000, ease: [0.22, 1, 0.36, 1] }} className={className} {...rest}>
      {children}
    </M>
  )
}

// Children appear one after another
export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
}
export const item = {
  hidden: { opacity: 0, y: 24, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
}
export function Stagger({ className = '', children }) {
  return (
    <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.12 }} className={className}>
      {children}
    </motion.div>
  )
}
export function StaggerItem({ className = '', children, ...rest }) {
  return <motion.div variants={item} className={className} {...rest}>{children}</motion.div>
}

export function Eyebrow({ children, dark = false }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-[.08em] ${dark ? 'bg-emerald-400/15 text-emerald-300' : 'bg-brand-soft text-brand'}`}>
      {children}
    </span>
  )
}

export function GradText({ children }) {
  return <span className="theme-text">{children}</span>
}

export function SectionHead({ eyebrow, title, text, dark = false }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <Reveal><Eyebrow dark={dark}>{eyebrow}</Eyebrow></Reveal>
      <Reveal as="h2" delay={60} className={`mt-4 text-3xl font-black tracking-tight sm:text-4xl lg:text-[44px] lg:leading-[1.15] ${dark ? 'text-white' : 'text-navy'}`}>{title}</Reveal>
      {text && <Reveal as="p" delay={120} className={`mx-auto mt-4 max-w-2xl text-lg ${dark ? 'text-slate-300' : 'text-muted'}`}>{text}</Reveal>}
    </div>
  )
}

const btnStyles = {
  navy: 'bg-navy text-white shadow-[0_10px_24px_-10px_rgba(11,20,55,.6)] hover:bg-brand',
  brand: 'bg-gradient-to-br from-brand to-brand-light text-white shadow-[0_10px_24px_-8px_rgba(4,120,87,.6)] hover:shadow-[0_16px_30px_-8px_rgba(4,120,87,.7)]',
  ghost: 'border-2 border-line bg-white text-navy hover:border-brand hover:text-brand',
  white: 'bg-white text-navy',
  outline: 'border-2 border-white/60 text-white hover:bg-white/10',
}

// A link when given href, a real button when given only onClick
export function Button({ href, variant = 'navy', arrow = false, className = '', children, ...rest }) {
  const El = href ? 'a' : 'button'
  return (
    <El {...(href ? { href } : { type: 'button' })} {...rest}
      className={`group/btn relative inline-flex items-center justify-center gap-2.5 overflow-hidden whitespace-nowrap rounded-full px-6 py-3.5 text-base font-bold transition duration-200 hover:-translate-y-0.5 ${btnStyles[variant]} ${className}`}>
      <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover/btn:translate-x-full" />
      <span className="relative">{children}</span>
      {arrow && <Icon name="arrow" className="relative h-[18px] w-[18px] transition-transform group-hover/btn:translate-x-1" strokeWidth={2.4} />}
    </El>
  )
}

export function Tag({ tone = 'green', children }) {
  const t = {
    green: 'bg-green-100 text-green-700', orange: 'bg-amber-100 text-amber-700', blue: 'bg-blue-100 text-blue-700',
    pink: 'bg-pink-100 text-pink-700', violet: 'bg-violet-100 text-violet-700',
  }[tone]
  return <span className={`w-max rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${t}`}>{children}</span>
}

// Sharp, pre-resized copies of the screenshots (made with a high-quality resize).
// The browser picks the smallest one that still fills the box, so text stays crisp.
export function shotSrcSet(src) {
  if (!src || !src.startsWith('/screens/') || !src.endsWith('.webp')) return undefined
  const base = src.slice(0, -5)
  const mobile = src.includes('/screens/mobile/')
  const sizes = mobile ? [360, 640] : [800, 1200]
  return [...sizes.map((w) => `${base}-${w}.webp ${w}w`), `${src} ${mobile ? 1080 : 1900}w`].join(', ')
}

// Phone frame around a mobile screenshot (screens are ~1080x2220)
export function PhoneFrame({ src, alt, className = '', eager = false, sizes = '320px' }) {
  return (
    <div className={`relative rounded-[2.2rem] bg-navy p-[7px] shadow-[0_40px_70px_-25px_rgba(11,20,55,.55)] ring-1 ring-slate-900/10 ${className}`}>
      <span className="absolute -left-[3px] top-[18%] h-10 w-[3px] rounded-l bg-navy-2" />
      <span className="absolute -left-[3px] top-[28%] h-14 w-[3px] rounded-l bg-navy-2" />
      <span className="absolute -right-[3px] top-[22%] h-16 w-[3px] rounded-r bg-navy-2" />
      <div className="relative aspect-[1080/2220] overflow-hidden rounded-[1.8rem] bg-white">
        <img src={src} srcSet={shotSrcSet(src)} sizes={sizes} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable="false" className="h-full w-full select-none object-cover object-top" />
      </div>
    </div>
  )
}

// Browser window frame around a screenshot
export function BrowserFrame({ src, alt, url = 'beassuite.com/admin', className = '', sizes = '(min-width: 1280px) 1150px, 94vw', eager = false, children }) {
  const [failed, setFailed] = useState(null)
  const broken = src && failed === src
  return (
    <div className={`overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-lift ${className}`}>
      <div className={`flex items-center gap-1.5 border-b border-line bg-slate-50 px-3.5 ${url ? 'py-2.5' : 'py-2'}`}>
        <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        {url && (
          <div className="ml-3 flex flex-1 items-center gap-1.5 truncate rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] text-muted">
            <svg viewBox="0 0 24 24" className="h-3 w-3 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.4"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
            {url}
          </div>
        )}
      </div>
      {broken ? (
        <div className="grid aspect-[16/9] place-items-center bg-slate-50 text-center">
          <div><Icon name="dashboard" className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-400">{alt} screen coming soon</p></div>
        </div>
      ) : src ? <img src={src} srcSet={shotSrcSet(src)} sizes={sizes} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(src)} className="block w-full" /> : children}
    </div>
  )
}
