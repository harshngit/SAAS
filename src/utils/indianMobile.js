// Staff mobile numbers drive OTP login and the one-number-one-account rule, so they must be real
// Indian mobiles: 10 digits starting 6-9, optionally written with +91 / 91 / 0 and spaces, hyphens
// or brackets. Same accepted spellings as the backend; the backend stays the final authority.
export const INDIAN_MOBILE_ERROR = 'Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9).'

// Returns "+91XXXXXXXXXX", or null when the value is not a valid Indian mobile.
export function normalizeIndianMobile(value) {
  const text = String(value ?? '').replace(/[()]/g, '').trim()
  if (!/^\+?[0-9\s-]+$/.test(text)) return null

  let digits = text.replace(/\D/g, '')
  if (text.startsWith('+')) {
    if (digits.length !== 12 || !digits.startsWith('91')) return null
    digits = digits.slice(2)
  } else if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2)
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1)
  }

  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null
}
