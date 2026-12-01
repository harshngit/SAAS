import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import DataTable from '../../components/ui/DataTable'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/toastContext'
import { approveOrganizationUpgrade, listManualUpgradeRequests, rejectOrganizationUpgrade } from '../../api/superadmin'
import { dateLabel, label, usePlatformAccess } from './platformHelpers'
import { PlatformError, RequestStatus } from './platformPresentation'

const PAGE_SIZE = 10
const ORG_STATUS_VARIANT = { active: 'success', trial: 'info', locked: 'danger', suspended: 'danger', inactive: 'neutral' }

// Customer (tenant) manual upgrade requests - GET /superadmin/organization-upgrade-requests. These live on the
// organization row (one per organization), separate from the platform-staff requests in PlatformRequests.jsx.
// Super Admin only decides here; creating a request for someone else stays on the organization page.
export default function TenantUpgradeRequests({ onChanged }) {
  const { basePath } = usePlatformAccess()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('pending')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [decision, setDecision] = useState(null)
  const [reason, setReason] = useState('')
  const [decisionError, setDecisionError] = useState('')
  const [saving, setSaving] = useState(false)
  // Synchronous guard: state updates are async, so two quick clicks on Confirm could both pass a state check.
  const inFlightRef = useRef(false)
  const refresh = useCallback(() => setTick((value) => value + 1), [])

  // Debounce the search box so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput); setPage(1) }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listManualUpgradeRequests({ status, search, page, pageSize: PAGE_SIZE }).then((result) => {
      if (!active) return
      setLoading(false)
      if (!result.success) {
        setRows([])
        setError(result.error)
        return
      }
      setRows(result.requests)
      setTotal(result.total)
      setTotalPages(result.totalPages)
    })
    return () => { active = false }
  }, [status, search, page, tick])

  const organizationName = (row) => row.organization?.name ?? 'Organization unavailable'
  const requestedPlanName = (row) => row.requested_plan?.name ?? '—'
  const isPending = (row) => row.upgrade_status === 'pending'
  const rowOrgId = (row) => row.organization_id ?? row.organization?.id

  const columns = [
    {
      key: 'organization',
      header: 'Organization',
      render: (row) => (
        <div>
          <p className="font-medium text-neutral-900">{organizationName(row)}</p>
          {row.organization?.company_code && <p className="text-xs text-neutral-400">{row.organization.company_code}</p>}
        </div>
      ),
    },
    { key: 'current_plan', header: 'Current Plan', render: (row) => row.current_plan?.name ?? 'No plan' },
    { key: 'requested_plan', header: 'Requested Plan', render: requestedPlanName },
    { key: 'billing_cycle', header: 'Billing Cycle', render: (row) => (row.billing_cycle ? label(row.billing_cycle) : '—') },
    {
      key: 'upgrade_status',
      header: 'Status',
      render: (row) => (
        <div className="max-w-56">
          <RequestStatus value={row.upgrade_status} />
          {row.upgrade_status === 'rejected' && row.reject_reason && (
            <p className="mt-1 whitespace-pre-wrap break-words text-xs text-neutral-500">{row.reject_reason}</p>
          )}
        </div>
      ),
    },
    { key: 'requested_at', header: 'Request Date', render: (row) => (row.requested_at ? dateLabel(row.requested_at) : '—') },
    {
      key: 'organization_status',
      header: 'Organization Status',
      render: (row) => <Badge variant={ORG_STATUS_VARIANT[row.organization_status] || 'neutral'}>{label(row.organization_status)}</Badge>,
    },
  ]

  function open(row, action) {
    if (saving) return
    setDecision({ row, action })
    setReason('')
    setDecisionError('')
  }

  async function decide() {
    if (!decision || inFlightRef.current) return
    inFlightRef.current = true
    setSaving(true)
    setDecisionError('')
    const { row, action } = decision
    const orgId = rowOrgId(row)
    const result = action === 'approve'
      ? await approveOrganizationUpgrade(orgId)
      : await rejectOrganizationUpgrade(orgId, reason.trim() || undefined)
    inFlightRef.current = false
    setSaving(false)

    if (!result.success) {
      if (result.status === 409 && result.code === 'NO_PENDING_UPGRADE') {
        // Someone else (or a double click) already decided it - say so plainly and re-read the list.
        setDecision(null)
        showToast({
          title: 'Request already decided',
          message: 'This upgrade request is no longer pending. The list has been refreshed.',
          variant: 'error',
        })
        refresh()
        onChanged?.()
        return
      }
      setDecisionError(result.error)
      return
    }

    setDecision(null)
    showToast({
      title: action === 'approve' ? 'Upgrade approved' : 'Upgrade rejected',
      message: action === 'approve'
        ? `${organizationName(row)} is now on ${result.organization?.plan?.name ?? row.requested_plan?.name ?? 'the requested plan'}.`
        : `${organizationName(row)} keeps its current plan.`,
    })
    refresh()
    onChanged?.()
  }

  const decisionVerb = decision?.action === 'approve' ? 'Approve' : 'Reject'

  return (
    <>
      <PlatformError error={error} retry={refresh} />
      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        searchable={false}
        serverPagination
        pageSize={PAGE_SIZE}
        page={page}
        totalPages={totalPages}
        totalCount={total}
        onPageChange={setPage}
        resetKey={`${status}|${search}`}
        emptyTitle={status === 'pending' ? 'No pending upgrade requests' : 'No upgrade requests found'}
        emptyDescription={status === 'pending' ? 'Customer requests waiting for a decision appear here.' : undefined}
        renderToolbar={({ resultCount }) => (
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="font-(--font-display) text-base font-semibold tracking-tight text-fg">Customer Upgrade Requests</h3>
              <p className="mt-2 text-xs font-medium text-neutral-400">{loading ? 'Loading…' : `${total ?? resultCount} ${total === 1 ? 'result' : 'results'}`}</p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search organization, code or email..."
                  className="w-full rounded-full border border-neutral-100 bg-neutral-50 py-2.5 pl-10 pr-4 text-sm text-neutral-700 shadow-(--shadow-xs) transition-all placeholder:text-neutral-400 focus:border-primary-400 focus:bg-(--modal-bg) focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                />
              </div>
              <Select
                value={status}
                onChange={(event) => { setStatus(event.target.value); setPage(1) }}
                options={['pending', 'approved', 'rejected', 'all'].map((value) => ({ value, label: label(value) }))}
                className="w-32"
                triggerClassName="h-9 rounded-xl bg-surface py-1.5 text-xs"
              />
            </div>
          </div>
        )}
        actions={(row) => [
          ...(isPending(row)
            ? [
                { label: 'Approve', onClick: () => open(row, 'approve'), disabled: saving },
                { label: 'Reject', onClick: () => open(row, 'reject'), disabled: saving },
              ]
            : []),
          { label: 'View Organization', onClick: () => { const id = rowOrgId(row); if (id) navigate(`${basePath}/organizations/${id}`) }, disabled: !rowOrgId(row) },
        ]}
      />
      <Modal
        isOpen={Boolean(decision)}
        onClose={() => { if (!saving) setDecision(null) }}
        title={`${decisionVerb} plan upgrade?`}
        footer={
          <>
            <Button variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel</Button>
            <Button loading={saving} disabled={saving} onClick={decide}>{decisionVerb}</Button>
          </>
        }
      >
        {decision && (
          <div className="space-y-3">
            <PlatformError error={decisionError} />
            <p><strong>Organization:</strong> {organizationName(decision.row)}</p>
            <p><strong>Plan:</strong> {decision.row.current_plan?.name ?? 'No plan'} to {requestedPlanName(decision.row)}</p>
            <p><strong>Billing cycle:</strong> {decision.row.billing_cycle ? label(decision.row.billing_cycle) : '—'}</p>
            {decision.action === 'reject' && (
              <Input label="Reason (optional, shown to the customer)" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
