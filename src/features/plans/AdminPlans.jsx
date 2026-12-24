import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Columns3, CreditCard, Crown, Database, Wallet } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import EmptyState from '../../components/ui/EmptyState'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/toastContext'
import { listActivePlans } from '../../api/plans'
import { getCurrentOrganizationState, requestPlanUpgrade } from '../../api/organizations'
import { getCurrentProfile } from '../../api/auth'
import { getMyStorageUsage } from '../../api/entitlements'
import { payForPlan } from './planPayment'
import { formatTrialDaysLeft, getTrialInfo } from './trialHelpers'
import PlanComparisonTable from './PlanComparisonTable'
import { useAuthStore } from '../../store/authStore'
import { useEntitlements } from '../../entitlements/EntitlementsContext'
import { buildPlanLimitsSummary, buildPlanSummaryBullets, formatLimitValue } from '../../entitlements/entitlementKeys'
import { useTheme } from '../../theme/useTheme'
import { formatBytes, formatCurrency, formatStoragePercent } from '../../utils/format'

function formatDateLabel(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

// A plan that costs Rs 0 for the chosen billing cycle needs no payment (the server refuses an order for it).
function isFreeForCycle(plan, billingCycle) {
  const price = billingCycle === 'monthly' ? plan?.price_monthly : plan?.price_yearly
  return price !== null && price !== undefined && price !== '' && Number(price) === 0
}

export default function AdminPlans() {
  const navigate = useNavigate()
  const { refreshEntitlements } = useEntitlements()
  // Real current-organization usage - GET /organizations/me/storage-usage (total_used_bytes,
  // effective_limit_bytes/gb, percentage_used, is_unlimited, is_over_limit - all backend-resolved).
  // Only ever shown against the CURRENT plan (the banner, and the current plan's own card) - a
  // card for a plan the organization ISN'T on shows only that plan's storage ALLOWANCE, never a
  // projected "your data would use X%" figure (that's explicitly out of scope for this pass).
  const [storageUsage, setStorageUsage] = useState(null)
  const [storageError, setStorageError] = useState('')
  const currentOrganization = useAuthStore((state) => state.currentOrganization)
  const [billingCycle, setBillingCycle] = useState('monthly')
  const [plans, setPlans] = useState([])
  const [organizationState, setOrganizationState] = useState(currentOrganization)
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [requestingPlanId, setRequestingPlanId] = useState(null)
  const [requestedPlanId, setRequestedPlanId] = useState(null)
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [requestError, setRequestError] = useState('')

  // Razorpay online payment - separate from the manual upgrade-request state above.
  const { showToast } = useToast()
  const { theme } = useTheme()
  const [payingPlanId, setPayingPlanId] = useState(null)
  const [payError, setPayError] = useState('')
  // Set when Razorpay could not be reached (502): the plan to offer a "Try again" for. Nothing was charged.
  const [retryPlan, setRetryPlan] = useState(null)
  const [onlinePaymentUnavailable, setOnlinePaymentUnavailable] = useState(false)
  // Known only once an order has actually been created (the key_id only comes back from that
  // call) - stays visible for the rest of this page's session once discovered, since the
  // environment's key doesn't change between one payment attempt and the next.
  const [isTestModePayment, setIsTestModePayment] = useState(false)

  const plansGridRef = useRef(null)
  const comparisonRef = useRef(null)
  const [isComparisonOpen, setIsComparisonOpen] = useState(false)

  useEffect(() => {
    let isMounted = true

    async function load() {
      setIsLoading(true)
      setListError('')

      const [organizationResult, plansResult] = await Promise.all([
        getCurrentOrganizationState(),
        listActivePlans(),
      ])

      if (!isMounted) return

      setIsLoading(false)

      if (organizationResult.success) {
        setOrganizationState(organizationResult.organization)
        setRequestedPlanId(
          organizationResult.organization?.upgrade_status === 'pending'
            ? organizationResult.organization?.requested_plan_id || organizationResult.organization?.requested_plan?.id || null
            : null,
        )
        if (organizationResult.organization?.billing_cycle) {
          setBillingCycle(organizationResult.organization.billing_cycle)
        }
      }

      if (!plansResult.success) {
        setListError(plansResult.error)
        return
      }

      setPlans(plansResult.plans)

      if (!organizationResult.success) {
        setListError((current) => current || organizationResult.error)
      }
    }

    load()

    return () => {
      isMounted = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Independent of the plan-list load above - a storage API failure must not block the rest of
  // this page, it just leaves the storage sections showing their own "unavailable" state.
  const loadStorageUsage = async () => {
    setStorageError('')
    const result = await getMyStorageUsage()
    if (!result.success) {
      setStorageError(result.error)
      return
    }
    setStorageUsage(result.usage)
  }

  useEffect(() => {
    loadStorageUsage()
  }, [])

  // Re-read the plan prices and the organization after the server said a plan needs no payment.
  const refreshPlans = async () => {
    const [organizationResult, plansResult] = await Promise.all([getCurrentOrganizationState(), listActivePlans()])
    if (plansResult.success) setPlans(plansResult.plans)
    if (organizationResult.success) setOrganizationState(organizationResult.organization)
  }

  const currentPlanId = organizationState?.plan_id || organizationState?.plan?.id
  const currentPlanName = organizationState?.plan?.name
  const { daysLeft: trialDaysLeft, totalDays: trialTotalDays, percent: trialPercent } = getTrialInfo(organizationState)
  const isOnTrial = organizationState?.status === 'trial' && typeof trialDaysLeft === 'number'
  const isLocked = String(organizationState?.status || '').toLowerCase() === 'locked'
  // A tenant (manual) upgrade request the Super Admin rejected. The backend keeps
  // upgrade_status = 'rejected' (and the optional reason) until the tenant sends a new request,
  // so this stays visible - but the plan is unchanged and every plan can be requested again.
  const wasRejected = organizationState?.upgrade_status === 'rejected'
  const rejectReason = (organizationState?.upgrade_reject_reason || '').trim()

  const scrollToPlans = () => {
    plansGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Single open/close trigger for the comparison table, lives here in the page header - opening
  // it also scrolls it into view, since it otherwise sits below the plan cards where a newly
  // opened table could land off-screen.
  const toggleComparison = () => {
    setIsComparisonOpen((value) => {
      const next = !value
      if (next) requestAnimationFrame(() => comparisonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
      return next
    })
  }

  const handleChoosePlan = (plan) => {
    setRequestError('')
    setSelectedPlan(plan)
  }

  const handleCloseConfirmUpgrade = () => {
    if (requestingPlanId) return
    setSelectedPlan(null)
  }

  const handleConfirmUpgrade = async () => {
    if (!selectedPlan) return

    setRequestError('')
    const plan = selectedPlan
    setRequestingPlanId(plan.id)

    const result = await requestPlanUpgrade({ requestedPlanId: plan.id, billingCycle })

    setRequestingPlanId(null)

    if (!result.success) {
      setRequestError(result.error)
      return
    }

    setSelectedPlan(null)
    setRequestedPlanId(plan.id)
    // A new request replaces any earlier rejection - clear that banner right away rather than waiting for the re-read below.
    setOrganizationState((current) => (current ? { ...current, upgrade_status: 'pending', upgrade_reject_reason: null } : current))

    const organizationResult = await getCurrentOrganizationState()
    if (organizationResult.success) {
      setOrganizationState(organizationResult.organization)
      setRequestedPlanId(
        organizationResult.organization?.upgrade_status === 'pending'
          ? organizationResult.organization?.requested_plan_id || organizationResult.organization?.requested_plan?.id || plan.id
          : plan.id,
      )
      if (organizationResult.organization?.billing_cycle) {
        setBillingCycle(organizationResult.organization.billing_cycle)
      }
    }
  }

  // Disabled while processing (via payingPlanId) so a double-click can't open two Razorpay
  // orders for the same plan.
  const handlePayForPlan = async (plan) => {
    if (payingPlanId) return
    // A Rs 0 plan needs no payment - never open Razorpay for it.
    if (isFreeForCycle(plan, billingCycle)) return

    setPayError('')
    setRetryPlan(null)
    setPayingPlanId(plan.id)

    const result = await payForPlan({
      plan,
      billingCycle,
      accentColor: theme?.primaryColor,
      onFailed: (message) => {
        setPayError(message)
        showToast({ title: 'Payment failed', message, variant: 'error' })
      },
      onOrderCreated: ({ isTestMode }) => setIsTestModePayment(isTestMode),
    })

    setPayingPlanId(null)

    if (result.cancelled) {
      showToast({ title: 'Payment cancelled', message: 'You can try again anytime.' })
      return
    }

    if (result.notConfigured) {
      setOnlinePaymentUnavailable(true)
      return
    }

    // 400 "This plan needs no payment": the price on screen was out of date. Say so and reload the plans.
    if (result.noPaymentNeeded) {
      setPayError('This plan needs no payment, so there is nothing to pay. The plans have been refreshed.')
      refreshPlans()
      return
    }

    // 502: show the server's message with a Try again button. Nothing was charged.
    if (result.retryable) {
      setPayError(result.error)
      setRetryPlan(plan)
      showToast({ title: 'Could not start payment', message: result.error, variant: 'error' })
      return
    }

    if (!result.success) {
      setPayError(result.error)
      showToast({ title: 'Payment failed', message: result.error, variant: 'error' })
      return
    }

    // verify's response is the full OrganizationOut - apply it immediately, then refresh the
    // auth store's copy (GET /auth/me) so the rest of the app picks up the new plan too, and the
    // effective entitlements (sidebar/route gates read stale data otherwise until next reload).
    setOrganizationState(result.organization)
    setRequestedPlanId(null)
    getCurrentProfile({ force: true })
    refreshEntitlements()
    showToast({
      title: 'Plan activated',
      message: result.organization?.plan_expires_at
        ? `Valid till ${formatDateLabel(result.organization.plan_expires_at)}.`
        : 'Your plan has been activated.',
    })
  }

  return (
    <div className="plans-page space-y-8 pb-6">
      <Modal
        isOpen={Boolean(selectedPlan)}
        onClose={handleCloseConfirmUpgrade}
        title="Confirm Upgrade"
        footer={
          <>
            <Button variant="outline" onClick={handleCloseConfirmUpgrade} disabled={Boolean(requestingPlanId)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmUpgrade} loading={Boolean(requestingPlanId)}>
              Confirm Upgrade
            </Button>
          </>
        }
      >
        {selectedPlan && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-primary-100 bg-primary-50/60 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-neutral-900">{selectedPlan.name}</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    {billingCycle === 'monthly' ? 'Monthly billing' : 'Yearly billing'}
                  </p>
                </div>
                <Badge variant="primary">
                  {formatCurrency(billingCycle === 'monthly' ? selectedPlan.price_monthly : selectedPlan.price_yearly)}
                </Badge>
              </div>
            </div>
            <p className="text-sm leading-6 text-neutral-600">
              Your request will be sent to the Super Admin for approval.
            </p>
          </div>
        )}
      </Modal>

      <section className="rounded-2xl border border-surface-border bg-surface p-5 shadow-(--shadow-card)">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:divide-x lg:divide-neutral-100">
          <div className="flex min-w-0 items-center gap-4 lg:pr-5">
            <div className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 ring-1 ring-primary-100">
              <Crown className="size-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-neutral-900">{currentPlanName || 'No active plan'}</h2>
                <Badge variant="primary" dot>Current plan</Badge>
              </div>
              {isOnTrial ? (
                <div className="mt-1.5 w-full max-w-xs">
                  <p className="text-sm text-neutral-500">
                    {formatTrialDaysLeft(trialDaysLeft)} Free Trial left{trialTotalDays ? ` (${trialTotalDays}-day trial)` : ''}
                  </p>
                  {trialPercent !== null && (
                    <div
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100"
                      role="progressbar"
                      aria-label="Trial progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={trialPercent}
                    >
                      <div className="h-full rounded-full bg-linear-to-r from-orange-500 to-amber-400" style={{ width: `${trialPercent}%` }} />
                    </div>
                  )}
                </div>
              ) : (
                organizationState?.plan_expires_at && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-500">
                    <span className="capitalize">{organizationState.billing_cycle || 'monthly'} billing</span>
                    <span>Valid till {formatDateLabel(organizationState.plan_expires_at)}</span>
                    {typeof organizationState.days_left === 'number' && (
                      <Badge variant={organizationState.days_left <= 7 ? 'warning' : 'neutral'}>
                        {organizationState.days_left} days left
                      </Badge>
                    )}
                  </p>
                )
              )}
            </div>
          </div>

          {/* Real usage - GET /organizations/me/storage-usage, already resolved by the backend
              (plan default + any organization override + is_unlimited/is_over_limit). Fails soft:
              shows "—" rather than a fabricated figure if the request hasn't succeeded. */}
          <div className="min-w-0 shrink-0 lg:w-56 lg:px-5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
              <Database className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Storage</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100">
              {storageUsage && !storageUsage.is_unlimited && (
                <div
                  className={`h-full rounded-full transition-all duration-500 ${storageUsage.is_over_limit || storageUsage.percentage_used >= 90 ? 'bg-red-500' : storageUsage.percentage_used >= 70 ? 'bg-amber-500' : 'bg-primary-600'}`}
                  style={{ width: `${Math.min(100, storageUsage.percentage_used ?? 0)}%` }}
                />
              )}
            </div>
            <div className="mt-1 flex items-center justify-between text-[0.68rem] text-neutral-400">
              {storageUsage ? (
                <>
                  <span>{formatBytes(storageUsage.total_used_bytes)} used</span>
                  <span className="font-medium text-neutral-600">
                    {storageUsage.is_unlimited ? 'Unlimited' : formatBytes(storageUsage.effective_limit_bytes)}
                  </span>
                </>
              ) : (
                <span>{storageError || 'Storage usage unavailable'}</span>
              )}
            </div>
            {storageUsage?.is_over_limit && (
              <p className="mt-1 text-[0.65rem] font-medium text-red-600">Storage limit reached</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:ml-auto lg:pl-5">
            <Button variant="outline" size="sm" onClick={toggleComparison}>
              <Columns3 className="size-4" aria-hidden="true" />
              {isComparisonOpen ? 'Hide Comparison' : 'Compare Plans'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/admin/billing-history')}>
              <CreditCard className="size-4" aria-hidden="true" />
              Manage Billing
            </Button>
            <Button size="sm" onClick={scrollToPlans}>Upgrade Plan</Button>
          </div>
        </div>
      </section>

      {isLocked && (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          Your trial has expired. Choose a plan below to continue - your data is kept safe.
        </div>
      )}

      {wasRejected && (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700" role="status">
          <p className="font-medium">Your last upgrade request was rejected.</p>
          {rejectReason && <p className="mt-0.5">Reason: {rejectReason}</p>}
          <p className="mt-0.5 text-red-600">Your current plan is unchanged. You can pay online or request an upgrade again.</p>
        </div>
      )}

      {onlinePaymentUnavailable && (
        <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          Online payment isn&apos;t set up for this CRM yet. Use &quot;Request Upgrade&quot; below and a Super Admin will approve it manually.
        </div>
      )}

      {isTestModePayment && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <Badge variant="warning">TEST MODE</Badge>
          Razorpay is in test mode for this checkout - no real money will be charged.
        </div>
      )}

      {payError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{payError}</span>
          {retryPlan && (
            <Button variant="outline" size="sm" disabled={Boolean(payingPlanId)} onClick={() => handlePayForPlan(retryPlan)}>
              Try again
            </Button>
          )}
        </div>
      )}

      {requestError && (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {requestError}
        </div>
      )}

      <Tabs value={billingCycle} onValueChange={setBillingCycle} className="flex justify-center">
        <TabsList>
          <TabsTrigger className="plans-billing-tab" value="monthly">Monthly</TabsTrigger>
          <TabsTrigger className="plans-billing-tab" value="yearly">Yearly</TabsTrigger>
        </TabsList>
      </Tabs>

      <div ref={plansGridRef}>
        {isLoading ? (
          <Card>
            <LoadingSpinner variant="cards" count={3} label="Loading plans…" />
          </Card>
        ) : plans.length === 0 ? (
          <Card>
            <EmptyState
              title={listError ? 'Unable to load plans' : 'No plans available'}
              description={listError || 'Check back soon for available subscription plans.'}
            />
          </Card>
        ) : (
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-5 xl:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = String(plan.id) === String(currentPlanId)
              const isRequested = !isCurrent && String(requestedPlanId || '') === String(plan.id)
              const price = billingCycle === 'monthly' ? plan.price_monthly : plan.price_yearly
              const originalPrice = billingCycle === 'monthly' ? plan.original_price_monthly : plan.original_price_yearly
              const cycleLabel = billingCycle === 'monthly' ? 'month' : 'year'
              const isPaying = payingPlanId === plan.id
              const isFree = isFreeForCycle(plan, billingCycle)

              return (
                <div
                  key={plan.id}
                  className={`group flex h-full rounded-2xl border shadow-(--shadow-card) transition-all duration-300 hover:-translate-y-1 hover:shadow-(--shadow-card-hover) ${
                    isCurrent ? 'border-2 border-primary-600! bg-surface' : 'border-neutral-100 bg-surface'
                  }`}
                >
                  <div className={`flex w-full flex-col ${isCurrent ? 'p-[23px]' : 'p-6'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 ring-1 ring-primary-100 transition-transform duration-300 group-hover:scale-105"
                          >
                            <Crown className="size-5" aria-hidden="true" />
                          </div>
                          <h3 className="truncate text-xl font-semibold tracking-tight text-neutral-900">
                            {plan.name}
                          </h3>
                        </div>
                        <p className="mt-4 text-sm leading-6 text-neutral-500">
                          per {cycleLabel}
                        </p>
                      </div>
                      {isCurrent && <Badge variant="primary">Active</Badge>}
                      {isRequested && <Badge variant="warning">Requested</Badge>}
                    </div>

                    <ul className="mt-7 flex-1 space-y-3.5">
                      {/* Generated from the Plan's actual structured entitlements/limits, never
                          the free-text Marketing Features - a card can never claim a feature the
                          Plan doesn't really entitle (see entitlementKeys.js buildPlanSummaryBullets). */}
                      {buildPlanSummaryBullets(plan).map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-3 rounded-2xl px-0 py-1 text-sm text-neutral-600 transition-colors duration-200 hover:text-neutral-900"
                        >
                          <span
                            className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-600 ring-1 ring-green-100 transition-transform duration-200 group-hover:scale-105"
                          >
                            <Check
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="min-w-0 font-medium text-neutral-800">
                            {bullet}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {/* Every card shows its own Plan storage ALLOWANCE (max_storage_gb) - never a
                        usage figure for a plan the organization isn't on, since there's no real
                        "your data would use X% here" projection implemented (explicitly out of
                        scope). Only the CURRENT plan's card additionally shows real usage,
                        beneath its allowance, from the same GET /organizations/me/storage-usage
                        the banner above uses. */}
                    <div className="mt-5 min-h-[4.9rem] rounded-xl border border-neutral-100 bg-neutral-50 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-medium">
                        <span className="flex items-center gap-1.5 text-neutral-600">
                          <Database className="size-3.5" aria-hidden="true" />
                          Storage
                        </span>
                        <span className={'text-neutral-900'}>
                          {plan.max_storage_gb === undefined ? '—' : plan.max_storage_gb === null ? 'Unlimited' : `${formatLimitValue(plan.max_storage_gb)} GB`}
                        </span>
                      </div>
                      {isCurrent && storageUsage && (
                        <>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200">
                            {!storageUsage.is_unlimited && (
                              <div
                                className={`h-full rounded-full ${storageUsage.is_over_limit || storageUsage.percentage_used >= 90 ? 'bg-red-500' : storageUsage.percentage_used >= 70 ? 'bg-amber-500' : 'bg-primary-600'}`}
                                style={{ width: `${Math.min(100, storageUsage.percentage_used ?? 0)}%` }}
                              />
                            )}
                          </div>
                          <p className="mt-1.5 text-[0.65rem] text-neutral-400">
                            {formatBytes(storageUsage.total_used_bytes)} used{formatStoragePercent(storageUsage.percentage_used) ? ` (${formatStoragePercent(storageUsage.percentage_used)})` : ''}
                          </p>
                        </>
                      )}
                    </div>

                    <div className="mt-8 border-t pt-6 border-neutral-100">
                      <div>
                        <p className="text-4xl font-semibold tracking-tight text-neutral-900">
                          {formatCurrency(price)}
                          {originalPrice != null && (
                            <span className="ml-2 align-middle text-base font-medium line-through text-neutral-400">
                              {formatCurrency(originalPrice)}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500">
                          per {cycleLabel}
                        </p>
                        {buildPlanLimitsSummary(plan) && (
                          <p className="mt-2 min-h-8 text-xs text-neutral-400">
                            {buildPlanLimitsSummary(plan)}
                          </p>
                        )}
                      </div>

                      {/* same height whether the card shows Pay + Request upgrade or Current Plan, so the prices and buttons line up across all three plans */}
                      <div className="min-h-[6.75rem]">
                      {!isCurrent && isFree && (
                        <Button variant="outline" className="mt-5 w-full disabled:opacity-100" disabled>
                          No payment needed
                        </Button>
                      )}
                      {!isCurrent && !isFree && !onlinePaymentUnavailable && (
                        <Button
                          variant="primary"
                          className="mt-5 w-full transition-transform duration-200 group-hover:scale-[1.01]"
                          disabled={Boolean(payingPlanId) && !isPaying}
                          loading={isPaying}
                          onClick={() => handlePayForPlan(plan)}
                        >
                          <Wallet className="size-4" aria-hidden="true" />
                          Pay {formatCurrency(price)} and activate
                        </Button>
                      )}

                      {isCurrent ? (
                        <Button
                          variant="primary"
                          className="mt-5 w-full disabled:opacity-100"
                          disabled
                        >
                          Current Plan
                        </Button>
                      ) : (
                        <button
                          type="button"
                          disabled={isRequested || Boolean(requestingPlanId) || Boolean(payingPlanId)}
                          onClick={() => handleChoosePlan(plan)}
                          className={`mt-3 w-full text-center text-xs font-medium underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:no-underline ${
                            isRequested ? 'text-amber-600' : 'text-neutral-500 hover:text-neutral-800'
                          }`}
                        >
                          {isRequested ? 'Upgrade requested - awaiting approval' : 'Request upgrade (manual)'}
                        </button>
                      )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {!isLoading && plans.length > 0 && (
        <div ref={comparisonRef}>
          <PlanComparisonTable plans={plans} isExpanded={isComparisonOpen} />
        </div>
      )}
    </div>
  )
}

