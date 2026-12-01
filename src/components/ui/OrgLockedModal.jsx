import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import Button from './Button'
import Modal from './Modal'
import { setOrgLockedHandler } from '../../api/planErrorEvents'
import { getCurrentProfile } from '../../api/auth'

// Mounted once near the app root (inside the Router, like StorageLimitModal). Opens when ANY request is refused
// with the backend's locked-organization message ("Your trial has expired. Please upgrade your plan to
// continue."), so every blocked write gets the same clear explanation and a way forward instead of a generic
// "Something went wrong". Reads stay available and Plans/billing keep working - the backend only blocks writes.
export default function OrgLockedModal() {
  const [message, setMessage] = useState('')
  const navigate = useNavigate()
  const isOpenRef = useRef(false)

  useEffect(() => {
    setOrgLockedHandler(({ message: text }) => {
      if (!isOpenRef.current) getCurrentProfile({ force: true }) // pick up the locked status once, not per failed request
      isOpenRef.current = true
      setMessage(text || 'Your trial has expired. Please upgrade your plan to continue.')
    })
    return () => setOrgLockedHandler(null)
  }, [])

  const close = () => {
    isOpenRef.current = false
    setMessage('')
  }

  return (
    <Modal isOpen={Boolean(message)} onClose={close} title="Trial expired">
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm leading-6 text-neutral-600">
            {message} Your data is safe and you can still view it - choose a plan to start adding and editing again.
          </p>
        </div>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={close}>Close</Button>
          <Button type="button" onClick={() => { close(); navigate('/admin/plans') }}>View Plans</Button>
        </div>
      </div>
    </Modal>
  )
}
