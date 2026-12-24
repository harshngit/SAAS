// Single source of truth for the Help & Legal page set - used by LegalPageLayout's own nav,
// the "/legal" index page, and Topbar.jsx's profile dropdown, so all three always list the same
// pages in the same order. `slug` is the id the backend knows the page by (GET /public/legal-pages/{slug}).
export const LEGAL_PAGES = [
  { slug: 'help-faq', path: '/help', label: 'Help & FAQ' },
  { slug: 'privacy-policy', path: '/privacy', label: 'Privacy Policy' },
  { slug: 'terms-of-service', path: '/terms', label: 'Terms of Service' },
  { slug: 'subscription-refund-policy', path: '/refund-policy', label: 'Subscription, Cancellation & Refund Policy' },
  { slug: 'acceptable-use-policy', path: '/acceptable-use', label: 'Acceptable Use Policy' },
  { slug: 'contact-support', path: '/support', label: 'Contact & Support' },
]
