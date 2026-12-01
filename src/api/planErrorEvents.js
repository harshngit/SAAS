// Module-level hooks for the backend 403s that should react GLOBALLY, whichever screen's request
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

// Called when the server refuses an action for lack of permission - the cached role may be out of date.
let permissionDeniedHandler = null

export function setPermissionDeniedHandler(handler) {
  permissionDeniedHandler = handler
}

function isPermissionDeniedDetail(detail) {
  return typeof detail === 'string' && /^(you do not have permission|you don't have permission)/i.test(detail.trim())
}

// "Feature 'Leads' (crm.leads) is not available..." -> "Feature 'Leads' is not available..."
const withoutEntitlementKey = (message) => String(message || '').replace(/\s*\([a-z_]+(\.[a-z_]+)+\)/g, '')

export function isOrgLockedDetail(detail) {
  return typeof detail === 'string' && /^your trial has expired/i.test(detail.trim())
}

export function notifyPlanError(error) {
  if (error?.response?.status !== 403) return
  const detail = error.response?.data?.detail
  if (detail && typeof detail === 'object' && detail.code === 'PLAN_FEATURE_NOT_AVAILABLE') {
    // Cleaned here, before any screen formats the error, so no toast or banner can show the internal key.
    if (detail.message) detail.message = withoutEntitlementKey(detail.message)
    featureBlockedHandler?.({ feature: detail.feature || null, message: detail.message || '' })
  } else if (isOrgLockedDetail(detail)) {
    orgLockedHandler?.({ message: detail })
  } else if (isPermissionDeniedDetail(detail)) {
    permissionDeniedHandler?.()
  }
}
