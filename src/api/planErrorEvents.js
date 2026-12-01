// Module-level hooks for the two backend plan errors that should react GLOBALLY, whichever screen's request
// triggered them (same handler pattern as components/ui/toastContext.js and storageLimitContext.js):
//   - 403 PLAN_FEATURE_NOT_AVAILABLE  -> the page was open on stale entitlements; refresh them so the normal
//     "Feature Not Available" experience shows instead of an empty list.
//   - 403 "Your trial has expired..." -> the organization is locked; tell the user clearly and point to Plans.
// Kept free of imports from ./client and ./entitlements so the axios interceptor can use it without a cycle.
let featureBlockedHandler = null
let orgLockedHandler = null

export function setPlanFeatureBlockedHandler(handler) {
  featureBlockedHandler = handler
}

export function setOrgLockedHandler(handler) {
  orgLockedHandler = handler
}

export function isOrgLockedDetail(detail) {
  return typeof detail === 'string' && /^your trial has expired/i.test(detail.trim())
}

export function notifyPlanError(error) {
  if (error?.response?.status !== 403) return
  const detail = error.response?.data?.detail
  if (detail && typeof detail === 'object' && detail.code === 'PLAN_FEATURE_NOT_AVAILABLE') {
    featureBlockedHandler?.({ feature: detail.feature || null, message: detail.message || '' })
  } else if (isOrgLockedDetail(detail)) {
    orgLockedHandler?.({ message: detail })
  }
}
