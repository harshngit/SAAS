import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { CONTACT_EMAIL, industries } from '../data/content'

// Requests are emailed to CONTACT_EMAIL by FormSubmit (https://formsubmit.co), so no server is needed.
// The very first request sends an activation link to that inbox. It must be clicked once.
const ENDPOINT = `https://formsubmit.co/ajax/${CONTACT_EMAIL}`
const TIMEOUT = 15000

const field = 'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-navy placeholder:text-slate-400 focus:border-[#e11d48] focus:outline-none focus:ring-4 focus:ring-[#e11d48]/20'

function Field({ label, required, className = '', children }) {
  return (
    <label className={`block text-sm font-bold text-navy ${className}`}>
      {label} {required ? <span className="text-[#e75a2d]" aria-hidden="true">*</span> : <span className="font-semibold text-muted">(optional)</span>}
      {children}
    </label>
  )
}

// Same details as an email the visitor can send themselves if the form can't
function mailLink(d) {
  const body = Object.entries(d).filter(([k, v]) => v && !k.startsWith('_')).map(([k, v]) => `${k}: ${v}`).join('\n')
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Beas Suite demo request')}&body=${encodeURIComponent(body)}`
}

export default function DemoModal({ open, onClose }) {
  const dialog = useRef(null)
  const form = useRef(null)
  const heading = useRef(null)
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [fallback, setFallback] = useState('')

  useEffect(() => {
    if (!open) return
    const d = dialog.current
    const root = document.documentElement
    const gap = window.innerWidth - root.clientWidth
    d.showModal()
    root.style.overflow = 'hidden'
    root.style.paddingRight = `${gap}px`
    return () => {
      root.style.overflow = ''
      root.style.paddingRight = ''
      if (d.open) d.close()
    }
  }, [open])

  useEffect(() => { if (status === 'sent') heading.current?.focus() }, [status])

  const closed = () => {
    if (status !== 'sending') setStatus('idle')
    onClose()
  }

  const submit = async (e) => {
    e.preventDefault()
    if (status === 'sending') return
    const data = Object.fromEntries([...new FormData(form.current)].map(([k, v]) => [k, v.trim()]))
    setStatus('sending')
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), TIMEOUT)
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...data, _subject: `New demo request: ${data.name}`, _template: 'table' }),
        signal: stop.signal,
      })
      const out = await res.json()
      if (!res.ok || String(out.success) !== 'true') throw new Error(out.message || `HTTP ${res.status}`)
      form.current?.reset()
      setStatus('sent')
    } catch (err) {
      console.warn('Demo request was not sent:', err.message)
      setFallback(mailLink(data))
      setStatus('error')
    } finally {
      clearTimeout(timer)
    }
  }

  const sent = status === 'sent'
  const sending = status === 'sending'

  return (
    <dialog ref={dialog} onClose={closed} aria-labelledby="demo-title"
      onMouseDown={(e) => { if (e.target === dialog.current) dialog.current.close() }}
      className="demo-dialog m-auto max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[560px] overflow-y-auto overscroll-contain rounded-3xl bg-white p-0 text-left text-ink shadow-2xl">
      <div className="h-1.5 theme-line" />
      <div className="relative p-6 sm:p-8">
        <button type="button" onClick={() => dialog.current.close()} aria-label="Close"
          className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-slate-100 hover:text-navy">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        {sent && (
          <div className="py-8 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#e11d48]/10 text-[#e11d48]"><Icon name="check" className="h-8 w-8" strokeWidth={2.6} /></span>
            <h2 id="demo-title" ref={heading} tabIndex={-1} className="mt-5 text-2xl font-black text-navy outline-none">Thank you! Your request is sent.</h2>
            <p className="mx-auto mt-2 max-w-sm text-muted">Our team will contact you to set up your demo.</p>
            <button type="button" onClick={() => dialog.current.close()} className="mt-6 rounded-full bg-navy px-7 py-3 font-bold text-white transition hover:bg-navy-2">Done</button>
          </div>
        )}

        {/* Kept in the page while hidden, so closing by mistake doesn't lose what was typed */}
        <form ref={form} onSubmit={submit} className={sent ? 'hidden' : ''}>
          {!sent && <h2 id="demo-title" className="pr-10 text-2xl font-black text-navy sm:text-[28px]">Book a Free Demo</h2>}
          <p className="mt-1.5 text-muted">Tell us about your business and we'll show you Beas Suite.</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Your name" required><input name="name" required maxLength={80} autoComplete="name" pattern=".*\S.*" title="Please enter your name" className={field} /></Field>
            <Field label="Phone number" required><input name="phone" type="tel" required autoComplete="tel" pattern="[0-9+\s\(\)\-]{10,18}" title="Please enter a phone number with at least 10 digits" className={field} /></Field>
            <Field label="Email" required><input name="email" type="email" required maxLength={120} autoComplete="email" className={field} /></Field>
            <Field label="Company name"><input name="company" maxLength={120} autoComplete="organization" className={field} /></Field>
            <Field label="Type of business" className="sm:col-span-2">
              <select name="business" defaultValue="" className={field}>
                <option value="">Choose one</option>
                {industries.map((i) => <option key={i.title}>{i.title}</option>)}
                <option>Other</option>
              </select>
            </Field>
            <Field label="What would you like to see?" className="sm:col-span-2"><textarea name="message" rows={2} maxLength={1000} className={`${field} resize-y`} /></Field>
          </div>
          {/* Hidden trap for spam bots; people never see it */}
          <input name="_honey" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

          <div role="alert">
            {status === 'error' && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                We couldn't confirm your request was sent. Please try again, or <a href={fallback} className="underline">email it to us</a> instead.
              </p>
            )}
          </div>

          <button type="submit" disabled={sending}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-full theme-btn px-6 py-4 text-lg font-extrabold transition hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-70">
            {sending && <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/40 border-t-white" />}
            {sending ? 'Sending…' : 'Request my demo'}
          </button>
          <p className="mt-3 text-center text-[13px] text-muted">We'll use these details to contact you about your demo.</p>
        </form>
      </div>
    </dialog>
  )
}
