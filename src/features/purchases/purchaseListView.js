import { PAGE_SIZE_CHOICES } from '../../components/ui/PaginationFooter'

// What the person is looking at on the Purchases list: page, rows, search, filters and sort. It is kept in the URL, so
// the browser's Back button and a refresh bring it back; the purchase screens' own "Back" buttons use purchasesListPath.
const DEFAULT_VIEW = {
  search: '',
  supplierFilter: 'all',
  supplierLabel: '',
  purchaseStatusFilter: 'all',
  receivingStatusFilter: 'all',
  paymentStatusFilter: 'all',
  sortFilter: 'recent',
  datePreset: 'all',
  customFrom: '',
  customTo: '',
  sortBy: null,
  sortOrder: 'asc',
  page: 1,
  pageSize: 25,
}

const URL_NAMES = {
  search: 'q',
  supplierFilter: 'supplier',
  supplierLabel: 'supplier_name',
  purchaseStatusFilter: 'status',
  receivingStatusFilter: 'receiving',
  paymentStatusFilter: 'payment',
  sortFilter: 'order',
  datePreset: 'period',
  customFrom: 'from',
  customTo: 'to',
  sortBy: 'sort',
  sortOrder: 'dir',
  page: 'page',
  pageSize: 'rows',
}

// The column headers that sort on the server; anything else typed into the URL is ignored.
const SORT_KEYS = ['purchase_number', 'supplier', 'purchase_date', 'total']

export function readPurchasesView(params) {
  const view = { ...DEFAULT_VIEW }
  Object.entries(URL_NAMES).forEach(([key, name]) => {
    const value = params.get(name)
    if (value !== null) view[key] = value
  })
  view.page = Math.max(1, Math.floor(Number(view.page)) || 1)
  view.pageSize = PAGE_SIZE_CHOICES.includes(Number(view.pageSize)) ? Number(view.pageSize) : DEFAULT_VIEW.pageSize
  view.sortBy = SORT_KEYS.includes(view.sortBy) ? view.sortBy : null
  view.sortOrder = view.sortOrder === 'desc' ? 'desc' : 'asc'
  return view
}

// Only what differs from the default goes into the URL.
export function purchasesViewQuery(view) {
  const params = new URLSearchParams()
  Object.entries(URL_NAMES).forEach(([key, name]) => {
    if (key === 'sortOrder' && !view.sortBy) return
    const value = view[key]
    if (value !== null && value !== undefined && value !== '' && value !== DEFAULT_VIEW[key]) params.set(name, value)
  })
  return params.toString()
}

const lastQuery = new Map()

export function rememberPurchasesView(basePath, query) {
  lastQuery.set(basePath, query)
}

// Where "Back to Purchases" goes: the list as it was last seen.
export function purchasesListPath(basePath) {
  const query = lastQuery.get(basePath)
  return query ? `${basePath}?${query}` : basePath
}
