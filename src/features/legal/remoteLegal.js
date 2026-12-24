import { useEffect, useState } from 'react'
import { fetchPublicLegalPage } from '../../api/legalPages'

// Helpers for the Help & Legal pages that can be edited by a Super Admin (see RemoteLegalPage.jsx).

export const FAQ_SLUG = 'help-faq'

export function formatLegalDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function lastUpdatedText(page) {
  const date = formatLegalDate(page?.updatedAt)
  return date ? `Last updated: ${date}` : ''
}

// 'loading' -> 'remote' (page = the backend text) | 'builtin' (show the built-in text)
export function useRemoteLegalPage(slug) {
  const [state, setState] = useState({ slug, status: 'loading', page: null })

  useEffect(() => {
    const controller = new AbortController()
    fetchPublicLegalPage(slug, { signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return
      setState({ slug, status: page ? 'remote' : 'builtin', page })
    })
    return () => controller.abort()
  }, [slug])

  // A slug change shows loading again until the new answer arrives.
  return state.slug === slug ? state : { slug, status: 'loading', page: null }
}
