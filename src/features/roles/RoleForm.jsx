import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import { createRole, getRole, listRoles, updateRole } from '../../api/roles'
import RolePermissionMatrix from './RolePermissionMatrix'

// "Sales Officer", " sales  officer " and "SALES OFFICER" are the same name to a person.
const roleNameKey = (value) => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase()

export default function RoleForm() {
  const { role_id: roleId } = useParams()
  const navigate = useNavigate()
  const isEditing = Boolean(roleId)
  const [role, setRole] = useState(null)
  const [isLoading, setIsLoading] = useState(isEditing)
  const [loadError, setLoadError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  // Roles of the firm, used on the create screen to find the default role a workspace card copies from.
  const [roles, setRoles] = useState([])
  const [rolesLoaded, setRolesLoaded] = useState(isEditing)

  useEffect(() => {
    if (isEditing) return

    let isMounted = true

    async function loadRoles() {
      const result = await listRoles()
      if (!isMounted) return
      if (result.success) setRoles(result.roles || [])
      setRolesLoaded(true)
    }

    loadRoles()

    return () => {
      isMounted = false
    }
  }, [isEditing])

  useEffect(() => {
    if (!isEditing) return

    let isMounted = true

    async function loadRole() {
      setIsLoading(true)
      setLoadError('')

      const result = await getRole(roleId)

      if (!isMounted) return

      setIsLoading(false)

      if (!result.success) {
        setLoadError(result.error)
        return
      }

      setRole(result.role)
    }

    loadRole()

    return () => {
      isMounted = false
    }
  }, [roleId, isEditing])

  const handleSave = async ({ name, workspace, description, dataScope, permissions, referenceRoleId }) => {
    setIsSaving(true)
    setFormError('')

    // Checked only for a new or changed name, so a role that already clashes can still have its permissions
    // edited. If the list can't be read the backend's own check still applies.
    if (!isEditing || name !== role?.name) {
      const existing = await listRoles()
      const clash = existing.success && existing.roles.find((item) => item.id !== roleId && roleNameKey(item.name) === roleNameKey(name))
      if (clash) {
        setIsSaving(false)
        setFormError(`A role named "${clash.name}" already exists. Choose a different name.`)
        return
      }
    }

    const result = isEditing
      ? await updateRole(roleId, { name, workspace, description, dataScope, permissions })
      : await createRole({ name, workspace, description, dataScope, permissions, referenceRoleId })

    setIsSaving(false)

    if (!result.success) {
      setFormError(result.error)
      return
    }

    navigate('/admin/roles')
  }

  if (isLoading) {
    return <LoadingSpinner variant="form" fields={4} sections={2} label="Loading role details..." />
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link to="/admin/roles" className="inline-flex items-center text-sm font-medium text-primary-700">
          Back to Roles
        </Link>
        <Card>
          <p className="text-sm text-red-600">{loadError}</p>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] w-full flex-col rounded-2xl border border-neutral-100 bg-surface p-6 shadow-(--shadow-card)">
      <div className="flex flex-col gap-4 border-b border-neutral-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-lg font-semibold text-neutral-900">{isEditing ? 'Edit role' : 'Create a new role'}</p>
          <p className="mt-1 text-sm text-neutral-500">
            Configure module-level permissions for staff assigned to this role.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => navigate('/admin/roles')}>
          Back to Roles
        </Button>
      </div>

      <div className="mt-6 flex-1">
        <RolePermissionMatrix
          role={role}
          saving={isSaving}
          formError={formError}
          roles={isEditing ? [] : roles}
          rolesLoaded={rolesLoaded}
          onClose={() => navigate('/admin/roles')}
          onSave={handleSave}
        />
      </div>
    </div>
  )
}
