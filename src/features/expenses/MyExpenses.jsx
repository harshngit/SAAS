import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import ConfiguredField from '../../fieldSettings/ConfiguredField'
import { loadSummaryRows } from '../../utils/listSummary'
import { ListOverview, ListStatCard, ListSummary } from '../../components/ui/ListPresentation'
import ActionMenu from '../../components/ui/ActionMenu'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Eye, FileText, Plus, Upload } from 'lucide-react'
import Card from '../../components/ui/Card'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import Badge from '../../components/ui/Badge'
import Modal from '../../components/ui/Modal'
import EmptyState from '../../components/ui/EmptyState'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import DateRangeFilter from '../../components/ui/DateRangeFilter'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import {
  createExpense,
  deleteExpense,
  getExpenseCategories,
  listExpenses,
  updateExpense,
  uploadExpenseReceipt,
} from '../../api/expenses'
import ExpenseProof from './ExpenseProof'
import ExpenseHistory from './ExpenseHistory'
import { usePermission } from '../../auth/usePermission'
import { useAuthStore } from '../../store/authStore'
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format'
import { money } from '../../utils/gstCalc'
import { useToast } from '../../components/ui/toastContext'
import {
  DEMO_EXPENSES_ENABLED,
  DEMO_EXPENSE_CATEGORIES,
  demoExpensesResolved,
  simulateDemoCancelExpense,
  simulateDemoCreateExpense,
  simulateDemoUpdateExpense,
} from './expenseDemo'

const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Credit Card', 'Debit Card', 'Google Pay', 'PhonePe', 'Paytm', 'Bank Transfer (NEFT/RTGS/IMPS)', 'Credit Account']
const STATUS_VARIANT = {
  Approved: 'success',
  Pending: 'warning',
  Rejected: 'danger',
  Reimbursed: 'primary',
  'Clarification Required': 'info',
}
// An approved claim that has been paid reads as "Reimbursed" to the employee. lifecycleStatus
// (new source of truth) is checked first; the old inference stays as a fallback for any row
// that somehow doesn't carry it.
const claimStatus = (expense) =>
  expense.lifecycleStatus === 'reimbursed' || (expense.approvalStatus === 'Approved' && expense.paymentStatus === 'Paid')
    ? 'Reimbursed'
    : expense.approvalStatus
const needsClarification = (expense) =>
  expense.statusKey === 'clarification_requested' || expense.approvalStatus === 'Clarification Required'
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'Pending', label: 'Pending' },
  { key: 'Clarification Required', label: 'Clarification Required' },
  { key: 'Approved', label: 'Approved' },
  { key: 'Reimbursed', label: 'Reimbursed' },
  { key: 'Rejected', label: 'Rejected' },
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const friendly = (value) => (value && !UUID_RE.test(String(value)) ? value : '')
const todayIso = () => new Date().toISOString().slice(0, 10)

const emptyForm = () => ({
  category: '',
  description: '',
  amount: '',
  expenseDate: todayIso(),
  paymentMode: '',
})

