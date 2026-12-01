import { useEffect } from 'react'
import { getCurrentProfile } from '../api/auth'
import { setPermissionDeniedHandler } from '../api/planErrorEvents'
import { useAuthStore } from '../store/authStore'

const DENIAL_REFRESH_GAP_MS = 15000

// Keeps the signed-in user's role, permissions and status current. The cached profile only paints the first
// screen: /auth/me is re-read when the app starts, and once more when the server refuses something for lack
// of permission (the usual sign that an Admin changed the role). Never on a timer; the backend still
// enforces every request on its own.
export default function useSessionSync() {
  useEffect(() => {
    if (useAuthStore.getState().currentUser) getCurrentProfile()

    let lastRefresh = 0
    setPermissionDeniedHandler(() => {
      if (!useAuthStore.getState().currentUser) return
      const now = Date.now()
      if (now - lastRefresh < DENIAL_REFRESH_GAP_MS) return
      lastRefresh = now
      getCurrentProfile({ force: true })
    })
    return () => setPermissionDeniedHandler(null)
  }, [])
}
