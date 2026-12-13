import { useEffect, useState } from 'react'
import { useAuthStore } from '../store/authStore'
import { ROLES, resolveWorkspaceRole } from '../auth/roles'
import { getCompanyOptions } from '../api/companyOptions'

// One GET /organizations/settings/options per organization, shared by every form that asks.
// Returns the options object, or null while it loads / for non-Admin roles / when the call failed -
// callers then keep the dropdown lists they already have. A failed call is not remembered, so the next
// form that opens tries again.
const cache = { orgId: '', promise: null, value: null }

function loadOptions(orgId) {
  if (cache.orgId === orgId && cache.promise) return cache.promise
  cache.orgId = orgId
  cache.value = null
  cache.promise = getCompanyOptions().then((result) => {
    if (cache.orgId !== orgId) return null
    if (result.success) {
      cache.value = result.options
    } else {
      cache.orgId = ''
      cache.promise = null
    }
    return result.success ? result.options : null
  })
  return cache.promise
}

export function useCompanyOptions() {
  const currentUser = useAuthStore((state) => state.currentUser)
  const roleDetail = useAuthStore((state) => state.role)
  const orgId = currentUser?.orgId || currentUser?.organization_id || ''
  // state.role is the role object; the canonical role key comes from the same resolver the route guards use.
  const enabled = Boolean(orgId) && resolveWorkspaceRole({ role: roleDetail, currentUser }) === ROLES.ADMIN
  const [options, setOptions] = useState(() => (enabled && cache.orgId === orgId ? cache.value : null))

  useEffect(() => {
    if (!enabled) {
      setOptions(null)
      return undefined
    }
    let cancelled = false
    loadOptions(orgId).then((value) => {
      if (!cancelled) setOptions(value)
    })
    return () => { cancelled = true }
  }, [enabled, orgId])

  return enabled ? options : null
}
