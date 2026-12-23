import { useAuthStore } from '../store/authStore'
import { apiClient } from './client'
import { friendlyValidationMessage } from '../utils/validationMessages'

function formatApiError(errorData, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!errorData) {
    return fallbackMessage
  }

  if (typeof errorData === 'string') {
    return errorData
  }

  if (Array.isArray(errorData)) {
    const friendly = friendlyValidationMessage(errorData, { name: 'Role name' })
    if (friendly) return friendly
    return errorData.map((error) => formatApiError(error)).filter(Boolean).join(', ')
  }

  if (typeof errorData === 'object') {
    if (errorData.msg) {
      const field = Array.isArray(errorData.loc) ? errorData.loc.filter((part) => part !== 'body').join('.') : ''
      return field ? `${field}: ${errorData.msg}` : errorData.msg
    }

    if (errorData.message || errorData.error) {
      return formatApiError(errorData.message || errorData.error)
    }

    return Object.entries(errorData)
      .map(([field, value]) => `${field}: ${formatApiError(value)}`)
      .join(', ')
  }

  return String(errorData)
}

function authHeader() {
  const accessToken = useAuthStore.getState().authTokens?.access_token
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
}

function humanizeKey(key = '') {
  return key
    .toString()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function normalizeCatalogItem(item) {
  if (item && typeof item === 'object') {
    const key = item.key || item.value || item.id || item.code || item.name
    return { key, label: item.label || item.name || humanizeKey(key) }
  }

  return { key: item, label: humanizeKey(item) }
}

export async function getRolesCatalog() {
  try {
    const { data } = await apiClient.get('/roles/catalog', {
      headers: authHeader(),
    })

    const rawModules = data?.modules || []
    const rawActions = data?.actions || []

    return {
      success: true,
      modules: rawModules.map(normalizeCatalogItem),
      actions: rawActions.map(normalizeCatalogItem),
    }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load the roles catalog. Please try again.',
    )

    return { success: false, error: message, modules: [], actions: [] }
  }
}

export async function listRoles() {
  try {
    const { data } = await apiClient.get('/roles', {
      headers: authHeader(),
    })

    return { success: true, roles: Array.isArray(data) ? data : data?.roles || [] }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load roles. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function getRole(roleId) {
  try {
    const { data } = await apiClient.get(`/roles/${roleId}`, {
      headers: authHeader(),
    })

    return { success: true, role: data }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load role details. Please try again.',
    )

    return { success: false, error: message }
  }
}

// referenceRoleId: copy the permissions of an existing role of the firm once, at creation (POST /roles
// reference_role_id). Anything sent explicitly here (permissions, workspace, data scope) wins over the copy.
// Left out entirely when no reference is chosen. An unknown / other-firm id answers 400 and creates nothing.
export async function createRole({ name, workspace, description, dataScope, permissions, referenceRoleId }) {
  try {
    const requestBody = {
      name: name?.trim(),
    }
    if (permissions !== undefined) requestBody.permissions = permissions
    if (referenceRoleId) requestBody.reference_role_id = referenceRoleId
    if (workspace !== undefined) requestBody.workspace = workspace
    if (description !== undefined) requestBody.description = description
    if (dataScope !== undefined) requestBody.data_scope = dataScope

    const { data } = await apiClient.post('/roles', requestBody, { headers: authHeader() })

    return { success: true, role: data }
  } catch (error) {
    const errorData = error.response?.data
    const fallbackMessage =
      error.response?.status === 409
        ? 'A role with this name already exists.'
        : 'Unable to create role. Please try again.'
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      fallbackMessage,
    )

    return { success: false, error: message }
  }
}

// PUT /roles/{id} was removed (405) - roles are now edited with PATCH, and it replaces the
// whole permission matrix, so always send the complete set of module permissions.
export async function updateRole(roleId, { name, workspace, description, dataScope, permissions } = {}) {
  try {
    const requestBody = {}
    if (name !== undefined) requestBody.name = name?.trim()
    if (workspace !== undefined) requestBody.workspace = workspace
    if (description !== undefined) requestBody.description = description
    if (dataScope !== undefined) requestBody.data_scope = dataScope
    if (permissions !== undefined) requestBody.permissions = permissions

    const { data } = await apiClient.patch(`/roles/${roleId}`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, role: data }
  } catch (error) {
    const errorData = error.response?.data
    const fallbackMessage =
      error.response?.status === 409
        ? 'A role with this name already exists.'
        : 'Unable to update role. Please try again.'
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      fallbackMessage,
    )

    return { success: false, error: message }
  }
}

export const DEFAULT_ROLE_NAMES = ['Sales Officer', 'Delivery Partner', 'Accountant']

// Create-role references: choosing the Sales / Delivery / Finance workspace (sales / delivery / accounts)
// copies the permissions of the matching default role once. The role is looked up in GET /roles - first as the
// default role (is_default) of that workspace, then, only as a fallback, by its exact default name. Ids are
// never hardcoded.
const REFERENCE_ROLE_NAME_BY_WORKSPACE = {
  sales: 'Sales Officer',
  delivery: 'Delivery Partner',
  accounts: 'Accountant',
}

export function findReferenceRole(roles, workspace) {
  const list = Array.isArray(roles) ? roles : []
  return (
    list.find((role) => role.is_default && role.workspace === workspace) ||
    list.find((role) => role.name === REFERENCE_ROLE_NAME_BY_WORKSPACE[workspace]) ||
    null
  )
}

export function isProtectedDefaultRole(role) {
  if (!role) return false
  if (role.is_default) return true
  const name = String(role.name || '').trim().toLowerCase()
  return DEFAULT_ROLE_NAMES.some((defaultName) => defaultName.toLowerCase() === name)
}

// Friendly wording for DELETE /roles/{id} (204 on success). The backend message for a role that still has
// staff includes the count; it is turned into one clean sentence. Nothing is reassigned automatically.
export function describeDeleteRoleError(status, detail, assignedUsers) {
  const text = typeof detail === 'string' ? detail : ''
  if (/^your trial has expired/i.test(text.trim())) return text.trim()
  if (/default role/i.test(text)) return 'Default roles cannot be deleted.'
  if (status === 409 || status === 400 && /assigned|in use|staff|user/i.test(text)) {
    // "Cannot delete 'Role 123': 2 user(s) are assigned..." - read the number that belongs to the users, not digits in the role name.
    const count = Number((text.replace(/'[^']*'/g, '').match(/(\d+)\s*(?:user|staff|member)/i) || [])[1]) || Number(assignedUsers) || 0
    return count
      ? `Cannot delete this role because ${count} staff member(s) are currently assigned to it. Reassign them to another role first.`
      : 'Cannot delete this role because staff members are currently assigned to it. Reassign them to another role first.'
  }
  if (status === 404) return 'Role not found or no longer available.'
  if (status === 401 || status === 403) return 'You do not have permission to delete roles.'
  return ''
}

export async function deleteRole(roleId, { assignedUsers } = {}) {
  try {
    await apiClient.delete(`/roles/${roleId}`, {
      headers: authHeader(),
    })

    return { success: true }
  } catch (error) {
    const status = error.response?.status
    const errorData = error.response?.data
    const friendly = describeDeleteRoleError(status, errorData?.detail, assignedUsers)
    const message = friendly || formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to delete role. Please try again.',
    )

    return { success: false, error: message, status }
  }
}
