// Readable wording for the validation failures a user can actually trigger on the staff and role forms.
// Anything not listed here keeps the caller's existing formatting.
const FIELD_LABELS = {
  first_name: 'First name',
  last_name: 'Last name',
  display_name: 'Display name',
  name: 'Name',
  designation: 'Designation',
  username: 'Username',
  mobile_number: 'Mobile number',
}

function friendlyIssue(issue, labels) {
  const field = Array.isArray(issue?.loc) ? String(issue.loc[issue.loc.length - 1]) : ''
  if (field === 'official_email') return 'Enter a valid email address.'
  if (field === 'personal_email') return 'Enter a valid personal email address.'

  const label = labels[field] || FIELD_LABELS[field]
  if (!label) return null
  if (issue.type === 'string_too_long' && issue.ctx?.max_length) return `${label} can be at most ${issue.ctx.max_length} characters.`
  if (issue.type === 'string_too_short' && issue.ctx?.min_length) {
    return issue.ctx.min_length > 1 ? `${label} must be at least ${issue.ctx.min_length} characters.` : `${label} is required.`
  }
  return null
}

// `detail` is a FastAPI 422 list. Returns a readable string only when EVERY issue is a known one,
// otherwise null so the caller falls back to its normal message.
export function friendlyValidationMessage(detail, labels = {}) {
  if (!Array.isArray(detail) || detail.length === 0) return null
  const messages = detail.map((issue) => friendlyIssue(issue, labels))
  return messages.every(Boolean) ? [...new Set(messages)].join(' ') : null
}