function DetailModal({ expense, onClose, onUpdate, canEdit }) {
  const showUpdate = expense && needsClarification(expense) && canEdit
  return (
    <Modal
      isOpen={Boolean(expense)}
      onClose={onClose}
      title="Expense claim"
      size="lg"
      footer={
        showUpdate ? (
          <>
            <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
            <Button type="button" onClick={() => onUpdate(expense)}>Update Expense</Button>
          </>
        ) : undefined
      }
    >
      {expense && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" value={expense.category || '—'} />
            <Field
              label="Status"
              value={<Badge variant={STATUS_VARIANT[claimStatus(expense)] || 'neutral'} dot>{claimStatus(expense)}</Badge>}
            />
            <Field label="Amount" value={formatCurrency(expense.amount)} />
            <Field label="Payment Mode" value={expense.paymentMode || '—'} />
            <Field label="Expense Date" value={formatDate(expense.expenseDate)} />
            <Field label="Submitted At" value={expense.createdAt ? formatDateTime(expense.createdAt) : '—'} />
          </div>
          <Field label="Description" value={expense.description || '—'} />
          <div>
            <p className="text-[0.7rem] text-neutral-400">Receipt</p>
            {expense.receiptUrl ? <div className="mt-1"><ExpenseProof expense={expense} /></div> : <p className="font-medium text-neutral-900">No receipt</p>}
          </div>
          {expense.approvalStatus !== 'Pending' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Reviewed By" value={friendly(expense.approverName) || '—'} />
              <Field label="Reviewed At" value={expense.reviewedAt ? formatDateTime(expense.reviewedAt) : expense.updatedAt ? formatDateTime(expense.updatedAt) : '—'} />
            </div>
          )}
          {expense.approvalStatus === 'Approved' && (
            <Field label="Reimbursement" value={expense.paymentStatus === 'Paid' ? 'Paid' : 'Pending'} />
          )}
          {expense.lifecycleStatus === 'reimbursed' && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-primary-100 bg-primary-50/60 p-3.5">
              <Field label="Reimbursed On" value={expense.reimbursedAt ? formatDateTime(expense.reimbursedAt) : '—'} />
              <Field label="Method" value={expense.reimbursementMethod || '—'} />
              {expense.reimbursementReference && <Field label="Reference" value={expense.reimbursementReference} />}
            </div>
          )}
          {needsClarification(expense) && expense.clarificationNote && (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <span className="font-semibold">Clarification requested:</span> {expense.clarificationNote}
            </div>
          )}
          {expense.approvalStatus === 'Rejected' && expense.clarificationNote && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700">
              <span className="font-semibold">Rejection reason:</span> {expense.clarificationNote}
            </div>
          )}
          <div className="border-t border-neutral-100 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">History</p>
            <ExpenseHistory expense={expense} />
          </div>
        </div>
      )}
    </Modal>
  )
}

function Field({ label, value }) {
  return (
    <div>
      <p className="text-[0.7rem] text-neutral-400">{label}</p>
      <div className="font-medium text-neutral-900">{value}</div>
    </div>
  )
}

