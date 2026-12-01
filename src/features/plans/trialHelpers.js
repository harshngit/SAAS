// One source for "how far through the free trial is this organization", used by the trial popup and
// the Plans page so they can never disagree.
//
// The backend sends `trial_days_left` and `trial_ends_at` (plus `created_at`, the moment the trial
// started) but no "total trial days" field, so the total is derived from the organization's own
// dates - never a hardcoded 14. An explicit `trial_total_days` wins if the API ever adds one. If
// nothing can be derived the progress is not guessed: `totalDays`/`percent` come back null and the
// UI shows just the days left.
const DAY_MS = 24 * 60 * 60 * 1000

export function getTrialInfo(organization) {
  const daysLeft = organization?.trial_days_left ?? organization?.trialDaysLeft
  const explicitTotal = Number(organization?.trial_total_days ?? organization?.trialTotalDays)

  let totalDays = Number.isFinite(explicitTotal) && explicitTotal > 0 ? Math.round(explicitTotal) : null

  if (totalDays === null) {
    const start = new Date(organization?.created_at ?? organization?.createdAt ?? '').getTime()
    const end = new Date(organization?.trial_ends_at ?? organization?.trialEndsAt ?? '').getTime()
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      totalDays = Math.max(1, Math.round((end - start) / DAY_MS))
    }
  }

  if (typeof daysLeft !== 'number') return { daysLeft: null, totalDays, percent: null }

  // A trial can't have more days left than its total (e.g. dates were extended after signup).
  if (totalDays !== null && daysLeft > totalDays) totalDays = daysLeft

  const percent = totalDays
    ? Math.min(100, Math.max(0, Math.round(((totalDays - daysLeft) / totalDays) * 100)))
    : null

  return { daysLeft, totalDays, percent }
}

export function formatTrialDaysLeft(daysLeft) {
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`
}
