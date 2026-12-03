import { useCallback, useEffect, useMemo, useState } from 'react'
import { Edit, Plus, RotateCw, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import ActionMenu from '../../components/ui/ActionMenu'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import { deleteRole, getRolesCatalog, isProtectedDefaultRole, listRoles } from '../../api/roles'
import useSubmitLock from '../../hooks/useSubmitLock'
import { useToast } from '../../components/ui/toastContext'
import { RequirePermission } from '../../auth/RequirePermission'

const WORKSPACE_LABELS = { sales: 'Sales', delivery: 'Delivery', accounts: 'Finance', admin: 'Admin' }
const DATA_SCOPE_LABELS = { own: 'Own Records', team: 'Team Records (Legacy)', all: 'All Records' }

function getModuleSummary(role, catalogModuleCount, catalogActionKeys) {
  const permissions = role.permissions || {}
  const moduleKeys = Object.keys(permissions)
  const moduleCount = moduleKeys.length

  if (moduleCount === 0) {
    return 'No permissions enabled'
  }

  // "Every catalog module, every action" - within this role's own matrix. NOT organization-admin
  // access (that is `full_access` on the Admin/Business Owner role only).
  const isEveryPermission =
    catalogModuleCount > 0 &&
    moduleCount === catalogModuleCount &&
    moduleKeys.every((moduleKey) =>
      catalogActionKeys.every((actionKey) => Boolean(permissions[moduleKey]?.[actionKey])),
    )

  return `${moduleCount} module${moduleCount === 1 ? '' : 's'} enabled${isEveryPermission ? ' • all permissions' : ''}`
}

export default function RolesList() {
  const navigate = useNavigate()
  const [roles, setRoles] = useState([])
  const [catalogModuleCount, setCatalogModuleCount] = useState(0)
  const [catalogActionKeys, setCatalogActionKeys] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const { showToast } = useToast()
  const deleteLock = useSubmitLock(setIsDeleting)

  const loadRoles = useCallback(async () => {
    setIsLoading(true)
    setListError('')

    const [rolesResult, catalogResult] = await Promise.all([listRoles(), getRolesCatalog()])

    setIsLoading(false)

    if (catalogResult.success) {
      setCatalogModuleCount(catalogResult.modules.length)
      setCatalogActionKeys(catalogResult.actions.map((action) => action.key))
    }

    if (!rolesResult.success) {
      setListError(rolesResult.error)
      return
    }

    setRoles(rolesResult.roles || [])
  }, [])

  useEffect(() => {
    loadRoles()
  }, [loadRoles])

  const filteredRoles = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    if (!normalizedSearch) return roles
    return roles.filter((role) => (role.name || '').toLowerCase().includes(normalizedSearch))
  }, [roles, searchTerm])

  const handleDelete = async () => {
    if (!deleteTarget || isProtectedDefaultRole(deleteTarget)) return
    if (!deleteLock.begin()) return
    setDeleteError('')

    const result = await deleteRole(deleteTarget.id, { assignedUsers: deleteTarget.assigned_users })

    deleteLock.end()

    if (!result.success) {
      setDeleteError(result.error)
      if (result.status === 404) setRoles((current) => current.filter((role) => role.id !== deleteTarget.id))
      return
    }

    setRoles((current) => current.filter((role) => role.id !== deleteTarget.id))
    setDeleteTarget(null)
    showToast({ title: 'Role deleted', message: 'Role deleted successfully.' })
  }

  return (
    <div className="space-y-5">
      <Card className="p-0">
        <div className="border-b border-neutral-100 px-4 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">Roles & Permissions</h2>
              <p className="mt-1 text-sm text-neutral-500">
                Create custom roles and configure module-level access for staff.
              </p>
            </div>
            <div className="flex w-full items-center gap-2 lg:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-none">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search roles"
                className="h-9 w-full rounded-xl border border-neutral-100 bg-neutral-50 py-1.5 pl-10 pr-4 text-sm text-neutral-700 shadow-(--shadow-xs) transition-all placeholder:text-neutral-400 focus:border-primary-400 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12"
              />
            </div>
            <RequirePermission module="users" action="edit">
              <Button type="button" size="sm" className="h-9 shrink-0 whitespace-nowrap" onClick={() => navigate('/admin/roles/new')}>
                <Plus className="size-4" aria-hidden="true" />
                New Role
              </Button>
            </RequirePermission>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto bg-neutral-50/35 py-4">
          {listError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-600">{listError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={loadRoles}>
                <RotateCw className="size-4" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <LoadingSpinner variant="table" columns={["Role", "Workspace", "Data Scope", "Users", "Status", "Action"]} label="Loading roles..." />
          ) : filteredRoles.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">No roles found.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[0.68rem] font-semibold text-neutral-400">
                  <th className="whitespace-nowrap px-4 py-3">Role</th>
                  <th className="whitespace-nowrap px-4 py-3">Workspace</th>
                  <th className="whitespace-nowrap px-4 py-3">Data Scope</th>
                  <th className="whitespace-nowrap px-4 py-3">Users</th>
                  <th className="whitespace-nowrap px-4 py-3">Status</th>
                  <th className="sticky right-0 z-10 whitespace-nowrap bg-surface px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRoles.map((role) => (
                  <tr
                    key={role.id}
                    onClick={() => navigate(`/admin/roles/edit/${role.id}`)}
                    className="cursor-pointer bg-surface shadow-(--shadow-xs) transition-colors hover:bg-primary-50/35"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700 ring-1 ring-primary-100">
                          <ShieldCheck className="size-4" aria-hidden="true" />
                        </div>
                        <div>
                          <span className="font-medium text-neutral-900">{role.name}</span>
                          <p className="text-xs text-neutral-400">
                            {getModuleSummary(role, catalogModuleCount, catalogActionKeys)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-neutral-600">
                      {WORKSPACE_LABELS[role.workspace] || role.workspace || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-600">
                      {DATA_SCOPE_LABELS[role.data_scope] || role.data_scope || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-600">{role.assigned_users ?? 0}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={role.is_default ? 'primary' : 'success'}>
                        {role.is_default ? 'Default' : 'Active'}
                      </Badge>
                    </td>
                    <td className="sticky right-0 z-10 bg-surface px-4 py-3.5 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]" onClick={(event) => event.stopPropagation()}>
                      <ActionMenu
                        triggerClassName="bg-neutral-100 text-neutral-500 ring-1 ring-neutral-200 hover:bg-primary-50 hover:text-primary-700 hover:ring-primary-200"
                        items={[
                          { label: 'Edit', icon: Edit, onClick: () => navigate(`/admin/roles/edit/${role.id}`) },
                          ...(isProtectedDefaultRole(role)
                            ? []
                            : [
                                {
                                  label: 'Delete Role',
                                  icon: Trash2,
                                  danger: true,
                                  onClick: () => setDeleteTarget(role),
                                },
                              ]),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-3 text-xs text-neutral-400">
          <span>
            {filteredRoles.length === 0 ? '0' : `1 to ${filteredRoles.length}`} of {roles.length}
          </span>
          <span>Roles</span>
        </div>
      </Card>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (isDeleting) return
          setDeleteError('')
          setDeleteTarget(null)
        }}
        title="Delete Role?"
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            This will permanently delete the &quot;{deleteTarget?.name || 'this role'}&quot; role. This action cannot be undone.
          </p>
          {deleteError && (
            <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {deleteError}
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isDeleting}
              onClick={() => {
                setDeleteError('')
                setDeleteTarget(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="danger" loading={isDeleting} disabled={isDeleting} onClick={handleDelete}>
              Delete Role
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
