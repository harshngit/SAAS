// Whole-number stock quantities (adjustments, transfers). Nothing is rounded or rewritten for the person:
// a bad value stays in the box and gets a readable message, and no request is sent until it is fixed.
export const MAX_STOCK_QUANTITY = 1000000000

const SIGNED_WHOLE = /^-?\d+$/
const UNSIGNED_WHOLE = /^\d+$/

// Stock adjustment: positive adds, negative removes, zero is meaningless.
export function validateAdjustmentQuantity(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return 'Enter a quantity.'
  if (!SIGNED_WHOLE.test(text)) return 'Quantity must be a whole number, for example 5 or -3. Decimals are not allowed.'
  const value = Number(text)
  if (value === 0) return 'Quantity cannot be zero.'
  if (Math.abs(value) > MAX_STOCK_QUANTITY) return 'Quantity cannot be more than 1,000,000,000.'
  return ''
}

// Transfer: only a positive whole number, never more than what is available when that is known.
export function validateTransferQuantity(raw, available) {
  const text = String(raw ?? '').trim()
  if (!text) return ''
  if (text.startsWith('-')) return 'Transfer quantity cannot be negative.'
  if (!UNSIGNED_WHOLE.test(text)) return 'Transfer quantity must be a whole number. Decimals are not allowed.'
  const value = Number(text)
  if (value === 0) return 'Transfer quantity must be at least 1.'
  if (value > MAX_STOCK_QUANTITY) return 'Quantity cannot be more than 1,000,000,000.'
  if (Number.isFinite(available) && value > available) return `Transfer quantity cannot exceed the available ${available}.`
  return ''
}
