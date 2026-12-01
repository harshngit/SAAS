// Calendar-date business fields (date of joining / birth / exit) are dates, not moments in time:
// the day the user picked is the day that is stored, shown and sent back. Nothing here applies a
// timezone offset to such a value.

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/

const pad = (number) => String(number).padStart(2, '0')
const localDateString = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// Any backend/input value -> "YYYY-MM-DD" ('' when empty or unreadable). Safe to apply repeatedly.
export function toDateOnly(value) {
  if (!value) return ''
  const text = String(value).trim()
  if (DATE_ONLY.test(text)) return text

  const match = text.match(DATE_TIME)
  if (!match) return ''
  const [, datePart, hours, minutes, seconds = '00', zone = ''] = match

  // How a calendar date is stored today: midnight of that day.
  if (hours === '00' && minutes === '00' && seconds === '00') return datePart

  // Records written by the earlier version of this screen hold the browser's LOCAL midnight converted
  // to UTC (India: the previous day at 18:30Z). Recover the day that was actually picked.
  const parsed = new Date(text)
  if (!Number.isNaN(parsed.getTime()) && parsed.getHours() === 0 && parsed.getMinutes() === 0 && parsed.getSeconds() === 0) {
    return localDateString(parsed)
  }
  if (hours === '18' && minutes === '30' && seconds === '00' && (zone === '' || zone === 'Z' || zone === '+00:00')) {
    const next = new Date(`${datePart}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    return next.toISOString().slice(0, 10)
  }

  return datePart
}

// "YYYY-MM-DD" -> a Date at local midnight of that same day, for formatting and age/tenure maths
// (new Date('YYYY-MM-DD') would be read as UTC and can land on the previous day). null otherwise.
export function parseDateOnly(value) {
  const match = String(value ?? '').match(DATE_ONLY)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}
