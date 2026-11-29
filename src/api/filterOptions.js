import { useAuthStore } from '../store/authStore'
import { apiClient } from './client'

// Pickers for report filters. Each endpoint answers [{ id, name }] and is readable with Products, Reports, GST or
// Invoices > View, so the Accountant can use it (the full /categories, /brands and /users lists answer 403 there).
// Best effort: a filter whose options cannot be loaded stays empty.
async function listOptions(path) {
  try {
    const accessToken = useAuthStore.getState().authTokens?.access_token
    const { data } = await apiClient.get(path, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    })

    return { success: true, options: Array.isArray(data) ? data : [] }
  } catch {
    return { success: false, options: [] }
  }
}

export const listCategoryOptions = () => listOptions('/categories/options')

export const listBrandOptions = () => listOptions('/brands/options')

export const listUserOptions = () => listOptions('/users/options')
