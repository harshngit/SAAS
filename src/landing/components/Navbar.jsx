import { useEffect, useState } from 'react'
import Icon, { LogoMark } from './Icon'
import { Button } from './ui'
import { motion, useScroll, useSpring } from 'framer-motion'
import { nav, APP_URL, SIGNUP_URL } from '../data/content'

export function Logo({ light = false }) {
  return (
    <a href="#" className="flex flex-col items-center leading-none" aria-label="Beas Suite home">
      <LogoMark className="h-9 w-auto" />
      <span className={`mt-0.5 text-[13px] font-extrabold tracking-wide ${light ? 'text-white' : 'text-navy'}`}>
        BEAS <span className={`font-medium ${light ? 'text-slate-300' : 'text-muted'}`}>Suite</span>
      </span>
    </a>
  )
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const { scrollYProgress } = useScroll()
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 25 })
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10)
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  return (
    <header className={`sticky top-0 z-50 border-b bg-white/85 backdrop-blur-lg transition ${scrolled ? 'border-line shadow-[0_6px_20px_-14px_rgba(0,0,0,.2)]' : 'border-transparent'}`}>
      <div className="container-x flex h-[76px] items-center justify-between">
        <Logo />
        <nav className="hidden gap-8 text-[15px] font-semibold text-slate-700 lg:flex">
          {nav.map((n) => <a key={n.href} href={n.href} className="transition hover:text-brand">{n.label}</a>)}
        </nav>
        <div className="flex items-center gap-3">
          <Button href={APP_URL} variant="ghost" className="hidden !px-5 !py-2.5 text-[15px] lg:inline-flex">Website Link</Button>
          <Button href={SIGNUP_URL} variant="navy" className="!px-5 !py-2.5 text-[15px]">Start for Free</Button>
          <button onClick={() => setOpen(!open)} className="rounded-lg p-1.5 text-navy lg:hidden" aria-label="Menu">
            <Icon name={open ? 'close' : 'menu'} className="h-6 w-6" />
          </button>
        </div>
      </div>
      <motion.div style={{ scaleX: bar }} className="absolute inset-x-0 bottom-0 h-[3px] origin-left theme-line" />
      {open && (
        <div className="flex flex-col border-t border-line bg-white px-[4%] pb-5 pt-2 lg:hidden">
          {[...nav, { label: 'Website Link', href: APP_URL }].map((n) => (
            <a key={n.label} href={n.href} onClick={() => setOpen(false)} className="border-b border-slate-100 px-1.5 py-3 font-semibold">{n.label}</a>
          ))}
        </div>
      )}
    </header>
  )
}
