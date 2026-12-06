import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import { ListOverview, ListSummary, ListStatCard as StatCard } from '../../components/ui/ListPresentation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, Edit, Eye, IndianRupee, PackageSearch, Plus, RotateCw, Search, Trash2 } from 'lucide-react'
import ActionMenu from '../../components/ui/ActionMenu'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import PaginationFooter from '../../components/ui/PaginationFooter'
import EntitySearchSelect from '../reports/components/EntitySearchSelect'
import { formatCurrency } from '../../utils/format'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import { DEMO_MODE } from '../../config/demoMode'
import { deletePurchase, getPurchasesSummary, listPurchases } from '../../api/purchases'
import LoadErrorNotice from '../../components/ui/LoadErrorNotice'
import { listSuppliers } from '../../api/suppliers'
import { deriveReceivingStatus, derivePaymentStatus, derivePurchaseOutstanding, derivePurchaseStatus, getPurchaseActions } from './purchaseHelpers'
import { DEMO_PURCHASES_ENABLED, demoPurchasesResolved, isDemoPurchase } from './purchaseDemoData'
import { purchasesViewQuery, readPurchasesView, rememberPurchasesView } from './purchaseListView'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const purchaseStatusFilterOptions = [
  { value: 'all', label: 'All Purchase Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]
const receivingStatusFilterOptions = [
  { value: 'all', label: 'All Receiving Statuses' },
  { value: 'not_received', label: 'Not Received' },
  { value: 'partially_received', label: 'Partially Received' },
  { value: 'fully_received', label: 'Fully Received' },
]
const paymentStatusFilterOptions = [
  { value: 'all', label: 'All Payment Statuses' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid' },
]
const sortOptions = [
  { value: 'recent', label: 'Recent' },
  { value: 'oldest', label: 'Oldest' },
]

export default function PurchaseInvoiceList() {
  const navigate = useNavigate()
  const isSalesPath = window.location.pathname.startsWith('/sales')
  const basePath = isSalesPath ? '/sales/purchases' : '/admin/purchases'

  const [purchases, setPurchases] = useState([])
  const [total, setTotal] = useState(0)
  // Totals over every page for the current filters (GET /purchases/summary).
  const [summary, setSummary] = useState({ data: null, error: '', loading: true })
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')

  // The view starts from the URL and is written back to it, so opening a purchase and returning keeps it.
  const [searchParams, setSearchParams] = useSearchParams()
  const [initialView] = useState(() => readPurchasesView(searchParams))
  const [search, setSearch] = useState(initialView.search)
  // The box is typed into freely; the server is asked 400 ms after the last key.
  const [searchTerm, setSearchTerm] = useState(initialView.search.trim())
  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(search.trim()), 400)
    return () => clearTimeout(timeout)
  }, [search])
  const [supplierFilter, setSupplierFilter] = useState(initialView.supplierFilter)
  const [supplierLabel, setSupplierLabel] = useState(initialView.supplierLabel)
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState(initialView.purchaseStatusFilter)
  const [receivingStatusFilter, setReceivingStatusFilter] = useState(initialView.receivingStatusFilter)
  const [paymentStatusFilter, setPaymentStatusFilter] = useState(initialView.paymentStatusFilter)
  const [sortFilter, setSortFilter] = useState(initialView.sortFilter)
  const [datePreset, setDatePreset] = useState(initialView.datePreset)
  const [customFrom, setCustomFrom] = useState(initialView.customFrom)
  const [customTo, setCustomTo] = useState(initialView.customTo)
  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])
  const appliedFilters = { supplierFilter, supplierLabel, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, datePreset, customFrom, customTo }
  const defaultFilters = { supplierFilter: 'all', supplierLabel: '', purchaseStatusFilter: 'all', receivingStatusFilter: 'all', paymentStatusFilter: 'all', sortFilter: 'recent', datePreset: 'all', customFrom: '', customTo: '' }
  const applyFilters = (next) => {
    setSupplierFilter(next.supplierFilter)
    setSupplierLabel(next.supplierFilter === 'all' ? '' : next.supplierLabel)
    setPurchaseStatusFilter(next.purchaseStatusFilter)
    setReceivingStatusFilter(next.receivingStatusFilter)
    setPaymentStatusFilter(next.paymentStatusFilter)
    setSortFilter(next.sortFilter)
    setDatePreset(next.datePreset)
    setCustomFrom(next.customFrom)
    setCustomTo(next.customTo)
  }
  // Column-header sorting (backend sort_by/sort_order, GET /purchases supports it) takes
  // priority over the existing Recent/Oldest toolbar control once a header is clicked; clearing
  // it (3rd click) falls back to that existing date-based default (purchase_date, newest first).
  const { sortBy: headerSortBy, sortOrder: headerSortOrder, toggleSort, sortParams } = useSortState(initialView)

  const handleSort = (field) => {
    toggleSort(field)
  }

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  // One page at a time from the server: page, page_size, search, sort, the supplier / status filters and the purchase date
  // range all go to GET /purchases.
  const serverSort = headerSortBy ? sortParams : { sort_by: 'purchase_date', sort_order: sortFilter === 'oldest' ? 'asc' : 'desc' }
  const filterKey = [searchTerm, supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, dateFrom, dateTo, serverSort.sort_by, serverSort.sort_order].join('|')
  // The page number belongs to the filters it was chosen under: any change of search, filter or sort is page 1 again
  // (computed, not an effect, so the old page is never requested with the new filters).
  const [pageState, setPageState] = useState({ page: initialView.page, key: filterKey })
  const page = pageState.key === filterKey ? pageState.page : 1
  const [pageSize, setPageSizeState] = useState(initialView.pageSize)
  const setPage = (next) => setPageState({ page: Math.max(1, next), key: filterKey })
  const setPageSize = (next) => { setPageSizeState(next); setPageState({ page: 1, key: filterKey }) }
  const requestSeq = useRef(0)

  const loadPurchases = useCallback(async () => {
    const request = ++requestSeq.current
    setIsLoading(true)
    setListError('')

    // Explicit demo split: demo mode (true OR empty) never calls the real API and never
    // appends demo rows to real results; empty demo mode is an intentional empty state.
    if (DEMO_MODE) {
      const all = DEMO_PURCHASES_ENABLED ? demoPurchasesResolved() : []
      const query = searchTerm.toLowerCase()
      const matching = all.filter((purchase) => (
        (!query || [purchase.invoiceNumber, purchase.purchaseNumber, purchase.supplierName].filter(Boolean).some((value) => String(value).toLowerCase().includes(query)))
        && (supplierFilter === 'all' || purchase.supplierId === supplierFilter)
        && (purchaseStatusFilter === 'all' || derivePurchaseStatus(purchase).key === purchaseStatusFilter)
        && (receivingStatusFilter === 'all' || deriveReceivingStatus(purchase).key === receivingStatusFilter)
        && (paymentStatusFilter === 'all' || derivePaymentStatus(purchase).key === paymentStatusFilter)
        && isWithinDateRange(purchase.purchaseDate || purchase.invoiceDate, dateFrom, dateTo)
      ))
      setPurchases(matching.slice((page - 1) * pageSize, page * pageSize))
      setTotal(matching.length)
      const live = matching.filter((purchase) => derivePurchaseStatus(purchase).key !== 'cancelled')
      setSummary({
        loading: false,
        error: '',
        data: {
          count: matching.length,
          totalValue: live.reduce((sum, purchase) => sum + (purchase.total || 0), 0),
          outstanding: live.reduce((sum, purchase) => sum + (derivePurchaseOutstanding(purchase) || 0), 0),
          pendingReceipts: live.filter((purchase) => ['confirmed'].includes(derivePurchaseStatus(purchase).key) && deriveReceivingStatus(purchase).key !== 'fully_received').length,
        },
      })
      setIsLoading(false)
      return
    }

    const result = await listPurchases({
      page,
      page_size: pageSize,
      search: searchTerm || undefined,
      supplier_id: supplierFilter === 'all' ? undefined : supplierFilter,
      status: purchaseStatusFilter,
      receiving_status: receivingStatusFilter,
      payment_status: paymentStatusFilter,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      ...serverSort,
    })
    // A slower answer for an earlier page / search must never overwrite the one the person is waiting for.
    if (request !== requestSeq.current) return
    if (!result.success) {
      setPurchases([])
      setTotal(0)
      setListError(result.error)
      setIsLoading(false)
      return
    }

    setPurchases(result.purchases)
    setTotal(result.total)
    setIsLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, filterKey])

  useEffect(() => {
    loadPurchases()
  }, [loadPurchases])

  // The overview cards: totals over every page for the same filters as the list (not the sort / page). A newer request wins.
  const summarySeq = useRef(0)
  const summaryKey = [searchTerm, supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, dateFrom, dateTo].join('|')
  const loadSummary = useCallback(async () => {
    if (DEMO_MODE) return
    const request = ++summarySeq.current
    setSummary((current) => ({ ...current, loading: true, error: '' }))
    const result = await getPurchasesSummary({
      search: searchTerm || undefined,
      supplier_id: supplierFilter === 'all' ? undefined : supplierFilter,
      status: purchaseStatusFilter,
      receiving_status: receivingStatusFilter,
      payment_status: paymentStatusFilter,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    })
    if (request !== summarySeq.current) return
    setSummary(result.success ? { data: result.summary, error: '', loading: false } : { data: null, error: result.error, loading: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryKey])
  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  const searchSuppliers = useCallback(async (query) => {
    const result = await listSuppliers({ search: query, page: 1, page_size: 25 })
    if (!result.success) throw new Error(result.error || 'Unable to load suppliers.')
    return result.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))
  }, [])

  const hasActiveFilter = Boolean(searchTerm) || supplierFilter !== 'all' || purchaseStatusFilter !== 'all' || receivingStatusFilter !== 'all' || paymentStatusFilter !== 'all' || datePreset !== 'all'
  const viewQuery = purchasesViewQuery({
    search, supplierFilter, supplierLabel, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, datePreset, customFrom, customTo,
    sortBy: headerSortBy,
    sortOrder: headerSortOrder,
    page,
    pageSize,
  })
  useEffect(() => {
    rememberPurchasesView(basePath, viewQuery)
    if (searchParams.toString() !== viewQuery) setSearchParams(viewQuery, { replace: true })
  }, [basePath, viewQuery, searchParams, setSearchParams])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    setDeleteError('')

    if (isDemoPurchase(deleteTarget.id)) {
      setPurchases((current) => current.filter((purchase) => purchase.id !== deleteTarget.id))
      setTotal((current) => Math.max(0, current - 1))
      setIsDeleting(false)
      setDeleteTarget(null)
      return
    }

    const result = await deletePurchase(deleteTarget.id)

    if (!result.success) {
      setDeleteError(result.error)
      setIsDeleting(false)
      return
    }

    setIsDeleting(false)
    setDeleteTarget(null)
    loadPurchases()
    loadSummary()
  }

  return (
    <div className="listing-page space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Purchases</h1>
      </div>

      <ListOverview>
      {summary.error && <LoadErrorNotice className="mb-3" message={`Couldn't load the totals. ${summary.error}`} onRetry={loadSummary} />}
      <ListSummary loading={summary.loading && !summary.data} className="grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ClipboardList} iconVariant="primary" label="Total Purchases" value={summary.data ? summary.data.count : '—'} />
        <StatCard icon={IndianRupee} iconVariant="info" label="Total Purchase Value" value={summary.data ? formatCurrency(summary.data.totalValue) : '—'} />
        <StatCard icon={IndianRupee} iconVariant="warning" label="Outstanding Payable" value={summary.data ? formatCurrency(summary.data.outstanding) : '—'} />
        <StatCard icon={PackageSearch} iconVariant="success" label="Pending Receipts" value={summary.data ? summary.data.pendingReceipts : '—'} />
      </ListSummary>
      </ListOverview>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-neutral-100 px-5 py-5">
          <div className="flex flex-col flex-wrap gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Purchases</h2>
              <p className="mt-1 text-xs text-neutral-400">Track what you buy from suppliers, end to end.</p>
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search Purchase # / Supplier / Reference"
                  className="h-9 w-full rounded-xl border border-neutral-100 bg-surface py-1.5 pl-10 pr-4 text-xs text-neutral-700 shadow-(--shadow-xs) transition-all placeholder:text-neutral-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                />
              </div>
              <ListFilterPanel title="Filter Purchases" applied={appliedFilters} defaults={defaultFilters} onApply={applyFilters} ignoreKeys={['sortFilter', 'supplierLabel']}>
                {({ draft, set, errors }) => (
                  <>
                    <div className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Supplier
                      <EntitySearchSelect
                        value={draft.supplierFilter === 'all' ? '' : draft.supplierFilter}
                        selectedLabel={draft.supplierLabel}
                        onChange={(value, label) => set({ supplierFilter: value || 'all', supplierLabel: label || '' })}
                        fetchOptions={searchSuppliers}
                        placeholder="All Suppliers"
                        className="w-full"
                      />
                    </div>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Purchase Status
                      <Select options={purchaseStatusFilterOptions} value={draft.purchaseStatusFilter} onChange={(event) => set('purchaseStatusFilter', event.target.value)} />
                    </label>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Receiving Status
                      <Select options={receivingStatusFilterOptions} value={draft.receivingStatusFilter} onChange={(event) => set('receivingStatusFilter', event.target.value)} />
                    </label>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Payment Status
                      <Select options={paymentStatusFilterOptions} value={draft.paymentStatusFilter} onChange={(event) => set('paymentStatusFilter', event.target.value)} />
                    </label>
                    <FilterDateRange label="Purchase Date" draft={draft} set={set} errors={errors} />
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Sort By
                      <Select options={sortOptions} value={draft.sortFilter} onChange={(event) => set('sortFilter', event.target.value)} />
                    </label>
                  </>
                )}
              </ListFilterPanel>
              <Button type="button" onClick={() => navigate(`${basePath}/create`)}>
              <Plus className="size-4" aria-hidden="true" />
              Create Purchase
            </Button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {listError ? (
            <div className="p-10 text-center">
              <p className="text-sm text-red-600">{listError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={loadPurchases}>
                <RotateCw className="size-4" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <LoadingSpinner variant="table" minWidth="min-w-6xl" columns={["Purchase #", "Supplier", "Purchase Date", "Warehouse", "Grand Total", "Receiving Status", "Payment Status", "Purchase Status", ""]} label="Loading purchases..." />
          ) : total === 0 && !hasActiveFilter ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-neutral-900">No purchases yet</p>
              <p className="mt-1 text-xs text-neutral-400">Create your first purchase to start tracking supplier buying.</p>
              <Button type="button" className="mt-4" onClick={() => navigate(`${basePath}/create`)}>
                <Plus className="size-4" aria-hidden="true" />
                Create Purchase
              </Button>
            </div>
          ) : purchases.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No purchases match the selected filters.</p>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-3 p-4 md:hidden">
                {purchases.map((purchase) => {
                  const purchaseStatus = derivePurchaseStatus(purchase)
                  const receiving = deriveReceivingStatus(purchase)
                  const payment = derivePaymentStatus(purchase)
                  return (
                    <div
                      key={purchase.id}
                      className="rounded-xl border border-neutral-100 bg-surface p-4 shadow-(--shadow-xs)"
                      onClick={() => navigate(`${basePath}/${purchase.id}`)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-primary-700">
                            {purchase.purchaseNumber || purchase.invoiceNumber || '—'}
                            {isDemoPurchase(purchase.id) && (
                              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-amber-700">Demo</span>
                            )}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            {purchase.supplierName || '—'}
                            {purchase.purchaseNumber && purchase.invoiceNumber ? ` · Ref: ${purchase.invoiceNumber}` : ''}
                          </p>
                        </div>
                        <Badge variant={purchaseStatus.variant}>{purchaseStatus.label}</Badge>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div><p className="text-xs text-neutral-400">Grand Total</p><p className="font-medium text-neutral-800">{formatCurrency(purchase.total)}</p></div>
                        <div><p className="text-xs text-neutral-400">Date</p><p className="text-neutral-700">{formatDate(purchase.purchaseDate || purchase.invoiceDate)}</p></div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <Badge variant={receiving.variant}>{receiving.label}</Badge>
                        <Badge variant={payment.variant}>{payment.label}</Badge>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop table */}
              <table className="listing-table hidden w-full min-w-6xl text-left text-sm md:table">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                    <SortableHeaderCell label="Purchase #" sortKey="purchase_number" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400" />
                    <SortableHeaderCell label="Supplier" sortKey="supplier" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400" />
                    <SortableHeaderCell label="Purchase Date" sortKey="purchase_date" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400" />
                    {/* Not server-sortable - GET /purchase-invoices has no "warehouse" sort_by field */}
                    <SortableHeaderCell label="Warehouse" sortable={false} className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400" />
                    <SortableHeaderCell label="Grand Total" sortKey="total" sortBy={headerSortBy} sortOrder={headerSortOrder} onSort={handleSort} align="right" className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400" />
                    <th className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold text-neutral-400">Receiving Status</th>
                    <th className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold text-neutral-400">Payment Status</th>
                    <th className="whitespace-nowrap px-6 py-6 text-[0.68rem] font-semibold text-neutral-400">Purchase Status</th>
                    <th className="w-12 px-6 py-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {purchases.map((purchase) => {
                    const purchaseStatus = derivePurchaseStatus(purchase)
                    const receiving = deriveReceivingStatus(purchase)
                    const payment = derivePaymentStatus(purchase)
                    const actions = getPurchaseActions(purchase)
                    return (
                      <tr key={purchase.id} className="cursor-pointer transition-colors hover:bg-primary-50/30" onClick={() => navigate(`${basePath}/${purchase.id}`)}>
                        <td className="whitespace-nowrap px-6 py-5">
                          <span className="font-medium text-primary-700">
                            {purchase.purchaseNumber || purchase.invoiceNumber || '—'}
                            {isDemoPurchase(purchase.id) && (
                              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-amber-700">Demo</span>
                            )}
                          </span>
                          {purchase.purchaseNumber && purchase.invoiceNumber && (
                            <p className="mt-0.5 text-3xs text-neutral-400">Ref: {purchase.invoiceNumber}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-6 py-5 text-neutral-800">{purchase.supplierName || '—'}</td>
                        <td className="whitespace-nowrap px-6 py-5 text-neutral-500">{formatDate(purchase.purchaseDate || purchase.invoiceDate)}</td>
                        <td className="whitespace-nowrap px-6 py-5 text-neutral-600">{purchase.warehouseName || '—'}</td>
                        <td className="whitespace-nowrap px-6 py-5 text-right font-medium text-neutral-900">{formatCurrency(purchase.total)}</td>
                        <td className="whitespace-nowrap px-6 py-5"><Badge variant={receiving.variant}>{receiving.label}</Badge></td>
                        <td className="whitespace-nowrap px-6 py-5"><Badge variant={payment.variant} dot>{payment.label}</Badge></td>
                        <td className="whitespace-nowrap px-6 py-5"><Badge variant={purchaseStatus.variant}>{purchaseStatus.label}</Badge></td>
                        <td className="px-6 py-5 text-right" onClick={(event) => event.stopPropagation()}>
                          <ActionMenu
                            items={[
                              { label: 'View', icon: Eye, onClick: () => navigate(`${basePath}/${purchase.id}`) },
                              ...(actions.includes('edit') ? [{ label: 'Edit', icon: Edit, onClick: () => navigate(`${basePath}/${purchase.id}/edit`) }] : []),
                              ...(actions.includes('delete') ? [{ label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleteTarget(purchase) }] : []),
                            ]}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
        {/* Outside the horizontally scrolling area, so the footer stays put when the wide table is scrolled. */}
        {!listError && !isLoading && total > 0 && (
          <PaginationFooter page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
        )}
      </Card>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (isDeleting) return
          setDeleteError('')
          setDeleteTarget(null)
        }}
        title="Delete Purchase"
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            Delete purchase {deleteTarget?.purchaseNumber || deleteTarget?.invoiceNumber || 'this purchase'}? This cannot be undone.
          </p>
          {deleteError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{deleteError}</div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" loading={isDeleting} onClick={handleConfirmDelete}>
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
