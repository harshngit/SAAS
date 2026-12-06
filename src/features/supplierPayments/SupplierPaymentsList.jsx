import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import PaginationFooter from '../../components/ui/PaginationFooter'
import { ListOverview, ListSummary, ListStatCard as StatCard } from '../../components/ui/ListPresentation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarClock, IndianRupee, Plus, Search, Users, Wallet } from 'lucide-react'
import ActionMenu from '../../components/ui/ActionMenu'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Select from '../../components/ui/Select'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import { useSummaryRows } from '../../hooks/useSummaryRows'
import { formatCurrency } from '../../utils/format'
import { usePermission } from '../../auth/usePermission'
import { DEMO_MODE } from '../../config/demoMode'
import { safeNumber } from '../purchases/purchaseHelpers'
import {
  isSameMonth,
  isWithinDays,
  PAYMENT_MODE_OPTIONS,
  paymentModeLabel,
  PAYMENT_SORT_OPTIONS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  paymentStatusMeta,
} from './supplierPaymentHelpers'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import {
  getSupplierPayments,
  paidThisMonth,
  recentPaymentsCount,
  suppliersPaidCount,
  totalPaid,
} from './supplierPaymentDemoData'
import RecordSupplierPaymentDrawer from './RecordSupplierPaymentDrawer'
import SupplierPaymentQuickView from './SupplierPaymentQuickView'
import { listSupplierPayments } from '../../api/supplierPayments'
import { listSuppliers } from '../../api/suppliers'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

// yyyy-MM-dd + 1 calendar day (local calendar math, no UTC shift).
function addOneDay(day) {
  const [y, m, d] = day.split('-').map(Number)
  const next = new Date(y, m - 1, d + 1)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
}

const DEFAULT_PAGE_SIZE = 25

// Fold demo + real into one row shape.
function toRow(payment, isDemo) {
  if (!isDemo) {
    return {
      id: payment.id,
      supplierId: payment.supplierId,
      paymentNumber: payment.paymentNumber,
      supplierName: payment.supplierName,
      paymentDate: payment.paymentDate,
      amount: payment.amount,
      allocatedAmount: payment.allocatedAmount,
      unallocatedAmount: payment.unallocatedAmount,
      paymentMode: payment.paymentMethod,
      reference: payment.reference,
      status: payment.status,
      allocations: payment.allocations,
      isDemo: false,
    }
  }
  const allocated = (payment.allocations || []).reduce((sum, line) => sum + safeNumber(line.amount), 0)
  return {
    id: payment.id,
    supplierId: payment.supplierId,
    paymentNumber: payment.paymentNumber,
    supplierName: payment.supplierName,
    paymentDate: payment.paymentDate,
    amount: payment.amount,
    allocatedAmount: payment.status === 'voided' ? 0 : allocated,
    unallocatedAmount: payment.status === 'voided' ? 0 : Math.max(safeNumber(payment.amount) - allocated, 0),
    paymentMode: payment.paymentMode,
    reference: payment.reference,
    status: payment.status,
    allocations: payment.allocations,
    isDemo: true,
  }
}

