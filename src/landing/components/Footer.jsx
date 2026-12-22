import { useEffect, useState } from 'react'
import Icon from './Icon'
import { Logo } from './Navbar'
import { footerCols } from '../data/content'

export default function Footer() {
  const [showTop, setShowTop] = useState(false)
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 600)
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  return (
    <>
      <footer className="mt-24 bg-navy pb-8 pt-16 text-slate-300">
        <div className="container-x">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-3 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
            <div className="col-span-2 md:col-span-3 lg:col-span-1">
              <div className="w-max"><Logo light /></div>
              <p className="mt-4 max-w-xs text-[14.5px]">CRM, ERP, billing, finance and staff management in one simple app.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {['🇮🇳 Made in India', 'GST Ready', 'Cloud Based'].map((b) => <span key={b} className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-slate-200">{b}</span>)}
              </div>
            </div>
            {footerCols.map((c) => (
              <div key={c.title}>
                <h5 className="mb-4 text-[15px] font-extrabold text-white">{c.title}</h5>
                <ul className="grid gap-2.5 text-[14.5px]">
                  {c.links.map(([l, h]) => <li key={l}><a href={h} className="transition hover:text-white">{l}</a></li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-6 text-sm">
            <span>© {new Date().getFullYear()} Beas Suite. All rights reserved.</span>
            <span className="flex items-center gap-1.5">Made with <Icon name="heart" className="h-4 w-4 text-rose-500" /> for Indian businesses</span>
          </div>
        </div>
      </footer>
      <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"
        className={`fixed bottom-5 right-5 z-40 grid h-12 w-12 place-items-center rounded-full bg-navy text-white shadow-card transition hover:bg-brand ${showTop ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        <Icon name="up" className="h-5 w-5" strokeWidth={2.4} />
      </button>
    </>
  )
}
