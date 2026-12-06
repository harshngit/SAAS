// The Lead Source values the backend accepts (anything else is refused with a validation error).
export const LEAD_SOURCES = [
  'Website',
  'Website Enquiry',
  'Referral',
  'Social Media',
  'Google',
  'Advertisement',
  'Cold Call',
  'Walk-in',
  'Exhibition',
  'Email Campaign',
  'Existing Customer',
  'Other',
]

export const LEAD_SOURCE_OPTIONS = LEAD_SOURCES.map((value) => ({ value, label: value }))

export const isAllowedLeadSource = (value) => LEAD_SOURCES.some((source) => source.toLowerCase() === String(value ?? '').trim().toLowerCase())

// The options for a Lead Source dropdown showing `current`. An older value that is not allowed any more (for example
// "Phone Call") is listed with "(legacy)" so it is still displayed; it is never offered to anyone else.
export function leadSourceOptionsFor(current) {
  const value = String(current ?? '').trim()
  if (!value || isAllowedLeadSource(value)) return LEAD_SOURCE_OPTIONS
  return [{ value: current, label: `${value} (legacy)` }, ...LEAD_SOURCE_OPTIONS]
}

// The backend's refusal of a lead source, in plain words.
export const LEAD_SOURCE_ERROR = `Lead Source is not an allowed value. Choose one of: ${LEAD_SOURCES.join(', ')}.`
