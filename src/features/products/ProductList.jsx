import { SkeletonValue } from '../../components/ui/Skeleton'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import { useToast } from '../../components/ui/toastContext'
import { isRefusedSave } from '../../hooks/useStagedUploads'
import { loadSummaryRows } from '../../utils/listSummary'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Edit, Eye, Package, Plus, Power, RotateCw, ScanBarcode, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import ActionMenu from '../../components/ui/ActionMenu'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import DateRangeFilter from '../../components/ui/DateRangeFilter'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import { listCategories } from '../../api/categories'
import { exportRowsToExcel } from '../../utils/exportToExcel'
import { listSuppliers } from '../../api/suppliers'
import { addProductAttachments, createProduct, deleteProduct, getProduct, listProducts, updateProduct } from '../../api/products'
import { getFileUrl } from '../../api/files'
import { formatCurrency } from '../../utils/format'
import { normalizeApiProduct } from './productUtils'
import ProductForm from './ProductForm'

const productStatusTabs = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

function ProductThumbnail({ src, alt }) {
  const [hasError, setHasError] = useState(false)

  if (src && !hasError) {
    return (
      <img
        src={src}
        alt={alt}
        onError={() => setHasError(true)}
        className="size-9 shrink-0 rounded-full border border-neutral-100 object-cover"
      />
    )
  }

  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700 ring-1 ring-primary-100">
      <Package className="size-4" aria-hidden="true" />
    </div>
  )
}