export default function SupplierPaymentsList() {
  const { can } = usePermission()
  const onAccounts = window.location.pathname.startsWith('/accounts')
  const invoiceBasePath = onAccounts ? '/accounts/supplier-invoices' : '/admin/supplier-invoices'
  const canCreate = DEMO_MODE || can('supplier_payments', 'create')

  const [search, setSearch] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('all')
  const [modeFilter, setModeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [sortFilter, setSortFilter] = useState('recent')
  const [recordOpen, setRecordOpen] = useState(false)
  const [quickViewId, setQuickViewId] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  // Column-header sorting (backend sort_by/sort_order, GET /supplier-payments supports it) takes
  // priority over the existing Recent/Oldest/Amount toolbar control, which only ever re-sorts
  // the already-fetched current page - see `filtered` below for how they compose.
  const { sortBy: headerSortBy, sortOrder: headerSortOrder, toggleSort, sortParams } = useSortState()

  const handleSort = (field) => {
    toggleSort(field)
    if (!DEMO_MODE) setPage(1)
  }

  const [realPayments, setRealPayments] = useState([])
  const [realSupplierOptions, setRealSupplierOptions] = useState([{ value: 'all', label: 'All Suppliers' }])
  const [realTotal, setRealTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(!DEMO_MODE)
  const [loadError, setLoadError] = useState('')
  const { rows: summaryPayments, error: summaryError } = useSummaryRows(listSupplierPayments, 'payments', !DEMO_MODE, refresh)

  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])

  // The drawer's Sort By (Recent / Oldest / Highest amount) is sent to the backend like a header sort, so it orders the whole result
  // before it is cut into pages. A clicked column header still wins.
  const effectiveSort = useMemo(() => {
    if (sortParams.sort_by) return sortParams
    if (sortFilter === 'amount') return { sort_by: 'amount', sort_order: 'desc' }
    return { sort_by: 'payment_date', sort_order: sortFilter === 'oldest' ? 'asc' : 'desc' }
  }, [sortParams, sortFilter])

  const appliedFilters = { supplierFilter, modeFilter, statusFilter, datePreset, customFrom, customTo, sortFilter }
  const defaultFilters = { supplierFilter: 'all', modeFilter: 'all', statusFilter: 'all', datePreset: 'all', customFrom: '', customTo: '', sortFilter: 'recent' }
  const applyFilters = (next) => {
    setSupplierFilter(next.supplierFilter)
    setModeFilter(next.modeFilter)
    setStatusFilter(next.statusFilter)
    setDatePreset(next.datePreset)
    setCustomFrom(next.customFrom)
    setCustomTo(next.customTo)
    setSortFilter(next.sortFilter)
    setPage(1)
  }

  const latestRequest = useLatestRequest()
  const loadReal = useCallback(async () => {
    const token = latestRequest.start()
    if (DEMO_MODE) return
    setIsLoading(true)
    setLoadError('')
    const result = await listSupplierPayments({
      page,
      page_size: pageSize,
      supplier_id: supplierFilter !== 'all' ? supplierFilter : undefined,
      status: statusFilter,
      payment_method: modeFilter,
      date_from: dateFrom || undefined,
      // The backend compares date_to as midnight, so a payment recorded later on the last day (a
      // timestamp such as 2026-11-19T08:07) is left out. Ask for one more day and drop the extra
      // day's rows below, so the last selected day is always included.
      date_to: dateTo ? addOneDay(dateTo) : undefined,
      search: search.trim() || undefined,
      ...effectiveSort,
    })
    if (!latestRequest.isLatest(token)) return
    setIsLoading(false)
    if (!result.success) {
      setRealPayments([])
      setRealTotal(0)
      setLoadError(result.error)
      return
    }
    const kept = dateTo ? result.payments.filter((payment) => String(payment.paymentDate || '').slice(0, 10) <= dateTo) : result.payments
    setRealPayments(kept)
    setRealTotal(Math.max(0, result.total - (result.payments.length - kept.length)))
  }, [latestRequest, page, pageSize, statusFilter, modeFilter, dateFrom, dateTo, search, supplierFilter, effectiveSort])

  useEffect(() => {
    loadReal()
  }, [loadReal, refresh])

  useEffect(() => {
    if (DEMO_MODE) return undefined
    let active = true
    listSuppliers().then((result) => {
      if (!active || !result.success) return
      setRealSupplierOptions([
        { value: 'all', label: 'All Suppliers' },
        ...result.suppliers
          .filter((supplier) => supplier?.id && (supplier.name || supplier.supplier_name))
          .map((supplier) => ({ value: String(supplier.id), label: supplier.name || supplier.supplier_name })),
      ])
    })
    return () => {
      active = false
    }
  }, [])

  /* eslint-disable react-hooks/exhaustive-deps */
  const demoPayments = useMemo(() => (DEMO_MODE ? getSupplierPayments() : []), [refresh])
  const demoStats = useMemo(
    () =>
      DEMO_MODE
        ? { total: totalPaid(), month: paidThisMonth(), suppliers: suppliersPaidCount(), recent: recentPaymentsCount() }
        : { total: 0, month: 0, suppliers: 0, recent: 0 },
    [refresh],
  )
  /* eslint-enable react-hooks/exhaustive-deps */

  const rows = useMemo(() => {
    const source = DEMO_MODE ? demoPayments : realPayments
    return source.map((payment) => toRow(payment, DEMO_MODE))
  }, [demoPayments, realPayments])

  const supplierOptions = useMemo(() => {
    if (!DEMO_MODE) return realSupplierOptions
    const suppliers = new Map()
    rows.forEach((row) => {
      const value = row.supplierId || row.supplierName
      if (value && !suppliers.has(value)) suppliers.set(value, row.supplierName || value)
    })
    return [{ value: 'all', label: 'All Suppliers' }, ...Array.from(suppliers, ([value, label]) => ({ value, label }))]
  }, [realSupplierOptions, rows])

  // Real mode filters are server-side; the Recent/Oldest/Amount toolbar sort remains
  // presentation-only over the current page. A clicked column header instead sorts via the
  // backend's sort_by/sort_order (see loadReal above) and takes priority once active.
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const out = DEMO_MODE
      ? rows.filter((payment) => {
          const matchesSearch =
            !query ||
            [payment.paymentNumber, payment.supplierName, payment.reference]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(query))
          const matchesSupplier = supplierFilter === 'all' || payment.supplierId === supplierFilter
          const matchesMode = modeFilter === 'all' || payment.paymentMode === modeFilter
          const matchesStatus = statusFilter === 'all' || payment.status === statusFilter
          const matchesDate = isWithinDateRange(payment.paymentDate, dateFrom, dateTo)
          return matchesSearch && matchesSupplier && matchesMode && matchesStatus && matchesDate
        })
      : rows

    if (!DEMO_MODE && headerSortBy) return out

    return out.sort((left, right) => {
      if (sortFilter === 'amount') return safeNumber(right.amount) - safeNumber(left.amount)
      const leftTime = new Date(left.paymentDate || 0).getTime()
      const rightTime = new Date(right.paymentDate || 0).getTime()
      return sortFilter === 'oldest' ? leftTime - rightTime : rightTime - leftTime
    })
  }, [rows, search, supplierFilter, modeFilter, statusFilter, dateFrom, dateTo, sortFilter, headerSortBy])

  // Header stats: demo -> demo ledger; real -> aggregate of the RECORDED payments on this page
  // (the backend has no supplier-payment summary endpoint, so this is page-scoped and labelled).
  const stats = useMemo(() => {
    if (DEMO_MODE) return demoStats
    if (!summaryPayments) return null
    const recorded = summaryPayments.filter((p) => p.status === 'recorded')
    return {
      total: recorded.reduce((sum, p) => sum + safeNumber(p.amount), 0),
      month: recorded.filter((p) => isSameMonth(p.paymentDate)).reduce((sum, p) => sum + safeNumber(p.amount), 0),
      suppliers: new Set(recorded.map((p) => p.supplierId)).size,
      recent: recorded.filter((p) => isWithinDays(p.paymentDate, 30)).length,
    }
  }, [demoStats, summaryPayments])

  const bump = () => setRefresh((value) => value + 1)
  
  return (
    <div className="listing-page space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Supplier Payments</h1>
      </div>

      <ListOverview>
      <ListSummary loading={isLoading} className="grid-cols-2 lg:grid-cols-4">
        <StatCard icon={IndianRupee} iconVariant="primary" label="Total Paid" value={stats ? formatCurrency(stats.total) : '—'} />
        <StatCard icon={Wallet} iconVariant="success" label="Payments This Month" value={stats ? formatCurrency(stats.month) : '—'} />
        <StatCard icon={Users} iconVariant="info" label="Suppliers Paid" value={stats?.suppliers ?? '—'} />
        <StatCard icon={CalendarClock} iconVariant="warning" label="Recent Payments" value={stats?.recent ?? '—'} />
      </ListSummary>
      </ListOverview>
      {summaryError && <p role="status" className="text-sm text-red-600">Summary: {summaryError}</p>}

      <Card className="overflow-hidden p-0">
        <div className="border-b border-neutral-100 px-5 py-5">
          <div className="flex flex-col flex-wrap gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Supplier Payments</h2>
              <p className="mt-1 text-xs text-neutral-400">When, how much, and against which invoices each supplier was paid.</p>
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    if (!DEMO_MODE) setPage(1)
                  }}
                  placeholder="Search Payment # / Supplier / Reference"
                  className="h-9 w-full rounded-xl border border-neutral-100 bg-surface py-1.5 pl-10 pr-4 text-xs text-neutral-700 shadow-(--shadow-xs) transition-all placeholder:text-neutral-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                />
              </div>
              <ListFilterPanel title="Filter Supplier Payments" applied={appliedFilters} defaults={defaultFilters} onApply={applyFilters} ignoreKeys={['sortFilter']}>
                {({ draft, set, errors }) => (
                  <>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Supplier
                      <Select options={supplierOptions} value={draft.supplierFilter} onChange={(event) => set('supplierFilter', event.target.value)} />
                    </label>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Payment Mode
                      <Select options={[{ value: 'all', label: 'All Modes' }, ...PAYMENT_MODE_OPTIONS]} value={draft.modeFilter} onChange={(event) => set('modeFilter', event.target.value)} />
                    </label>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Status
                      <Select options={PAYMENT_STATUS_FILTER_OPTIONS} value={draft.statusFilter} onChange={(event) => set('statusFilter', event.target.value)} />
                    </label>
                    <FilterDateRange label="Payment Date" draft={draft} set={set} errors={errors} />
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Sort By
                      <Select options={PAYMENT_SORT_OPTIONS} value={draft.sortFilter} onChange={(event) => set('sortFilter', event.target.value)} />
                    </label>
                  </>
                )}
              </ListFilterPanel>
              {canCreate && (
              <Button type="button" onClick={() => setRecordOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Create Payment
              </Button>
            )}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? (
            <LoadingSpinner variant="table" minWidth="min-w-4xl" columns={["Payment #", "Supplier", "Payment Date", "Amount", "Allocated", "Unallocated", "Method", "Status", ""]} label="Loading supplier payments..." />
          ) : loadError ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-600">{loadError}</p>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={loadReal}>Retry</Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No supplier payments recorded yet.</p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No payments match the selected filters.</p>
          ) : (
            <table className="listing-table w-full min-w-4xl text-left text-sm">
              <thead>
                <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                  <SortableHeaderCell label="Payment #" sortKey="payment_number" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Supplier" sortKey="supplier" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Payment Date" sortKey="payment_date" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Amount" sortKey="amount" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} align="right" className="whitespace-nowrap px-6 py-6" />
                  <th className="whitespace-nowrap px-6 py-6 text-right">Allocated</th>
                  <th className="whitespace-nowrap px-6 py-6 text-right">Unallocated</th>
                  <SortableHeaderCell label="Method" sortKey="payment_method" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Status" sortKey="status" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <th className="w-12 px-6 py-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map((payment) => {
                  const status = paymentStatusMeta(payment.status)
                  return (
                    <tr key={payment.id} className="cursor-pointer transition-colors hover:bg-primary-50/30" onClick={() => setQuickViewId(payment.id)}>
                      <td className="whitespace-nowrap px-6 py-5 font-medium text-primary-700">
                        {payment.paymentNumber}
                        {payment.isDemo && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-amber-700">Demo</span>}
                      </td>
                      <td className="whitespace-nowrap px-6 py-5 text-neutral-800">{payment.supplierName}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-neutral-500">{formatDate(payment.paymentDate)}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-right font-medium text-neutral-900">{formatCurrency(payment.amount)}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-right text-neutral-700">{formatCurrency(payment.allocatedAmount)}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-right text-neutral-700">{formatCurrency(payment.unallocatedAmount)}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-neutral-600">{paymentModeLabel(payment.paymentMode)}</td>
                      <td className="whitespace-nowrap px-6 py-5"><Badge variant={status.variant}>{status.label}</Badge></td>
                      <td className="px-6 py-5 text-right" onClick={(event) => event.stopPropagation()}>
                        <ActionMenu items={[{ label: 'View', onClick: () => setQuickViewId(payment.id) }]} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {!DEMO_MODE && !isLoading && !loadError && (
          <PaginationFooter page={page} pageSize={pageSize} total={realTotal} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1) }} />
        )}
      </Card>

      <RecordSupplierPaymentDrawer isOpen={recordOpen} onClose={() => setRecordOpen(false)} onRecorded={bump} preset={null} />

      <SupplierPaymentQuickView
        paymentId={quickViewId}
        isOpen={Boolean(quickViewId)}
        onClose={() => setQuickViewId(null)}
        onVoided={bump}
        invoiceBasePath={invoiceBasePath}
        supplierBasePath={onAccounts ? null : '/admin/suppliers'}
      />
    </div>
  )
}
