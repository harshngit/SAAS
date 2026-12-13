import { useAuthStore } from '../store/authStore'
import { apiClient } from './client'

// GET /organizations/settings/options - the backend's dropdown lists (customer_types,
// customer_categories, product_types, purchase_types, payment_methods, ...). The endpoint is
// Admin-only on the backend, so this is only ever called for an Admin; every other role (and any
// failed call) simply keeps the lists the forms already carry. It never throws and never blocks a form.
export async function getCompanyOptions() {
  try {
    const accessToken = useAuthStore.getState().authTokens?.access_token
    const { data } = await apiClient.get('/organizations/settings/options', {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    })
    return { success: true, options: data && typeof data === 'object' ? data : {} }
  } catch (error) {
    return { success: false, options: {}, status: error?.response?.status || 0 }
  }
}
