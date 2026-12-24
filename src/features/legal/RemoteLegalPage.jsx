import { FAQ_SLUG, lastUpdatedText, useRemoteLegalPage } from './remoteLegal'
import LegalPageLayout from './LegalPageLayout'
import LegalSection from './LegalSection'
import FaqSection from './FaqSection'
import { LEGAL_PAGES } from './legalNav'

// The six Help & Legal pages can have their text edited by a Super Admin (Super Admin > Legal Pages).
// A page asks the backend for its text first; if the backend has none for it, or anything at all goes
// wrong (404, any other status, offline, slower than 5 s, a reply in the wrong shape), the page shows the
// text that is built into the app, exactly as before. A visitor never sees an empty page or an error.

// Plain text only: every string is rendered as a React text node, never as HTML.
// FAQ: heading = the question, points = the lines of the answer.
export function LegalContentView({ content, faq = false }) {
  const sections = content?.sections || []
  if (faq) {
    return (
      <FaqSection
        items={sections.map((section) => ({ question: section.heading, answer: section.points }))}
      />
    )
  }
  return (
    <>
      {sections.map((section, index) => (
        <LegalSection key={index} title={section.heading}>
          {section.points.map((point, pointIndex) => (
            <p key={pointIndex}>{point}</p>
          ))}
        </LegalSection>
      ))}
    </>
  )
}

export function LegalLoadingPlaceholder() {
  return (
    <div className="space-y-5" role="status" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((row) => (
        <div key={row} className="space-y-2">
          <div className="h-4 w-1/3 animate-pulse rounded bg-neutral-100" />
          <div className="h-3 w-full animate-pulse rounded bg-neutral-100" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-neutral-100" />
        </div>
      ))}
    </div>
  )
}

// Wraps a page's built-in content. `children` is the whole built-in page and is rendered untouched
// whenever the backend has nothing usable.
export default function RemoteLegalGate({ slug, embedded = false, children }) {
  const { status, page } = useRemoteLegalPage(slug)

  if (status === 'builtin') return children

  const known = LEGAL_PAGES.find((entry) => entry.slug === slug)
  if (status === 'loading') {
    return (
      <LegalPageLayout title={known?.label || ''} embedded={embedded}>
        <LegalLoadingPlaceholder />
      </LegalPageLayout>
    )
  }

  return (
    <LegalPageLayout title={page.title} description={lastUpdatedText(page)} embedded={embedded}>
      <LegalContentView content={page.content} faq={slug === FAQ_SLUG} />
    </LegalPageLayout>
  )
}
