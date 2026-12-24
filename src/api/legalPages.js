// Help & Legal pages that can be edited by a Super Admin (backend: /public/legal-pages and
// /superadmin/legal-pages). Content is plain text only: { sections: [{ heading, points: [string] }] }.
//
// Two very different callers live here:
//  1. The PUBLIC pages (Help, Privacy, Terms, ...). They are reachable by visitors who are not signed in,
//     so they use a bare fetch() - no auth header and none of apiClient's interceptors (a 401/403 must
//     never log a visitor out or trigger a token refresh). Any failure just means "show the built-in
//     text", so these functions never throw and never return an error to show.
//  2. The Super Admin editor, which uses apiClient (it adds the bearer token) and returns readable
//     error messages.
import { apiClient, API_BASE_URL } from './client'

export const PUBLIC_LEGAL_TIMEOUT_MS = 5000

// ---- shape check (shared by the public pages and the editor) ----------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Returns { title, content: { sections: [{ heading, points }] }, version, updatedAt, updatedBy } or null
// when the response is not usable. A page with no sections is treated as unusable on purpose: the
// public page must never render empty.
export function parseLegalPage(data) {
  if (!isPlainObject(data)) return null
  if (typeof data.title !== 'string') return null
  const sections = data.content?.sections
  if (!Array.isArray(sections) || sections.length === 0) return null

  const cleanSections = []
  for (const section of sections) {
    if (!isPlainObject(section)) return null
    if (!Array.isArray(section.points) || section.points.some((point) => typeof point !== 'string')) return null
    if (section.heading !== undefined && section.heading !== null && typeof section.heading !== 'string') return null
    cleanSections.push({ heading: section.heading || '', points: section.points })
  }

  return {
    slug: typeof data.slug === 'string' ? data.slug : '',
    title: data.title,
    content: { sections: cleanSections },
    version: typeof data.version === 'number' ? data.version : null,
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
    updatedBy: data.updated_by ?? null,
  }
}

// ---- public (visitor) calls -------------------------------------------------------------------

async function plainGet(path, timeoutMs, signal) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onOuterAbort = () => controller.abort()
  signal?.addEventListener('abort', onOuterAbort)
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, status: response.status, data: null }
    return { ok: true, status: response.status, data: await response.json() }
  } catch {
    // network error, timeout, aborted, or a body that is not JSON
    return { ok: false, status: 0, data: null }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onOuterAbort)
  }
}

// -> the parsed page, or null for anything that is not a valid 200 (404 either code, other status,
// network error, timeout, invalid shape). Never throws.
export async function fetchPublicLegalPage(slug, { signal } = {}) {
  const result = await plainGet(`/public/legal-pages/${encodeURIComponent(slug)}`, PUBLIC_LEGAL_TIMEOUT_MS, signal)
  if (!result.ok) return null
  return parseLegalPage(result.data)
}

// -> { success, pages: [{ slug, title, version, updatedAt }] }. Used by the Super Admin list to tell
// which pages have been set up.
export async function fetchPublicLegalPageList({ signal } = {}) {
  const result = await plainGet('/public/legal-pages', PUBLIC_LEGAL_TIMEOUT_MS, signal)
  if (!result.ok || !Array.isArray(result.data)) {
    return { success: false, error: 'Could not load the list of set-up pages.' }
  }
  return {
    success: true,
    pages: result.data
      .filter((row) => isPlainObject(row) && typeof row.slug === 'string')
      .map((row) => ({
        slug: row.slug,
        title: typeof row.title === 'string' ? row.title : '',
        version: typeof row.version === 'number' ? row.version : null,
        updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
      })),
  }
}

// ---- Super Admin calls ------------------------------------------------------------------------