export default function ProductList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const saveInFlight = useRef(false)
  const editLoading = useRef(false)
  const [products, setProducts] = useState([])
  const [summaryProducts, setSummaryProducts] = useState([])
  const updateProducts = (updater) => {
    setProducts(updater)
    setSummaryProducts(updater)
  }
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortFilter, setSortFilter] = useState('recent')
  const [datePreset, setDatePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [pageSize, setPageSize] = useState('10')
  const [page, setPage] = useState(1)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [categoryOptions, setCategoryOptions] = useState([])
  // Preferred Supplier name lookup for the list table - one extra listSuppliers() call per page
  // load (not per row), mirroring loadCategoryOptions below.
  const [supplierNameById, setSupplierNameById] = useState({})
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [statusProduct, setStatusProduct] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [formErrorFields, setFormErrorFields] = useState([])
  const [formFieldErrors, setFormFieldErrors] = useState({})
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [statusError, setStatusError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [barcodeInput, setBarcodeInput] = useState('')
  const [isScanningBarcode, setIsScanningBarcode] = useState(false)
  const [barcodeError, setBarcodeError] = useState('')
  const { sortBy, sortOrder, toggleSort } = useSortState()
  // The summary cards need the whole, unfiltered catalogue. It is loaded once (reusing the list request when no
  // filter is active) instead of on every list request.
  const summaryLoaded = useRef(false)

  const handleSort = (field) => {
    toggleSort(field)
    setPage(1)
  }

  const categoryFilterOptions = useMemo(
    () => [{ value: 'all', label: 'All categories' }, ...categoryOptions],
    [categoryOptions],
  )

  const loadCategoryOptions = useCallback(async () => {
    const result = await listCategories()

    if (!result.success) {
      return
    }

    // This filter mixes top-level categories and subcategories in one flat list - a bare
    // subcategory name here has no parent visible nearby (unlike the product rows, where the
    // category sits right above it), so it gets the "Parent › Sub" prefix for disambiguation.
    const byId = new Map(result.categories.map((category) => [category.id, category]))
    setCategoryOptions(
      result.categories
        .map((category) => {
          const name = category.name || category.category_name || ''
          const parentId = category.parent_id || category.parentId || ''
          const parentName = category.parent_name || (parentId ? byId.get(parentId)?.name : '') || ''
          return {
            value: String(category.id),
            label: parentId && parentName ? `${parentName} › ${name}` : name,
          }
        })
        .filter((option) => option.value && option.label),
    )
  }, [])

  const latestRequest = useLatestRequest()
  const loadProducts = useCallback(async ({ refreshSummary = false } = {}) => {
    const token = latestRequest.start()
    setIsLoading(true)
    setListError('')

    // The whole matching set is fetched once and paged / sorted in the browser, so sorting never re-fetches.
    const filtersAreDefault = !searchTerm.trim() && categoryFilter === 'all' && statusFilter === 'all'
    const result = await listProducts({
      search: searchTerm.trim() || undefined,
      category_id: categoryFilter === 'all' ? undefined : categoryFilter,
      is_active: statusFilter === 'all' ? undefined : statusFilter === 'active',
    })

    if (!latestRequest.isLatest(token)) return
    if (result.success && filtersAreDefault) {
      // Same data as the unfiltered summary: no second request.
      setSummaryProducts(result.products.map(normalizeApiProduct))
      summaryLoaded.current = true
    } else if (refreshSummary || !summaryLoaded.current) {
      const summaryResult = await loadSummaryRows(listProducts, 'products')
      if (summaryResult.success) {
        setSummaryProducts(summaryResult.products.map(normalizeApiProduct))
        summaryLoaded.current = true
      }
    }

    if (!result.success) {
      setProducts([])
      setListError(result.error)
      setIsLoading(false)
      return
    }

    setProducts(result.products.map((product) => normalizeApiProduct(product)))
    setIsLoading(false)
  }, [categoryFilter, latestRequest, searchTerm, statusFilter])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  useEffect(() => {
    loadCategoryOptions()
  }, [loadCategoryOptions])

  useEffect(() => {
    listSuppliers().then((result) => {
      if (!result.success) return
      setSupplierNameById(
        Object.fromEntries(
          result.suppliers
            .map((supplier) => [String(supplier.id), supplier.name || supplier.supplier_name || ''])
            .filter(([supplierId, name]) => supplierId && name),
        ),
      )
    })
  }, [])

  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()

    const filtered = products.filter((product) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          product.name,
          product.brand,
          product.sku,
          product.productId,
          product.categoryLabel || product.category,
          ...product.variants.map((variant) => variant.sku),
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedSearch))
      const matchesCategory =
        categoryFilter === 'all' || product.categoryId === categoryFilter || product.category === categoryFilter
      const matchesStatus = statusFilter === 'all' || product.status === statusFilter
      const matchesDate = isWithinDateRange(product.createdAt, dateFrom, dateTo)

      return matchesSearch && matchesCategory && matchesStatus && matchesDate
    })

    // A clicked column header wins; the Recent / Oldest filter only orders the list when no column is sorted.
    if (sortBy) {
      const direction = sortOrder === 'desc' ? -1 : 1
      const text = (value) => String(value ?? '').trim().toLowerCase()
      const priceOf = (product) => Number(product.price ?? product.variants?.[0]?.sellingPrice ?? 0) || 0
      const keyOf = {
        name: (product) => text(product.name),
        brand: (product) => text(product.brand),
        category: (product) => text(product.categoryLabel || product.category),
        price: priceOf,
        is_active: (product) => (product.status === 'active' ? 0 : 1),
      }[sortBy]
      if (keyOf) {
        return filtered.sort((left, right) => {
          const a = keyOf(left)
          const b = keyOf(right)
          const order = typeof a === 'number' ? a - b : a.localeCompare(b, undefined, { numeric: true })
          return order * direction
        })
      }
    }

    return filtered.sort((left, right) => {
      const leftTime = new Date(left.createdAt || 0).getTime()
      const rightTime = new Date(right.createdAt || 0).getTime()

      return sortFilter === 'oldest' ? leftTime - rightTime : rightTime - leftTime
    })
  }, [categoryFilter, products, searchTerm, sortBy, sortOrder, sortFilter, statusFilter, dateFrom, dateTo])

  const productSummary = useMemo(() => ({
    total: summaryProducts.length,
    active: summaryProducts.filter((product) => product.status === 'active').length,
    inactive: summaryProducts.filter((product) => product.status !== 'active').length,
    value: summaryProducts.reduce((sum, product) => sum + Number(product.price ?? product.variants?.[0]?.sellingPrice ?? 0), 0),
  }), [summaryProducts])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / Number(pageSize)))
  const currentPage = Math.min(page, totalPages)
  const visibleProducts = filteredProducts.slice((currentPage - 1) * Number(pageSize), currentPage * Number(pageSize))
  const rangeStart = filteredProducts.length === 0 ? 0 : (currentPage - 1) * Number(pageSize) + 1
  const rangeEnd = Math.min(filteredProducts.length, currentPage * Number(pageSize))
  const allVisibleSelected = visibleProducts.length > 0 && visibleProducts.every((product) => selectedIds.includes(product.id))

  const toggleAllVisible = () => setSelectedIds((current) => allVisibleSelected
    ? current.filter((id) => !visibleProducts.some((product) => product.id === id))
    : [...new Set([...current, ...visibleProducts.map((product) => product.id)])])

  const exportProducts = (onlySelected = false) => {
    const rows = [['Product', 'Brand', 'Category', 'Variants', 'Price', 'Status'], ...filteredProducts.filter((product) => !onlySelected || selectedIds.includes(product.id)).map((product) => [product.name, product.brand, product.categoryLabel || product.category, product.variants.length, Number(product.price ?? product.variants?.[0]?.sellingPrice ?? 0) || 0, product.status])]
    exportRowsToExcel('products', rows, 'Products')
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.length || !window.confirm(`Delete ${selectedIds.length} selected product${selectedIds.length === 1 ? '' : 's'}?`)) return
    setIsDeleting(true)
    const results = await Promise.all(selectedIds.map((id) => deleteProduct(id)))
    const failed = results.find((result) => !result.success)
    if (failed) { setDeleteError(failed.error || 'Some products could not be deleted.'); setIsDeleting(false); return }
    updateProducts((current) => current.filter((product) => !selectedIds.includes(product.id))); setSelectedIds([]); setIsDeleting(false)
  }

  const handleAddProduct = () => {
    setEditingProduct(null)
    setFormError('')
    setFormErrorFields([])
    setFormFieldErrors({})
    setIsFormOpen(true)
  }

  // A list row is only a summary (no expiry/batch tracking, images, documents, weight...). Editing it directly
  // would save those back as blank or off, so the form always opens on the full product.
  const handleEditProduct = async (row) => {
    if (editLoading.current) return
    editLoading.current = true
    const result = await getProduct(row.id)
    editLoading.current = false
    if (!result.success) {
      showToast({ title: 'Could not open product', message: result.error, variant: 'error' })
      return
    }
    setEditingProduct(normalizeApiProduct(result.product))
    setFormError('')
    setFormErrorFields([])
    setFormFieldErrors({})
    setIsFormOpen(true)
  }

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return

    setIsDeleting(true)
    setDeleteError('')

    const result = await deleteProduct(deleteTarget.id)

    setIsDeleting(false)

    if (!result.success) {
      setDeleteError(result.error)
      return
    }

    updateProducts((current) => current.filter((product) => product.id !== deleteTarget.id))
    setDeleteTarget(null)
  }

  const handleSaveProduct = async (productData) => {
    // One click = one request: the ref flips synchronously, before React re-renders the disabled button.
    if (saveInFlight.current) return
    saveInFlight.current = true
    setIsSaving(true)
    setFormError('')
    setFormErrorFields([])
    setFormFieldErrors({})

    // One save = one product. Phases: create (the primary image is already uploaded - its /files/{id} is in the
    // body) -> attach the Other Attachments (they need the new product's id). The guard and the disabled button
    // stay on until the last phase ends, and POST /products is never repeated if only the attachments fail.
    let result
    let attachmentError = ''
    const attachmentFiles = !editingProduct ? productData.attachmentFiles || [] : []
    try {
      result = editingProduct
        ? await updateProduct(editingProduct.id, productData)
        : await createProduct(productData)
      if (result.success && attachmentFiles.length > 0) {
        const attached = await addProductAttachments(result.product.id, attachmentFiles)
        if (!attached.success) attachmentError = attached.error || 'Upload failed.'
      }
    } finally {
      saveInFlight.current = false
    }

    setIsSaving(false)

    if (!result.success) {
      setFormError(result.error)
      setFormErrorFields(result.errorFields || [])
      setFormFieldErrors(result.fieldErrors || {})
      // 4xx = nothing was saved: the form may delete its own uploads again.
      return { rejected: isRefusedSave(result.status) }
    }

    if (attachmentError) {
      // The product exists, only its attachments are missing: say so and open the product, where Attachments can be retried.
      showToast({
        title: 'Product created - attachments not uploaded',
        message: `${productData.name || 'The product'} was created, but ${attachmentFiles.length === 1 ? 'the attachment' : 'the attachments'} could not be uploaded (${attachmentError}). Open the product and use Attachments to upload again.`,
        variant: 'error',
        duration: 12000,
      })
      setIsFormOpen(false)
      navigate(`/admin/products/${result.product.id}`)
      return
    }

    updateProducts((current) =>
      editingProduct
        ? current.map((product) =>
            product.id === editingProduct.id ? normalizeApiProduct(result.product, productData) : product,
          )
        : [normalizeApiProduct(result.product, productData), ...current],
    )
    setIsFormOpen(false)
    showToast({
      title: editingProduct ? 'Product updated' : 'Product created',
      message: productData.name ? `${productData.name} was saved.` : undefined,
    })
  }

  const handleBarcodeScan = async (event) => {
    event.preventDefault()
    const barcode = barcodeInput.trim()
    if (!barcode) return

    setIsScanningBarcode(true)
    setBarcodeError('')

    const result = await listProducts({ barcode })

    setIsScanningBarcode(false)

    if (!result.success) {
      setBarcodeError(result.error)
      return
    }

    const [match] = result.products
    if (!match) {
      setBarcodeError(`No product found for barcode "${barcode}".`)
      return
    }

    setBarcodeInput('')
    navigate(`/admin/products/${match.id}`)
  }

  const handleToggleStatus = async () => {
    if (!statusProduct) return

    const nextIsActive = statusProduct.status !== 'active'
    setIsUpdatingStatus(true)
    setStatusError('')

    const result = await updateProduct(statusProduct.id, { isActive: nextIsActive })

    setIsUpdatingStatus(false)

    if (!result.success) {
      setStatusError(result.error)
      return
    }

    updateProducts((current) =>
      current.map((product) =>
        product.id === statusProduct.id ? normalizeApiProduct(result.product, product) : product,
      ),
    )
    setStatusProduct(null)
  }

  if (isFormOpen) {
    return (
      <ProductForm
        isOpen={isFormOpen}
        onClose={() => {
          if (isSaving) return
          setFormError('')
          setFormErrorFields([])
          setFormFieldErrors({})
          setIsFormOpen(false)
        }}
        product={editingProduct}
        onSave={handleSaveProduct}
        saving={isSaving}
        formError={formError}
        formErrorFields={formErrorFields}
        formFieldErrors={formFieldErrors}
        catalogProducts={products}
      />
    )
  }

  const filterPanel = (
    <ListFilterPanel
      title="Filter Products"
      applied={{ statusFilter, categoryFilter, sortFilter, datePreset, customFrom, customTo }}
      defaults={{ statusFilter: 'all', categoryFilter: 'all', sortFilter: 'recent', datePreset: 'all', customFrom: '', customTo: '' }}
      ignoreKeys={['sortFilter']}
      onApply={(next) => {
        setStatusFilter(next.statusFilter)
        setCategoryFilter(next.categoryFilter)
        setSortFilter(next.sortFilter)
        setDatePreset(next.datePreset)
        setCustomFrom(next.customFrom)
        setCustomTo(next.customTo)
        setPage(1)
      }}
    >
      {({ draft, set, errors }) => (
        <>
          <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Status<Select options={productStatusTabs} value={draft.statusFilter} onChange={(event) => set('statusFilter', event.target.value)} /></label>
          <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Category<Select options={categoryFilterOptions} value={draft.categoryFilter} onChange={(event) => set('categoryFilter', event.target.value)} /></label>
          <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Sort<Select options={[{ value: 'recent', label: 'Recent' }, { value: 'oldest', label: 'Oldest' }]} value={draft.sortFilter} onChange={(event) => set('sortFilter', event.target.value)} /></label>
          <FilterDateRange label="Created" draft={draft} set={set} errors={errors} />
        </>
      )}
    </ListFilterPanel>
  )

  return (
    <div className="listing-page space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Products</h1>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Products', value: productSummary.total, detail: `${productSummary.active} active`, icon: Package },
            { label: 'Active Products', value: productSummary.active, detail: 'currently active', icon: Power },
            { label: 'Inactive Products', value: productSummary.inactive, detail: 'needs review', icon: Package },
            { label: 'Catalog Value', value: formatCurrency(productSummary.value), detail: 'current total', icon: ScanBarcode },
          ].map(({ label, value, detail, icon: Icon }, index) => (
            <div key={label} className={`min-h-32 border-neutral-100 px-5 py-4 lg:px-6 ${index % 2 === 0 ? 'border-r' : ''} ${index < 2 ? 'border-b lg:border-b-0' : ''} ${index < 3 ? 'lg:border-r' : ''}`}><div className="flex items-start justify-between gap-3"><p className="text-xs font-medium text-fg-muted">{label}</p><span className="flex size-9 items-center justify-center rounded-full bg-surface-muted text-fg-muted"><Icon className="size-4" /></span></div><p className="mt-4 font-(--font-display) text-[2rem] font-semibold leading-none tracking-tight text-fg"><SkeletonValue loading={isLoading} className="h-8 w-20 rounded-lg">{value}</SkeletonValue></p><p className="mt-2 text-xs font-medium text-emerald-600"><SkeletonValue loading={isLoading} className="h-3 w-28">{detail}</SkeletonValue></p></div>
          ))}
        </div>
      </Card>

      {selectedIds.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50/60 px-4 py-3"><p className="text-sm font-medium text-primary-900">{selectedIds.length} product{selectedIds.length === 1 ? '' : 's'} selected</p><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" className="h-8 rounded-lg bg-surface px-3" onClick={() => exportProducts(true)}><Download className="size-4" />Download</Button><Button type="button" variant="danger" size="sm" className="h-8 rounded-lg px-3" loading={isDeleting} onClick={handleBulkDelete}><Trash2 className="size-4" />Delete</Button></div></div>}

      <Card className="overflow-hidden p-0">
        <div className="border-b border-neutral-100 px-5 py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div><h2 className="text-xl font-semibold tracking-tight text-neutral-900">Products</h2><p className="mt-1 text-xs text-neutral-400">{filteredProducts.length} products in view</p></div>
            <div className="flex flex-wrap items-center justify-end gap-2"><div className="relative w-full sm:w-60"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" /><input type="search" value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); setPage(1) }} placeholder="Search products..." className="h-9 w-full rounded-xl border border-neutral-100 bg-surface py-1.5 pl-10 pr-4 text-xs text-neutral-700 shadow-(--shadow-xs) placeholder:text-neutral-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-500/12" /></div>{filterPanel}<Button type="button" variant="outline" size="sm" className="h-9 rounded-xl px-3.5" onClick={() => exportProducts()}><Download className="size-4" />Export</Button><Button onClick={handleAddProduct} size="sm" className="h-9 rounded-2xl px-3.5"><Plus className="size-4" />Add Product</Button></div>
          </div>
        </div>
        <div className="overflow-x-auto bg-surface px-0 py-0">
          {listError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-600">{listError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={() => loadProducts({ refreshSummary: true })}>
                <RotateCw className="size-4" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <LoadingSpinner variant="table" minWidth="min-w-[64rem]" columns={["", "Product", "Brand", "Category", "Preferred Supplier", "Variants", "Price", "Status", "Actions"]} checkboxColumn={0} avatarColumn={1} label="Loading products..." />
          ) : products.length === 0 && summaryProducts.length === 0 && !searchTerm.trim() && categoryFilter === 'all' && statusFilter === 'all' ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-neutral-900">No products yet</p>
              <p className="mt-1 text-sm text-neutral-500">
                Create the first product to begin tracking variants, pricing, and inventory.
              </p>
              <Button type="button" className="mt-4" onClick={handleAddProduct}>
                <Plus className="size-4" aria-hidden="true" />
                Add Product
              </Button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-neutral-900">No products found</p>
              <p className="mt-1 text-sm text-neutral-500">Try a different search or clear the filters.</p>
            </div>
          ) : (
            <table className="listing-table w-full min-w-[64rem] text-left text-sm">
              <thead>
                <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                  <th className="w-14 px-6 py-6"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500" aria-label="Select all products" /></th>
                  <SortableHeaderCell label="Product" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Brand" sortKey="brand" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Category" sortKey="category" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <th className="whitespace-nowrap px-6 py-6">Preferred Supplier</th>
                  <th className="whitespace-nowrap px-6 py-6">Variants</th>
                  <SortableHeaderCell label="Price" sortKey="price" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Status" sortKey="is_active" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <th className="sticky right-0 z-10 whitespace-nowrap bg-inherit px-6 py-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => (
                  <tr
                    key={product.id}
                    onClick={() => navigate(`/admin/products/${product.id}`)}
                    className="cursor-pointer bg-surface transition-colors hover:bg-primary-50/30"
                  >
                    <td className="px-6 py-5 align-middle" onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={selectedIds.includes(product.id)} onChange={() => setSelectedIds((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])} className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500" aria-label={`Select ${product.name}`} /></td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail src={getFileUrl(product.coverImage)} alt={product.name} />
                        <div>
                          <span className="block font-medium text-neutral-900">{product.name}</span>
                          <span className="block text-xs text-neutral-400">
                            {[product.productId, product.sku].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5 text-neutral-600">{product.brand || '-'}</td>
                    <td className="px-6 py-5 text-neutral-600">
                      <div>{product.categoryLabel || product.category || '-'}</div>
                      {product.subCategory && <div className="mt-0.5 text-3xs text-neutral-400">{product.subCategory}</div>}
                    </td>
                    <td className="px-6 py-5 text-neutral-600">{(product.preferredSupplierId && supplierNameById[String(product.preferredSupplierId)]) || '-'}</td>
                    <td className="px-6 py-5 text-neutral-600">
                      {product.variants.length} {product.variants.length === 1 ? 'size' : 'sizes'}
                    </td>
                    <td className="px-6 py-5 font-medium text-neutral-700">
                      {formatCurrency(Number(product.price ?? product.variants?.[0]?.sellingPrice ?? 0))}
                    </td>
                    <td className="px-6 py-5">
                      <Badge variant={product.status === 'active' ? 'success' : 'danger'}>
                        {product.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="sticky right-0 z-10 bg-surface px-6 py-5 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]" onClick={(event) => event.stopPropagation()}>
                      <ActionMenu
                        items={[
                          { label: 'View details', icon: Eye, onClick: () => navigate(`/admin/products/${product.id}`) },
                          { label: 'Edit', icon: Edit, onClick: () => handleEditProduct(product) },
                          {
                            label: product.status === 'active' ? 'Deactivate' : 'Activate',
                            icon: Power,
                            onClick: () => setStatusProduct(product),
                          },
                          {
                            label: 'Delete',
                            icon: Trash2,
                            danger: true,
                            onClick: () => setDeleteTarget(product),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 bg-surface px-5 py-4 text-xs text-fg-muted">
          <div className="flex items-center gap-3"><span>Showing <span className="font-semibold text-fg">{rangeStart}-{rangeEnd}</span> of <span className="font-semibold text-fg">{filteredProducts.length}</span></span><span className="hidden text-neutral-300 sm:inline">|</span><label className="flex items-center gap-2">Rows per page<Select options={[{ value: '10', label: '10' }, { value: '25', label: '25' }, { value: '50', label: '50' }, { value: '100', label: '100' }]} value={pageSize} onChange={(event) => { setPageSize(event.target.value); setPage(1) }} className="w-20" triggerClassName="h-8 bg-surface py-1 text-xs" /></label></div>
          <div className="flex items-center gap-1.5"><button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="flex size-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="size-4" /></button><span className="min-w-14 text-center font-medium text-fg">{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="flex size-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 disabled:opacity-40" aria-label="Next page"><ChevronRight className="size-4" /></button></div>
        </div>
      </Card>


      <Modal
        isOpen={Boolean(statusProduct)}
        onClose={() => {
          if (isUpdatingStatus) return
          setStatusError('')
          setStatusProduct(null)
        }}
        title={`${statusProduct?.status === 'active' ? 'Deactivate' : 'Activate'} Product`}
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            {statusProduct?.status === 'active'
              ? 'This product will be hidden from new orders. Existing invoices and stock records will remain unchanged.'
              : 'This product will be marked active and available for sales and inventory workflows again.'}
          </p>
          {statusError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {statusError}
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isUpdatingStatus}
              onClick={() => {
                setStatusError('')
                setStatusProduct(null)
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={statusProduct?.status === 'active' ? 'danger' : 'primary'}
              loading={isUpdatingStatus}
              onClick={handleToggleStatus}
            >
              {statusProduct?.status === 'active' ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (isDeleting) return
          setDeleteError('')
          setDeleteTarget(null)
        }}
        title="Delete Product"
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            Delete {deleteTarget?.name || 'this product'}? This cannot be undone.
          </p>
          {deleteError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {deleteError}
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isDeleting}
              onClick={() => {
                setDeleteError('')
                setDeleteTarget(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="danger" loading={isDeleting} onClick={handleDeleteProduct}>
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
