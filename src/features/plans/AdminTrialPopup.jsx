import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Crown } from 'lucide-react'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import { ROLES } from '../../auth/roles'
import { useAuthStore } from '../../store/authStore'
import { getCurrentProfile } from '../../api/auth'
import { formatTrialDaysLeft, getTrialInfo } from './trialHelpers'

export default function AdminTrialPopup() {
  const navigate = useNavigate()
  const currentUser = useAuthStore((state) => state.currentUser)
  const currentOrganization = useAuthStore((state) => state.currentOrganization)
  const [isOpen, setIsOpen] = useState(false)

  const { daysLeft: trialDaysLeft, totalDays: trialTotalDays, percent: trialProgress } = getTrialInfo(currentOrganization)
  // trial_days_left can stay populated on the org record even after it's upgraded to a paid
  // plan - only trust it while status is actually still "trial", not just because it's a number.
  const isOnTrial = (currentOrganization?.status || '').toLowerCase() === 'trial'

  useEffect(() => {
    if (currentUser?.role === ROLES.ADMIN) {
      getCurrentProfile()
    }
  }, [currentUser?.id, currentUser?.role])

  useEffect(() => {
    if (currentUser?.role === ROLES.ADMIN && isOnTrial) {
      setIsOpen(true)
    }
  }, [currentUser?.role, isOnTrial])

  const explorePlans = () => {
    setIsOpen(false)
    navigate('/admin/plans')
  }

  if (currentUser?.role !== ROLES.ADMIN || !isOnTrial || typeof trialDaysLeft !== 'number') return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      title="Free Trial"
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="secondary" onClick={() => setIsOpen(false)}>
            Later
          </Button>
          <Button onClick={explorePlans} className="group">
            Explore Plans
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-4 rounded-2xl border border-primary-100 bg-primary-50/60 p-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-primary-700 shadow-(--shadow-xs)">
            <Crown className="size-6" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-neutral-900">
              You are using a free trial
            </h3>
            <p className="mt-1 text-sm text-neutral-600">
              {formatTrialDaysLeft(trialDaysLeft)} Free Trial left.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
          <div className="flex items-center justify-between text-sm font-medium text-neutral-600">
            <span>Trial progress</span>
            <span className="text-neutral-900">
              {trialTotalDays ? `${trialDaysLeft} of ${trialTotalDays} days left` : `${formatTrialDaysLeft(trialDaysLeft)} left`}
            </span>
          </div>
          {trialProgress !== null && (
            <div
              className="mt-3 h-4 overflow-hidden rounded-full bg-surface shadow-inner"
              role="progressbar"
              aria-label="Trial progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={trialProgress}
            >
              <div
                className="h-full rounded-full bg-linear-to-r from-orange-500 to-amber-400 shadow-[0_8px_18px_-10px_rgb(249_115_22/0.9)]"
                style={{ width: `${trialProgress}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
