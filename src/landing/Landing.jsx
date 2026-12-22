import { useEffect } from 'react'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import Why from './components/Why'
import Devices from './components/Devices'
import MobileApp from './components/MobileApp'
import {
  Strip, Stats, DayTimeline, Flow, AllModules, Tour, Smarts, Roles,
  Industries, Compare, FAQ, CTA,
} from './components/Sections'
import Footer from './components/Footer'
import './landing.css'

// The landing page lives inside the CRM app at "/" (lazy loaded - see routes/AppRoutes.jsx).
// Everything it needs from the document (<title>, fonts, favicon, page background) is added when
// this page opens and removed again when it closes, so no CRM page is ever affected.
const TITLE = 'Beas Suite – CRM, ERP, Billing & GST Software for Growing Businesses'

function addToHead(tag, attrs) {
  const el = document.createElement(tag)
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v))
  el.setAttribute('data-landing', '')
  document.head.appendChild(el)
  return el
}

function useLandingDocument() {
  useEffect(() => {
    const previousTitle = document.title
    document.title = TITLE

    // The CRM's own favicon is replaced by the landing page's while this page is open.
    const crmIcons = Array.from(document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]'))
    crmIcons.forEach((el) => { el.disabled = true })

    const added = [
      addToHead('meta', { name: 'theme-color', content: '#047857' }),
      addToHead('link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon.png' }),
      addToHead('link', { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' }),
      addToHead('link', { rel: 'apple-touch-icon', href: '/icon-192.png' }),
      addToHead('link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }),
      addToHead('link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }),
      addToHead('link', {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;500;600;700;800;900&display=swap',
      }),
    ]

    // Page-level styles that must sit on <html>/<body> (smooth anchor scroll, no sideways scroll,
    // white background) - applied through a class that only exists while this page is open.
    document.documentElement.classList.add('beas-landing-html')
    document.body.classList.add('beas-landing-body')

    // A link such as /#faq opened directly: the section did not exist yet when the browser first
    // tried to jump to it (this page loads lazily), so jump now.
    if (window.location.hash) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)))
      if (target) requestAnimationFrame(() => target.scrollIntoView())
    }

    return () => {
      document.title = previousTitle
      added.forEach((el) => el.remove())
      crmIcons.forEach((el) => { el.disabled = false })
      document.documentElement.classList.remove('beas-landing-html')
      document.body.classList.remove('beas-landing-body')
    }
  }, [])
}

export default function Landing() {
  useLandingDocument()
  return (
    <div className="beas-landing">
      <Navbar />
      {/* A <div role="main"> instead of <main>: the CRM's global stylesheet restyles every table inside a
          <main> element, which would change the landing page's comparison table. */}
      <div role="main">
        <Hero />
        <Strip />
        <Stats />
        <Devices />
        <Why />
        <DayTimeline />
        <Flow />
        <AllModules />
        <Tour />
        <MobileApp />
        <Smarts />
        <Roles />
        <Industries />
        <Compare />
        <FAQ />
        <CTA />
      </div>
      <Footer />
    </div>
  )
}
