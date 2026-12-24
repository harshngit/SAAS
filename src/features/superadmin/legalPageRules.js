// Limits and text rules for the Help & Legal pages, as set by the backend (FRONTEND_NEW_ENDPOINTS.md).
// The server is the final judge (422 legal_content_invalid); these only give the editor live counters
// and early warnings.
export const LEGAL_LIMITS = {
  title: 200,
  sections: 50,
  pointsPerSection: 100,
  point: 2000,
  heading: 300,
  note: 500,
}

// <b>, </p>, <br/>, <!-- ... - a plain "<" or ">" in a sentence (for example "< 5 users") is fine.
const HTML_PATTERN = /<\/?[A-Za-z][^>]*>|<!--/
export function containsHtml(text) {
  return HTML_PATTERN.test(text || '')
}

// Control characters (including line breaks and tabs) are not allowed in any string.
// eslint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/g
export function stripControlCharacters(text) {
  return String(text ?? '').replace(/\t/g, ' ').replace(CONTROL_PATTERN, '')
}

// Text pasted into a single point may hold line breaks: each line becomes its own point.
// before/after = the text left and right of the cursor (or selection) in the point being pasted into.
// Returns the list of points that should replace that one point (empty lines dropped, tabs -> a space).
export function splitPastedLines(pasted, before = '', after = '') {
  const lines = String(pasted ?? '')
    .split(/\r\n|\r|\n/)
    .map((line) => stripControlCharacters(line))
  if (lines.length === 1) return [stripControlCharacters(before) + lines[0] + stripControlCharacters(after)]
  lines[0] = stripControlCharacters(before) + lines[0]
  lines[lines.length - 1] = lines[lines.length - 1] + stripControlCharacters(after)
  return lines.filter((line) => line.trim() !== '')
}

let nextKey = 1
export const makeKey = () => `k${nextKey++}`

export const emptySection = () => ({ key: makeKey(), heading: '', points: [{ key: makeKey(), text: '' }] })

// API content -> editable draft (every section/point gets a stable key for React).
export function contentToDraft(content) {
  return (content?.sections || []).map((section) => ({
    key: makeKey(),
    heading: section.heading || '',
    points: (section.points || []).map((text) => ({ key: makeKey(), text })),
  }))
}

// Editable draft -> the exact body the API expects (only sections/heading/points, server trims anyway).
export function draftToContent(sections) {
  return {
    sections: sections.map((section) => ({
      heading: section.heading.trim(),
      points: section.points.map((point) => point.text.trim()),
    })),
  }
}

// For "has anything changed" - keys are not part of the content.
export function draftSignature(title, sections) {
  return JSON.stringify({ title: title.trim(), content: draftToContent(sections) })
}

// All problems the server would refuse, in plain words. `htmlWarnings` are listed separately because the
// editor only warns about them.
export function validateDraft({ title, sections, note }) {
  const errors = []
  const warnings = []
  if (!title.trim()) errors.push('Title is required.')
  if (title.length > LEGAL_LIMITS.title) errors.push(`Title is over ${LEGAL_LIMITS.title} characters.`)
  if (containsHtml(title)) warnings.push('The title looks like it contains HTML tags. Only plain text is allowed.')
  if (sections.length < 1) errors.push('Add at least 1 section.')
  if (sections.length > LEGAL_LIMITS.sections) errors.push(`A page can have at most ${LEGAL_LIMITS.sections} sections.`)
  if (note.length > LEGAL_LIMITS.note) errors.push(`The note is over ${LEGAL_LIMITS.note} characters.`)

  sections.forEach((section, sectionIndex) => {
    const where = `Section ${sectionIndex + 1}`
    if (section.heading.length > LEGAL_LIMITS.heading) errors.push(`${where}: the heading is over ${LEGAL_LIMITS.heading} characters.`)
    if (containsHtml(section.heading)) warnings.push(`${where}: the heading looks like it contains HTML tags. Only plain text is allowed.`)
    if (section.points.length < 1) errors.push(`${where}: add at least 1 point.`)
    if (section.points.length > LEGAL_LIMITS.pointsPerSection) errors.push(`${where}: at most ${LEGAL_LIMITS.pointsPerSection} points.`)
    section.points.forEach((point, pointIndex) => {
      const pointWhere = `${where}, point ${pointIndex + 1}`
      if (!point.text.trim()) errors.push(`${pointWhere}: a point cannot be empty.`)
      if (point.text.length > LEGAL_LIMITS.point) errors.push(`${pointWhere}: over ${LEGAL_LIMITS.point} characters.`)
      if (containsHtml(point.text)) warnings.push(`${pointWhere}: looks like it contains HTML tags. Only plain text is allowed.`)
    })
  })
  return { errors, warnings }
}
