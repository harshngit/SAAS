// Helpers for dropdowns whose values can also come from GET /organizations/settings/options.
// The list a form already carries is always kept as is, in its order; backend values the form does
// not have yet are appended after it. So a failed or empty backend call changes nothing.

const sameValue = (value) => String(value ?? '').trim().toLowerCase()

export function mergeOptions(existing, backendValues, toOption) {
  if (!Array.isArray(backendValues) || backendValues.length === 0) return existing
  const seen = new Set(existing.map((option) => sameValue(option.value)))
  const extra = []
  for (const raw of backendValues) {
    const option = toOption(raw)
    if (!option || !String(option.value ?? '').trim()) continue
    const key = sameValue(option.value)
    if (seen.has(key)) continue
    seen.add(key)
    extra.push(option)
  }
  return extra.length ? [...existing, ...extra] : existing
}

// "walk-in customer" -> "Walk-in Customer": capitalise each space-separated word, keep the rest as is.
export function titleCaseLabel(value) {
  return String(value ?? '')
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ')
}

// A backend string that is both the stored value and the label ("Purchase Requisition").
export const plainOption = (value) => {
  const text = String(value ?? '').trim()
  return text ? { value: text, label: text } : null
}

// A lowercase stored value with a title-cased label ("retail customer" -> Retail Customer).
export const lowercaseValueOption = (value) => {
  const text = String(value ?? '').trim()
  return text ? { value: text.toLowerCase(), label: titleCaseLabel(text) } : null
}