// FastAPI answers with { detail: "text" } | { detail: { code, message, current_version } } |
// { detail: [{ loc, msg }] }. Turns any of them into { code, message, currentVersion }.
export function readLegalError(error, fallback = 'Something went wrong. Please try again.') {
  const status = error?.response?.status || 0
  const detail = error?.response?.data?.detail
  let code = ''
  let message = ''
  let currentVersion = null

  if (typeof detail === 'string') {
    message = detail
  } else if (Array.isArray(detail)) {
    message = detail
      .map((item) => {
        if (typeof item === 'string') return item
        const field = Array.isArray(item?.loc) ? item.loc.filter((part) => part !== 'body').join('.') : ''
        return field && item?.msg ? `${field}: ${item.msg}` : item?.msg || ''
      })
      .filter(Boolean)
      .join('; ')
  } else if (isPlainObject(detail)) {
    code = typeof detail.code === 'string' ? detail.code : ''
    message = typeof detail.message === 'string' ? detail.message : ''
    currentVersion = typeof detail.current_version === 'number' ? detail.current_version : null
  }

  if (!message) {
    message = !error?.response ? 'Could not reach the server. Check your connection and try again.' : fallback
  }
  return { status, code, message, currentVersion }
}

function fail(error, fallback) {
  const info = readLegalError(error, fallback)
  return { success: false, error: info.message, status: info.status, code: info.code, currentVersion: info.currentVersion }
}

function normalizeVersionRow(row) {
  return {
    version: row.version,
    title: typeof row.title === 'string' ? row.title : '',
    content: parseLegalPage({ title: row.title, content: row.content })?.content || { sections: [] },
    editedBy: row.edited_by ?? null,
    editedAt: row.edited_at || null,
    note: row.note || '',
  }
}

// Page does not exist yet -> { success: false, notConfigured: true } so the editor can start empty.
export async function getSuperAdminLegalPage(slug) {
  try {
    const { data } = await apiClient.get(`/superadmin/legal-pages/${encodeURIComponent(slug)}`)
    const page = parseLegalPage(data)
    if (!page) return { success: false, error: 'The server sent a page in an unexpected format.' }
    return { success: true, page }
  } catch (error) {
    const result = fail(error, 'Unable to load this page. Please try again.')
    if (result.code === 'legal_page_not_configured') return { success: false, notConfigured: true, error: result.error }
    return result
  }
}

export async function saveSuperAdminLegalPage(slug, { title, content, expectedVersion, note }) {
  try {
    const body = { title, content }
    if (typeof expectedVersion === 'number') body.expected_version = expectedVersion
    if (note) body.note = note
    const { data } = await apiClient.put(`/superadmin/legal-pages/${encodeURIComponent(slug)}`, body)
    const page = parseLegalPage(data)
    if (!page) return { success: false, error: 'Saved, but the server sent a page in an unexpected format. Reload to see it.' }
    return { success: true, page }
  } catch (error) {
    const result = fail(error, 'Unable to save this page. Please try again.')
    return { ...result, conflict: result.status === 409 || result.code === 'legal_page_version_conflict' }
  }
}

export async function listSuperAdminLegalVersions(slug, limit = 50) {
  try {
    const { data } = await apiClient.get(`/superadmin/legal-pages/${encodeURIComponent(slug)}/versions`, { params: { limit } })
    const rows = Array.isArray(data) ? data : []
    return { success: true, versions: rows.filter((row) => isPlainObject(row) && typeof row.version === 'number').map(normalizeVersionRow) }
  } catch (error) {
    const result = fail(error, 'Unable to load the version history.')
    // A page that was never saved simply has no history.
    if (result.code === 'legal_page_not_configured') return { success: true, versions: [] }
    return result
  }
}

export async function restoreSuperAdminLegalVersion(slug, version) {
  try {
    const { data } = await apiClient.post(`/superadmin/legal-pages/${encodeURIComponent(slug)}/restore/${encodeURIComponent(version)}`)
    const page = parseLegalPage(data)
    if (!page) return { success: false, error: 'Restored, but the server sent a page in an unexpected format. Reload to see it.' }
    return { success: true, page }
  } catch (error) {
    return fail(error, 'Unable to restore this version. Please try again.')
  }
}
