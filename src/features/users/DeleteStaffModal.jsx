import { useState } from 'react'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import { useToast } from '../../components/ui/toastContext'
import useSubmitLock from '../../hooks/useSubmitLock'
import { deleteUser } from '../../api/users'

// Admin "Delete Staff" confirmation shared by the Staff list and the Staff detail page.
// `user` is the staff member to delete (null = closed). `onDeleted` runs after a successful (204) delete,
// so the caller can refetch the list / leave the detail page.
export default function DeleteStaffModal({ user, onClose, onDeleted }) {
  const { showToast } = useToast()
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState('')
  const { begin, end } = useSubmitLock(setIsDeleting)

  if (!user) return null
  const name = user.name || 'this staff member'

  const handleClose = () => {
    if (isDeleting) return
    setError('')
    onClose()
  }

  const handleConfirm = async () => {
    if (!begin()) return
    setError('')
    const result = await deleteUser(user.id)
    end()

    if (!result.success) {
      setError(result.error)
      // The person is already gone (or never existed): refresh the list so no stale row stays behind.
      if (result.status === 404) onDeleted?.({ missing: true })
      return
    }

    showToast({ title: 'Staff deleted', message: 'Staff member deleted successfully.' })
    setError('')
    onDeleted?.({ missing: false })
  }

  return (
    <Modal isOpen onClose={handleClose} title="Delete Staff Member?">
      <div className="space-y-5">
        <div className="space-y-2 text-sm leading-6 text-neutral-600">
          <p className="font-semibold text-neutral-900">{name}</p>
          <p>
            This will permanently delete {name}&apos;s staff account and end their active sessions. Related customers,
            leads, quotations and orders will remain in the system.
          </p>
          <p className="font-medium text-neutral-800">This action cannot be undone.</p>
        </div>
        {error && (
          <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" disabled={isDeleting} onClick={handleClose}>
            Cancel
          </Button>
          <Button type="button" variant="danger" onClick={handleConfirm} loading={isDeleting} disabled={isDeleting}>
            Delete Staff
          </Button>
        </div>
      </div>
    </Modal>
  )
}
