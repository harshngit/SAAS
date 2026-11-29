import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import { ListOverview, ListSummary, ListStatCard as StatCard } from '../../components/ui/ListPresentation'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { fetchAllPages } from '../../hooks/useFullListWhen'
import PaginationFooter, { usePageSlice } from '../../components/ui/PaginationFooter'
import { formatCurrency } from '../../utils/format'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import { DEMO_MODE } from '../../config/demoMode'
import { deletePurchase, listPurchases } from '../../api/purchases'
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
  const [summaryPurchases, setSummaryPurchases] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')

  // The view starts from the URL and is written back to it, so opening a purchase and returning keeps it.
  const [searchParams, setSearchParams] = useSearchParams()
  const [initialView] = useState(() => readPurchasesView(searchParams))
  const [search, setSearch] = useState(initialView.search)
  const [supplierFilter, setSupplierFilter] = useState(initialView.supplierFilter)
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState(initialView.purchaseStatusFilter)
  const [receivingStatusFilter, setReceivingStatusFilter] = useState(initialView.receivingStatusFilter)
  const [paymentStatusFilter, setPaymentStatusFilter] = useState(initialView.paymentStatusFilter)
  const [sortFilter, setSortFilter] = useState(initialView.sortFilter)
  const [datePreset, setDatePreset] = useState(initialView.datePreset)
  const [customFrom, setCustomFrom] = useState(initialView.customFrom)
  const [customTo, setCustomTo] = useState(initialView.customTo)
  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])
  const appliedFilters = { supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, datePreset, customFrom, customTo }
  const defaultFilters = { supplierFilter: 'all', purchaseStatusFilter: 'all', receivingStatusFilter: 'all', paymentStatusFilter: 'all', sortFilter: 'recent', datePreset: 'all', customFrom: '', customTo: '' }
  const applyFilters = (next) => {
    setSupplierFilter(next.supplierFilter)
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
  // it (3rd click) falls back to that existing date-based default - see filteredPurchases below.
  const { sortBy: headerSortBy, sortOrder: headerSortOrder, toggleSort, sortParams } = useSortState(initialView)

  const handleSort = (field) => {
    toggleSort(field)
  }

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const loadPurchases = useCallback(async () => {
    setIsLoading(true)
    setListError('')

    // Explicit demo split: demo mode (true OR empty) never calls the real API and never
    // appends demo rows to real results; empty demo mode is an intentional empty state.
    if (DEMO_MODE) {
      setPurchases(DEMO_PURCHASES_ENABLED ? demoPurchasesResolved() : [])
      setSummaryPurchases(DEMO_PURCHASES_ENABLED ? demoPurchasesResolved() : [])
      setIsLoading(false)
      return
    }

    // GET /purchases returns only 10 rows unless a page is asked for, so the list and the summary
    // cards both read every page (100 per request) - otherwise only the 10 newest purchases ever
    // appeared and every filter, search and total worked on that slice.
    const loadEvery = (extra) => fetchAllPages(async (pageNumber, size) => {
      const response = await listPurchases({ ...extra, page: pageNumber, page_size: size })
      return response.success ? { success: true, rows: response.purchases, total: response.total } : response
    })
    const [result, summaryResult] = await Promise.all([loadEvery(sortParams), loadEvery({})])
    if (summaryResult.success) setSummaryPurchases(summaryResult.rows)
    if (!result.success) {
      setPurchases([])
      setListError(result.error)
      setIsLoading(false)
      return
    }

    setPurchases(result.rows)
    setIsLoading(false)
  }, [sortParams])

  useEffect(() => {
    loadPurchases()
  }, [loadPurchases])

  const supplierOptions = useMemo(() => {
    const names = [...new Set(purchases.map((purchase) => purchase.supplierName).filter(Boolean))]
    return [{ value: 'all', label: 'All Suppliers' }, ...names.map((name) => ({ value: name, label: name }))]
  }, [purchases])

  const filteredPurchases = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = purchases.filter((purchase) => {
      const matchesSearch =
        !query ||
        [purchase.invoiceNumber, purchase.purchaseNumber, purchase.supplierName]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
      const matchesSupplier = supplierFilter === 'all' || purchase.supplierName === supplierFilter
      const matchesPurchaseStatus = purchaseStatusFilter === 'all' || derivePurchaseStatus(purchase).key === purchaseStatusFilter
      const matchesReceiving = receivingStatusFilter === 'all' || deriveReceivingStatus(purchase).key === receivingStatusFilter
      const matchesPayment = paymentStatusFilter === 'all' || derivePaymentStatus(purchase).key === paymentStatusFilter
      const matchesDate = isWithinDateRange(purchase.purchaseDate || purchase.invoiceDate, dateFrom, dateTo)
      return matchesSearch && matchesSupplier && matchesPurchaseStatus && matchesReceiving && matchesPayment && matchesDate
    })

    // A clicked column header already sorted this array via the backend's sort_by/sort_order -
    // keep that order (filter() is order-preserving) rather than re-sorting it by date here.
    if (headerSortBy) return filtered

    return filtered.sort((left, right) => {
      const leftTime = new Date(left.purchaseDate || left.invoiceDate || left.createdAt || 0).getTime()
      const rightTime = new Date(right.purchaseDate || right.invoiceDate || right.createdAt || 0).getTime()
      return sortFilter === 'oldest' ? leftTime - rightTime : rightTime - leftTime
    })
  }, [purchases, search, supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, dateFrom, dateTo, headerSortBy])

  // The list is loaded whole (every page of GET /purchases, 100 per request) because the status filters are derived
  // in the browser; it is shown 10 / 25 / 50 / 100 at a time. Any filter, search or sort change goes back to page 1.
  const pager = usePageSlice(filteredPurchases, {
    initialPageSize: initialView.pageSize,
    initialPage: initialView.page,
    resetKey: [search, supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, datePreset, customFrom, customTo, headerSortBy, headerSortOrder].join('|'),
  })

  const viewQuery = purchasesViewQuery({
    search, supplierFilter, purchaseStatusFilter, receivingStatusFilter, paymentStatusFilter, sortFilter, datePreset, customFrom, customTo,
    sortBy: headerSortBy,
    sortOrder: headerSortOrder,
    // Until the rows are in, the page can't be checked against them: keep the one asked for.
    page: isLoading || listError ? pager.requestedPage : pager.page,
    pageSize: pager.pageSize,
  })
  useEffect(() => {
    rememberPurchasesView(basePath, viewQuery)
    if (searchParams.toString() !== viewQuery) setSearchParams(viewQuery, { replace: true })
  }, [basePath, viewQuery, searchParams, setSearchParams])

  const stats = useMemo(() => {
    const totalValue = summaryPurchases.reduce((sum, purchase) => sum + (purchase.total || 0), 0)
    const outstanding = summaryPurchases.reduce((sum, purchase) => sum + derivePurchaseOutstanding(purchase), 0)
    const pendingReceipts = summaryPurchases.filter((purchase) => {
      const status = derivePurchaseStatus(purchase).key
      const receiving = deriveReceivingStatus(purchase).key
      return (status === 'confirmed' || status === 'closed') && receiving !== 'fully_received'
    }).length
    return { total: summaryPurchases.length, totalValue, outstanding, pendingReceipts }
  }, [summaryPurchases])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    setDeleteError('')

    if (isDemoPurchase(deleteTarget.id)) {
      setPurchases((current) => current.filter((purchase) => purchase.id !== deleteTarget.id))
      setSummaryPurchases((current) => current.filter((purchase) => purchase.id !== deleteTarget.id))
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
  }

  return (
    <div className="listing-page space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Purchases</h1>
      </div>

      <ListOverview>
      <ListSummary loading={isLoading} className="grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ClipboardList} iconVariant="primary" label="Total Purchases" value={stats.total} />
        <StatCard icon={IndianRupee} iconVariant="info" label="Total Purchase Value" value={formatCurrency(stats.totalValue)} />
        <StatCard icon={IndianRupee} iconVariant="warning" label="Outstanding Payable" value={formatCurrency(stats.outstanding)} />
        <StatCard icon={PackageSearch} iconVariant="success" label="Pending Receipts" value={stats.pendingReceipts} />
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
              <ListFilterPanel title="Filter Purchases" applied={appliedFilters} defaults={defaultFilters} onApply={applyFilters} ignoreKeys={['sortFilter']}>
                {({ draft, set, errors }) => (
                  <>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Supplier
                      <Select options={supplierOptions} value={draft.supplierFilter} onChange={(event) => set('supplierFilter', event.target.value)} />
                    </label>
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
          ) : purchases.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-neutral-900">No purchases yet</p>
              <p className="mt-1 text-xs text-neutral-400">Create your first purchase to start tracking supplier buying.</p>
              <Button type="button" className="mt-4" onClick={() => navigate(`${basePath}/create`)}>
                <Plus className="size-4" aria-hidden="true" />
                Create Purchase
              </Button>
            </div>
          ) : filteredPurchases.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No purchases match the selected filters.</p>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-3 p-4 md:hidden">
                {pager.rows.map((purchase) => {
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
                  {pager.rows.map((purchase) => {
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
        {!listError && !isLoading && filteredPurchases.length > 0 && (
          <PaginationFooter page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} />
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