export default function MyExpenses() {
  const { visible: fieldVisible } = useFormFieldSettings('expense')
  const { showToast } = useToast()
  const currentUser = useAuthStore((state) => state.currentUser)
  const { can } = usePermission()
  const canCreate = can('expenses', 'create')
  const canEdit = can('expenses', 'edit')
  const canDelete = can('expenses', 'delete')

  const demo = DEMO_EXPENSES_ENABLED
  const [expenses, setExpenses] = useState([])
  const [summaryExpenses, setSummaryExpenses] = useState([])
  const [categories, setCategories] = useState([])
  const [categoryNotice, setCategoryNotice] = useState('') // real mode: categories unavailable / error
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [filter, setFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [search, setSearch] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [formData, setFormData] = useState(emptyForm)
  const [receiptFile, setReceiptFile] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [detailExpense, setDetailExpense] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const { sortBy, sortOrder, toggleSort, sortParams } = useSortState()

  const load = useCallback(async () => {
    setIsLoading(true)
    setListError('')

    // Explicit demo mode (VITE_DEMO_DATA=true): local fixtures only, no API call.
    if (DEMO_EXPENSES_ENABLED) {
      setExpenses(demoExpensesResolved())
      setSummaryExpenses(demoExpensesResolved())
      setIsLoading(false)
      return
    }

    if (!currentUser?.id) {
      setIsLoading(false)
      return
    }

    // Real mode: the API is the only source. An empty list is a truthful empty state; a
    // failure shows the real error - neither falls back to demo data.
    const [result, summaryResult] = await Promise.all([
      listExpenses({ submitted_by: currentUser.id, ...sortParams }),
      loadSummaryRows(listExpenses, 'expenses', { submitted_by: currentUser.id }),
    ])
    if (summaryResult.success) setSummaryExpenses(summaryResult.expenses)
    if (!result.success) {
      setExpenses([])
      setListError(result.error)
      setIsLoading(false)
      return
    }
    setExpenses(result.expenses)
    setIsLoading(false)
  }, [currentUser?.id, sortParams])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    // Demo mode: demo categories only. Real mode: ONLY API categories - no demo fallback,
    // and a missing/empty list blocks real submission.
    if (demo) {
      setCategories(DEMO_EXPENSE_CATEGORIES)
      setCategoryNotice('')
      return
    }
    getExpenseCategories().then((result) => {
      if (!result.success) {
        setCategories([])
        setCategoryNotice(result.error)
        return
      }
      if (result.categories.length === 0) {
        setCategories([])
        setCategoryNotice('Expense categories are not available. Please try again later.')
        return
      }
      setCategories(result.categories)
      setCategoryNotice('')
    })
  }, [demo])

  const counts = useMemo(
    () => ({
      pending: summaryExpenses.filter((e) => e.approvalStatus === 'Pending').length,
      approved: summaryExpenses.filter((e) => e.approvalStatus === 'Approved').length,
      rejected: summaryExpenses.filter((e) => e.approvalStatus === 'Rejected').length,
      total: summaryExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    }),
    [summaryExpenses],
  )

  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return expenses.filter((e) => {
      if (filter !== 'all' && claimStatus(e) !== filter) return false
      if (!isWithinDateRange(e.expenseDate, dateFrom, dateTo)) return false
      if (!q) return true
      return `${e.category} ${e.description}`.toLowerCase().includes(q)
    })
  }, [expenses, filter, search, dateFrom, dateTo])

  const duplicate = useMemo(() => {
    const amount = money(formData.amount)
    if (!formData.category || amount <= 0 || !formData.expenseDate) return false
    return expenses.some(
      (e) =>
        e.approvalStatus === 'Pending' &&
        e.category === formData.category &&
        money(e.amount) === amount &&
        (e.expenseDate || '').slice(0, 10) === formData.expenseDate &&
        (e.description || '').trim() === formData.description.trim(),
    )
  }, [expenses, formData])

  // One key per NEW claim (not an edit/resubmit, which is a PATCH), generated when the form
  // opens and reused across retries of that same save - see createExpense's own comment for
  // why. A fresh key is generated for the next claim, and immediately on a 409
  // (IDEMPOTENCY_KEY_REUSED) so the next attempt isn't stuck reusing it.
  const createIdempotencyKeyRef = useRef(null)

  const openForm = () => {
    setEditTarget(null)
    setFormData(emptyForm())
    setReceiptFile(null)
    setFormError('')
    createIdempotencyKeyRef.current = crypto.randomUUID()
    setShowForm(true)
  }

  // Correct a clarification-requested claim - backend PATCH /expenses/{id} accepts this and
  // flips the status back to pending.
  const openEditForm = (expense) => {
    setEditTarget(expense)
    setFormData({
      category: expense.category || '',
      description: expense.description || '',
      amount: expense.amount ? String(money(expense.amount)) : '',
      expenseDate: (expense.expenseDate || todayIso()).slice(0, 10),
      paymentMode: expense.paymentMode || '',
    })
    setReceiptFile(null)
    setFormError('')
    setShowForm(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const amount = money(formData.amount)
    if (!formData.category) return setFormError('Choose an expense category.')
    if (!(amount > 0)) return setFormError('Enter an amount greater than zero.')
    if (fieldVisible('expenseDate') && !formData.expenseDate) return setFormError('Choose the expense date.')
    if (fieldVisible('expenseDate') && formData.expenseDate > todayIso()) return setFormError('The expense date cannot be in the future.')
    if (fieldVisible('description') && !formData.description.trim()) return setFormError('Add a short description of the expense.')

    setIsSubmitting(true)
    setFormError('')

    if (demo) {
      if (editTarget) {
        simulateDemoUpdateExpense(editTarget.id, {
          category: formData.category,
          description: formData.description,
          amount,
          expenseDate: formData.expenseDate,
          paymentMode: formData.paymentMode,
        })
        showToast({ title: 'Expense updated (demo)', message: 'The claim is back with the reviewer as Pending.' })
      } else {
        simulateDemoCreateExpense({ ...formData, amount, hasReceipt: Boolean(receiptFile) })
        showToast({ title: 'Expense submitted (demo)', message: 'Your claim is now pending approval.' })
      }
      setExpenses(demoExpensesResolved())
      setSummaryExpenses(demoExpensesResolved())
      setIsSubmitting(false)
      setShowForm(false)
      setEditTarget(null)
      return
    }

    if (categories.length === 0) {
      setFormError('Expense categories are not available yet — cannot submit.')
      setIsSubmitting(false)
      return
    }

    // Update an existing claim during clarification (backend flips it to pending on success).
    if (editTarget) {
      const updateResult = await updateExpense(editTarget.id, {
        category: formData.category,
        description: formData.description,
        amount,
        expenseDate: formData.expenseDate,
        paymentMode: formData.paymentMode,
      })
      if (!updateResult.success) {
        setFormError(updateResult.error)
        setIsSubmitting(false)
        return
      }
      if (receiptFile) {
        await uploadExpenseReceipt(editTarget.id, receiptFile)
      }
      setIsSubmitting(false)
      setShowForm(false)
      setEditTarget(null)
      showToast({ title: 'Expense updated', message: 'The claim has been resubmitted for review.' })
      load()
      return
    }

    // 1) Create the claim. 2) If a receipt was chosen, attach it via the dedicated
    // /expenses/{id}/receipt endpoint. A receipt failure does NOT re-create the claim -
    // it already exists - so we surface a truthful partial-success message.
    const result = await createExpense({
      category: formData.category,
      description: formData.description,
      amount,
      expenseDate: formData.expenseDate,
      paymentMode: formData.paymentMode,
    }, createIdempotencyKeyRef.current)
    if (!result.success) {
      if (result.code === 'IDEMPOTENCY_KEY_REUSED') createIdempotencyKeyRef.current = crypto.randomUUID()
      setFormError(result.error)
      setIsSubmitting(false)
      return
    }

    if (receiptFile) {
      const receiptResult = await uploadExpenseReceipt(result.expense.id, receiptFile)
      setIsSubmitting(false)
      setShowForm(false)
      if (!receiptResult.success) {
        showToast({
          title: 'Claim submitted, receipt not attached',
          message: 'Expense claim was submitted, but the receipt could not be uploaded.',
        })
      } else {
        showToast({ title: 'Expense submitted', message: 'Your claim is now pending approval.' })
      }
      load()
      return
    }

    setIsSubmitting(false)
    setShowForm(false)
    showToast({ title: 'Expense submitted', message: 'Your claim is now pending approval.' })
    load()
  }

  const handleCancel = async () => {
    if (!cancelTarget) return
    setIsCancelling(true)

    if (demo) {
      simulateDemoCancelExpense(cancelTarget.id)
      setExpenses(demoExpensesResolved())
      setSummaryExpenses(demoExpensesResolved())
      setIsCancelling(false)
      setCancelTarget(null)
      showToast({ title: 'Claim cancelled (demo)', message: 'The expense claim was withdrawn.' })
      return
    }

    const result = await deleteExpense(cancelTarget.id)
    setIsCancelling(false)
    if (!result.success) {
      showToast({ title: 'Cancel failed', message: result.error })
      return
    }
    setExpenses((current) => current.filter((e) => e.id !== cancelTarget.id))
    setSummaryExpenses((current) => current.filter((e) => e.id !== cancelTarget.id))
    setCancelTarget(null)
    showToast({ title: 'Claim cancelled', message: 'The expense claim was withdrawn.' })
  }

  return (
    <div className="listing-page space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Expenses</h1>
        {demo && <Badge variant="warning">Demo data</Badge>}
      </div>

      <ListOverview>
      <ListSummary loading={isLoading} className="grid-cols-2 lg:grid-cols-4">
        {[
          ['Pending Claims', counts.pending],
          ['Approved Claims', counts.approved],
          ['Rejected Claims', counts.rejected],
          ['Total Claimed', formatCurrency(counts.total)],
        ].map(([label, value]) => (
          <ListStatCard key={label} label={label} value={value} />
        ))}
      </ListSummary>
      </ListOverview>

      <Card className="p-0" bodyClassName="p-0">
        <div className="border-b border-neutral-100 px-5 py-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Expenses</h2>
            <div className="flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    filter === f.key ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <DateRangeFilter preset={datePreset} onPresetChange={setDatePreset} customFrom={customFrom} customTo={customTo} onCustomChange={({ from, to }) => { setCustomFrom(from); setCustomTo(to) }} requireApply className="w-44" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search category or description..."
                className="h-9 w-full sm:w-60 rounded-xl border border-neutral-100 bg-surface px-3.5 text-xs text-neutral-900 focus:border-primary-400 focus:bg-surface focus:outline-none"
              />
              {canCreate && (
                <Button onClick={openForm}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add Expense
                </Button>
              )}
            </div>
          </div>
        </div>
        {isLoading ? (
          <LoadingSpinner variant="table" minWidth="min-w-6xl" columns={["Date", "Category", "Description", "Amount", "Payment Mode", "Receipt", "Status", "Submitted On", "Actions"]} label="Loading your expense claims..." />
        ) : listError ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{listError}</p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={load}>Retry</Button>
          </div>
        ) : visible.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title={expenses.length === 0 ? 'No expense claims yet' : 'Nothing in this filter'}
              description={expenses.length === 0 ? 'Add a business expense and track its status here.' : 'Try a different status filter or search.'}
            />
          </div>
        ) : (
          <>
            {/* Desktop */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="listing-table w-full min-w-6xl text-left text-sm">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                    <SortableHeaderCell label="Date" sortKey="expense_date" sortBy={sortBy} sortOrder={sortOrder} onSort={toggleSort} className="px-6 py-6" />
                    <SortableHeaderCell label="Category" sortKey="category" sortBy={sortBy} sortOrder={sortOrder} onSort={toggleSort} className="px-6 py-6" />
                    <th className="px-6 py-6">Description</th>
                    <SortableHeaderCell label="Amount" sortKey="amount" sortBy={sortBy} sortOrder={sortOrder} onSort={toggleSort} align="right" className="px-6 py-6" />
                    <SortableHeaderCell label="Payment Mode" sortKey="payment_mode" sortBy={sortBy} sortOrder={sortOrder} onSort={toggleSort} className="px-6 py-6" />
                    <th className="px-6 py-6">Receipt</th>
                    {/* claimStatus() combines approval + payment status - not a single raw
                        backend field, so this stays non-sortable to avoid a mismatched key. */}
                    <th className="px-6 py-6">Status</th>
                    <SortableHeaderCell label="Submitted On" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={toggleSort} className="px-6 py-6" />
                    <th className="px-6 py-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {visible.map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => setDetailExpense(e)}
                      className="cursor-pointer transition-colors hover:bg-primary-50/30"
                    >
                      <td className="px-6 py-5 font-medium text-neutral-900">{formatDate(e.expenseDate)}</td>
                      <td className="px-6 py-5 text-neutral-600">{e.category || '—'}</td>
                      <td className="max-w-64 truncate px-6 py-5 text-neutral-600" title={e.description}>{e.description || '—'}</td>
                      <td className="px-6 py-5 text-right font-medium text-neutral-900">{formatCurrency(e.amount)}</td>
                      <td className="px-6 py-5 text-neutral-600">{e.paymentMode || '—'}</td>
                      <td className="px-6 py-3">
                        <span className={`text-xs ${e.receiptUrl ? 'text-neutral-600' : 'text-neutral-400'}`}>
                          {e.receiptUrl ? 'Uploaded' : 'No receipt'}
                        </span>
                      </td>
                      <td className="px-6 py-3"><Badge variant={STATUS_VARIANT[claimStatus(e)] || 'neutral'} dot>{claimStatus(e)}</Badge></td>
                      <td className="px-6 py-5 text-neutral-500">{e.createdAt ? formatDate(e.createdAt) : '—'}</td>
                      <td className="px-6 py-3" onClick={(event) => event.stopPropagation()}>
                        <ActionMenu items={[
                          { label: 'Details', icon: Eye, onClick: () => setDetailExpense(e) },
                          ...(needsClarification(e) && canEdit ? [{ label: 'Update', onClick: () => openEditForm(e) }] : []),
                          ...(e.approvalStatus === 'Pending' && canDelete ? [{ label: 'Cancel', onClick: () => setCancelTarget(e) }] : []),
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile */}
            <div className="divide-y divide-neutral-100 lg:hidden">
              {visible.map((e) => (
                <div key={e.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-neutral-900">{e.category || '—'}</p>
                      <p className="text-xs text-neutral-500">{formatDate(e.expenseDate)} · {e.paymentMode || '—'}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-neutral-900">{formatCurrency(e.amount)}</p>
                      <Badge variant={STATUS_VARIANT[claimStatus(e)] || 'neutral'} dot>{claimStatus(e)}</Badge>
                    </div>
                  </div>
                  {e.description && <p className="mt-2 text-xs text-neutral-500">{e.description}</p>}
                  <p className="mt-1 text-[0.7rem] text-neutral-400">{e.receiptUrl ? 'Receipt uploaded' : 'No receipt'}</p>
                  <div className="mt-3 flex justify-end">
                    <ActionMenu items={[
                      { label: 'Details', icon: Eye, onClick: () => setDetailExpense(e) },
                      ...(needsClarification(e) && canEdit ? [{ label: 'Update', onClick: () => openEditForm(e) }] : []),
                      ...(e.approvalStatus === 'Pending' && canDelete ? [{ label: 'Cancel', onClick: () => setCancelTarget(e) }] : []),
                    ]} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Add / Update Expense */}
      <Modal
        isOpen={showForm}
        onClose={() => {
          if (isSubmitting) return
          setShowForm(false)
          setEditTarget(null)
        }}
        title={editTarget ? 'Update Expense' : 'Add Expense'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {editTarget && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              {editTarget.clarificationNote
                ? `Clarification requested: ${editTarget.clarificationNote}`
                : 'Correct the details below.'}{' '}
              Saving resubmits the claim for review.
            </div>
          )}
          {formError && <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}
          {!demo && categoryNotice && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">{categoryNotice}</div>
          )}
          <ConfiguredField module="expense" name="category"><Select
            label="Expense Category"
            value={formData.category}
            onChange={(e) => setFormData((c) => ({ ...c, category: e.target.value }))}
            options={categories.map((cat) => ({ value: cat, label: cat }))}
            disabled={!demo && categories.length === 0}
            required
          /></ConfiguredField>
          <div className="grid grid-cols-2 gap-4">
            <ConfiguredField module="expense" name="amount"><Input
              label="Amount (₹)"
              type="number"
              min="1"
              step="any"
              value={formData.amount}
              onChange={(e) => setFormData((c) => ({ ...c, amount: e.target.value }))}
              required
            /></ConfiguredField>
            <ConfiguredField module="expense" name="expenseDate"><Input
              label="Expense Date"
              type="date"
              max={todayIso()}
              value={formData.expenseDate}
              onChange={(e) => setFormData((c) => ({ ...c, expenseDate: e.target.value }))}
              required
            /></ConfiguredField>
          </div>
          <ConfiguredField module="expense" name="paymentMode"><Select
            label="Payment Mode"
            value={formData.paymentMode}
            onChange={(e) => setFormData((c) => ({ ...c, paymentMode: e.target.value }))}
            options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
          /></ConfiguredField>
          <ConfiguredField module="expense" name="description"><Input
            label="Description / Purpose"
            as="textarea"
            value={formData.description}
            onChange={(e) => setFormData((c) => ({ ...c, description: e.target.value }))}
            placeholder="What was this expense for?"
            required
          /></ConfiguredField>
          <ConfiguredField module="expense" name="receiptUrl"><div>
            <label className="mb-1 block text-sm font-medium text-fg">Receipt / Proof (optional)</label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 p-4 text-center transition-colors hover:border-primary-500">
              <Upload className="size-7 text-neutral-400" aria-hidden="true" />
              <p className="text-sm text-neutral-500">{receiptFile ? receiptFile.name : 'Click to upload an image or PDF'}</p>
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} />
            </label>
          </div></ConfiguredField>
          {duplicate && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-700">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              A similar expense claim already exists.
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => { setShowForm(false); setEditTarget(null) }} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting} disabled={!demo && categories.length === 0}>
              {editTarget ? 'Resubmit for Review' : 'Submit Claim'}
            </Button>
          </div>
        </form>
      </Modal>

      <DetailModal
        expense={detailExpense}
        onClose={() => setDetailExpense(null)}
        canEdit={canEdit}
        onUpdate={(expense) => {
          setDetailExpense(null)
          openEditForm(expense)
        }}
      />

      <Modal isOpen={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="Cancel expense claim" size="md">
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            Withdraw this {cancelTarget ? `${cancelTarget.category} ` : ''}claim
            {cancelTarget ? ` for ${formatCurrency(cancelTarget.amount)}` : ''}? This cannot be undone.
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>Keep Claim</Button>
            <Button type="button" variant="danger" loading={isCancelling} onClick={handleCancel}>Cancel Claim</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
