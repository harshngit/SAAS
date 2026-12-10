import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import { SkeletonValue } from '../../components/ui/Skeleton'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, CalendarClock, Check, Download, Edit, Eye, SlidersHorizontal, X, ImageIcon, Plus, RotateCw, Search, Tags, Trash2 } from 'lucide-react'
import {
  deleteCategoriesBulk,
  deleteCategory,
  listCategories,
} from '../../api/categories'
import ActionMenu from '../../components/ui/ActionMenu'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import DateRangeFilter from '../../components/ui/DateRangeFilter'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import { exportRowsToExcel } from '../../utils/exportToExcel'
import { getFileUrl } from '../../api/files'

const normalizeCategory = (category) => ({
  id: category.id,
  name: category.name || category.category_name || '',
  image: category.image || category.category_image || '',
  description: category.description || category.category_description || '',
  parentId: category.parent_id || category.parentId || '',
  createdAt: category.created_at || category.createdAt || '',
  updatedAt: category.updated_at || category.updatedAt || '',
})

const getInitials = (name = '') =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

export default function CategoryList() {
  const navigate = useNavigate()
  const filterTriggerRef = useRef(null)
  const filterCloseRef = useRef(null)
  const sortMenuRef = useRef(null)
  const [categories, setCategories] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [categorySort, setCategorySort] = useState('recent')
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false)
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [pageSize, setPageSize] = useState('10')
  const [page, setPage] = useState(1)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  // GET /categories has no sort_by/sort_order support (confirmed against the live backend
  // contract) and this page already loads its full matching set in one call - so column-header
  // sorting is done locally. It takes priority over the existing Recent/Oldest toolbar sort
  // once a header is clicked; clearing it (3rd click) falls back to that existing control.
  const { sortBy, sortOrder, toggleSort } = useSortState()

  const handleSort = (field) => {
    toggleSort(field)
    setPage(1)
  }

  const { dateFrom, dateTo } = useMemo(() => resolveDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo])

  const subcategoriesByParent = useMemo(() => {
    const grouped = new Map()
    for (const category of categories) {
      if (!category.parentId) continue
      const children = grouped.get(category.parentId) || []
      children.push(category)
      grouped.set(category.parentId, children)
    }
    return grouped
  }, [categories])

  const filteredCategories = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()

    const filtered = categories.filter((category) => {
      if (category.parentId) return false
      if (categoryFilter === 'with-image' && !category.image) return false
      if (categoryFilter === 'without-image' && category.image) return false
      if (!isWithinDateRange(category.createdAt, dateFrom, dateTo)) return false
      if (!normalizedSearch) return true

      return [category.name, category.description, ...(subcategoriesByParent.get(category.id) || []).map((child) => child.name)]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(normalizedSearch))
    })

    if (sortBy) {
      const accessors = {
        name: (category) => category.name?.toLowerCase() || '',
        subcategories: (category) => (subcategoriesByParent.get(category.id) || []).length,
        image: (category) => (category.image ? 1 : 0),
        description: (category) => category.description?.toLowerCase() || '',
      }
      const accessor = accessors[sortBy]

      if (accessor) {
        const sorted = [...filtered].sort((a, b) => {
          const valueA = accessor(a)
          const valueB = accessor(b)
          if (valueA < valueB) return -1
          if (valueA > valueB) return 1
          return 0
        })
        return sortOrder === 'desc' ? sorted.reverse() : sorted
      }
    }

    return filtered.sort((left, right) => {
      const leftTime = new Date(left.createdAt || 0).getTime()
      const rightTime = new Date(right.createdAt || 0).getTime()

      if (categorySort === 'oldest') return leftTime - rightTime
      return rightTime - leftTime
    })
  }, [categoryFilter, categorySort, categories, subcategoriesByParent, searchTerm, dateFrom, dateTo, sortBy, sortOrder])

  const totalPages = Math.max(1, Math.ceil(filteredCategories.length / Number(pageSize)))
  const currentPage = Math.min(page, totalPages)
  const visibleCategories = filteredCategories.slice((currentPage - 1) * Number(pageSize), currentPage * Number(pageSize))
  const allVisibleSelected = visibleCategories.length > 0 && visibleCategories.every((category) => selectedIds.includes(category.id))
  const rangeStart = filteredCategories.length === 0 ? 0 : (currentPage - 1) * Number(pageSize) + 1
  const rangeEnd = Math.min(filteredCategories.length, currentPage * Number(pageSize))

  const loadCategories = useCallback(async () => {
    setIsLoading(true)
    setListError('')

    const result = await listCategories()

    if (!result.success) {
      setCategories([])
      setListError(result.error)
      setIsLoading(false)
      return
    }

    setCategories(result.categories.map(normalizeCategory))
    setIsLoading(false)
  }, [])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  useEffect(() => {
    if (!isFilterMenuOpen && !isSortMenuOpen) return

    const handleClickOutside = (event) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target)) {
        setIsSortMenuOpen(false)
      }
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsFilterMenuOpen(false)
        setIsSortMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isFilterMenuOpen, isSortMenuOpen])

  useEffect(() => {
    if (!isFilterMenuOpen) return
    const previousOverflow = document.body.style.overflow
    const trigger = filterTriggerRef.current
    document.body.style.overflow = 'hidden'
    filterCloseRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      trigger?.focus()
    }
  }, [isFilterMenuOpen])

  // Edit and Add Subcategory happen on the category's own page (same design as Create Category).
  const openEditPage = (category) => navigate(`/admin/categories/${category.id}?edit=1`)
  const openAddSubcategoryPage = (parent) => navigate(`/admin/categories/${parent.id}?addSubcategory=1`)

  // Details are a page of their own; the page asks this list to open the edit / add-subcategory forms.
  const handleViewDetails = (category) => navigate(`/admin/categories/${category.id}`)

  const toggleSelected = (categoryId) => {
    setSelectedIds((current) =>
      current.includes(categoryId) ? current.filter((id) => id !== categoryId) : [...current, categoryId],
    )
  }

  const toggleVisibleSelected = () => {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !visibleCategories.some((category) => category.id === id)))
      return
    }

    setSelectedIds((current) => [...new Set([...current, ...visibleCategories.map((category) => category.id)])])
  }

  const exportCategories = (onlySelected = false) => {
    const categoriesToExport = onlySelected ? categories.filter((category) => !category.parentId && selectedIds.includes(category.id)) : filteredCategories
    const rows = [['Category', 'Subcategories', 'Description'], ...categoriesToExport.map((category) => [category.name, (subcategoriesByParent.get(category.id) || []).map((child) => child.name).join(', '), category.description])]
    exportRowsToExcel('categories', rows, 'Categories')
  }

  const handleDelete = async () => {
    if (!deleteTarget) return

    setIsDeleting(true)
    setDeleteError('')

    const ids = deleteTarget.type === 'bulk' ? selectedIds : [deleteTarget.category.id]
    const result = deleteTarget.type === 'bulk' ? await deleteCategoriesBulk(ids) : await deleteCategory(ids[0])

    if (!result.success) {
      setDeleteError(result.error)
      setIsDeleting(false)
      return
    }

    setCategories((current) => current.filter((category) => !ids.includes(category.id)))
    setSelectedIds((current) => current.filter((id) => !ids.includes(id)))
    setDeleteTarget(null)
    setIsDeleting(false)
  }

  const filterPanel = (
    <ListFilterPanel
      title="Filter Categories"
      applied={{ categoryFilter, datePreset, customFrom, customTo }}
      defaults={{ categoryFilter: 'all', datePreset: 'all', customFrom: '', customTo: '' }}
      onApply={(next) => {
        setCategoryFilter(next.categoryFilter)
        setDatePreset(next.datePreset)
        setCustomFrom(next.customFrom)
        setCustomTo(next.customTo)
        setPage(1)
      }}
    >
      {({ draft, set, errors }) => (
        <>
          <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Image
            <Select
              options={[
                { value: 'all', label: 'All categories' },
                { value: 'with-image', label: 'With image' },
                { value: 'without-image', label: 'Without image' },
              ]}
              value={draft.categoryFilter}
              onChange={(event) => set('categoryFilter', event.target.value)}
            />
          </label>
          <FilterDateRange label="Created" draft={draft} set={set} errors={errors} />
        </>
      )}
    </ListFilterPanel>
  )

  return (
    <div className="listing-page space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Categories</h1>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Categories', value: categories.length, detail: `${categories.filter((category) => category.image).length} with image`, icon: Tags },
            { label: 'With Image', value: categories.filter((category) => category.image).length, detail: 'catalog visuals', icon: ImageIcon },
            { label: 'Top-level', value: categories.filter((category) => !category.parentId).length, detail: 'parent categories', icon: CalendarPlus },
            { label: 'Subcategories', value: categories.filter((category) => category.parentId).length, detail: 'nested categories', icon: CalendarClock },
          ].map(({ label, value, detail, icon: Icon }, index) => (
            <div key={label} className={`min-h-32 border-neutral-100 px-5 py-4 lg:px-6 ${index % 2 === 0 ? 'border-r' : ''} ${index < 2 ? 'border-b lg:border-b-0' : ''} ${index < 3 ? 'lg:border-r' : ''}`}><div className="flex items-start justify-between gap-3"><p className="text-xs font-medium text-fg-muted">{label}</p><span className="flex size-9 items-center justify-center rounded-full bg-surface-muted text-fg-muted"><Icon className="size-4" /></span></div><p className="mt-4 font-(--font-display) text-[2rem] font-semibold leading-none tracking-tight text-fg"><SkeletonValue loading={isLoading} className="h-8 w-20 rounded-lg">{value}</SkeletonValue></p><p className="mt-2 text-xs font-medium text-emerald-600"><SkeletonValue loading={isLoading} className="h-3 w-28">{detail}</SkeletonValue></p></div>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-neutral-100 px-5 py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Categories</h2>
              <p className="mt-1 text-xs text-neutral-400">Manage main Categories and view their Subcategories. Search by either name.</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 [&>button]:h-9 [&>button]:rounded-xl [&>button]:px-3.5">
              <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search categories"
                className="h-9 w-full rounded-xl border border-neutral-100 bg-surface py-1.5 pl-10 pr-4 text-xs text-neutral-700 shadow-(--shadow-xs) transition-all placeholder:text-neutral-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-500/12"
              />
            </div>

            {filterPanel}

            <div ref={sortMenuRef} className="relative shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-xl bg-surface px-3.5"
                onClick={() => setIsSortMenuOpen((current) => !current)}
                aria-haspopup="menu"
                aria-expanded={isSortMenuOpen}
              >
                <RotateCw className="size-4" aria-hidden="true" />
                Sort
              </Button>

              {isSortMenuOpen && (
                <div
                  role="menu"
                  aria-label="Category sorting"
                  className="absolute right-0 top-[calc(100%+0.5rem)] z-20 w-52 rounded-2xl border border-neutral-100 bg-surface p-2 shadow-(--shadow-popover)"
                >
                  <p className="px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    Sort by
                  </p>
                  {[
                    { value: 'recent', label: 'Recent' },
                    { value: 'oldest', label: 'Oldest' },
                  ].map((option) => {
                    const active = categorySort === option.value

                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setCategorySort(option.value)
                          setIsSortMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                          active ? 'bg-primary-50 text-primary-700' : 'text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <span>{option.label}</span>
                        {active && <Check className="size-4" aria-hidden="true" />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
              <Button type="button" variant="outline" size="sm" onClick={() => exportCategories()}><Download className="size-4" aria-hidden="true" />Export</Button>
              {selectedIds.length > 0 && (
                <div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" onClick={() => exportCategories(true)}><Download className="size-4" aria-hidden="true" />Download</Button><Button type="button" variant="danger" size="sm" onClick={() => setDeleteTarget({ type: 'bulk' })}><Trash2 className="size-4" aria-hidden="true" />Delete Selected</Button></div>
              )}
              <Button type="button" size="sm" onClick={() => navigate('/admin/categories/new')}>
                <Plus className="size-4" aria-hidden="true" />
                Add Category
              </Button>

            </div>
          </div>
        </div>
        <div className="overflow-x-auto bg-surface px-0 py-0">
          {listError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-600">{listError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={loadCategories}>
                <RotateCw className="size-4" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <LoadingSpinner variant="table" minWidth="min-w-[64rem]" columns={["", "Category", "Subcategories", "Image", "Description", "Actions"]} checkboxColumn={0} avatarColumn={1} label="Loading categories..." />
          ) : categories.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-neutral-900">No categories yet</p>
              <p className="mt-1 text-xs text-neutral-400">Add your first category to organize products.</p>
              <Button type="button" className="mt-4" onClick={() => navigate('/admin/categories/new')}>
                <Plus className="size-4" aria-hidden="true" />
                Add Category
              </Button>
            </div>
          ) : filteredCategories.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">No categories match this search or filter.</p>
          ) : (
            <table className="listing-table w-full min-w-[64rem] text-left text-sm">
              <thead>
                <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                  <th className="w-14 px-6 py-6">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleVisibleSelected}
                      aria-label="Select all visible categories"
                      className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
                    />
                  </th>
                  <SortableHeaderCell label="Category" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Subcategories" sortKey="subcategories" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Image" sortKey="image" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <SortableHeaderCell label="Description" sortKey="description" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort} className="whitespace-nowrap px-6 py-6" />
                  <th className="whitespace-nowrap px-6 py-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {visibleCategories.map((category) => (
                  <tr
                    key={category.id}
                    tabIndex={0}
                    aria-label={`View details for ${category.name}`}
                    onClick={(event) => {
                      if (event.target.closest('button, input, a, select, textarea, [role="menu"], [role="menuitem"]')) return
                      handleViewDetails(category)
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        handleViewDetails(category)
                      }
                    }}
                    className="cursor-pointer bg-surface transition-colors hover:bg-primary-50/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                  >
                    <td className="px-6 py-5" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(category.id)}
                        onChange={() => toggleSelected(category.id)}
                        aria-label={`Select ${category.name}`}
                        className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
                      />
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary-700 ring-1 ring-primary-100">
                          {getInitials(category.name) || <Tags className="size-4" aria-hidden="true" />}
                        </div>
                        <span className="font-medium text-neutral-900">{category.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-5 text-neutral-600">
                      {(subcategoriesByParent.get(category.id) || []).length > 0 ? (
                        <div className="flex max-w-sm flex-wrap gap-1.5">
                          {subcategoriesByParent.get(category.id).map((child) => (
                            <button key={child.id} type="button" onClick={() => handleViewDetails(child)}
                              aria-label={`View subcategory ${child.name}`}
                              className="max-w-full rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-left text-xs text-neutral-700 transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-500">
                              <span className="break-words">{child.name}</span>
                            </button>
                          ))}
                        </div>
                      ) : <span className="text-xs text-neutral-400">No subcategories</span>}
                    </td>
                    <td className="px-6 py-5">
                      {category.image ? (
                      <img
                          src={getFileUrl(category.image)}
                          alt={`${category.name} category image`}
                          className="size-10 rounded-lg border border-neutral-100 object-cover"
                        />
                      ) : (
                        <div className="flex size-10 items-center justify-center rounded-lg border border-neutral-100 bg-neutral-50 text-neutral-400">
                          <ImageIcon className="size-4" aria-hidden="true" />
                        </div>
                      )}
                    </td>
                    <td className="max-w-xl px-6 py-5 text-neutral-600">
                      <span className="line-clamp-2">{category.description || '-'}</span>
                    </td>
                    <td className="px-6 py-5 text-right" onClick={(event) => event.stopPropagation()}>
                      <ActionMenu
                        items={[
                          { label: 'View Details', icon: Eye, onClick: () => handleViewDetails(category) },
                          { label: 'Edit', icon: Edit, onClick: () => openEditPage(category) },
                          ...(!category.parentId ? [{ label: 'Add Subcategory', icon: Plus, onClick: () => openAddSubcategoryPage(category) }] : []),
                          {
                            label: 'Delete',
                            icon: Trash2,
                            danger: true,
                            onClick: () => setDeleteTarget({ type: 'single', category }),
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 px-5 py-4 text-xs text-fg-muted">
          <div className="flex items-center gap-3"><span>Showing <span className="font-semibold text-fg">{rangeStart}-{rangeEnd}</span> of <span className="font-semibold text-fg">{filteredCategories.length}</span></span><span className="hidden text-neutral-300 sm:inline">|</span><label className="flex items-center gap-2">Rows per page<Select options={[{ value: '10', label: '10' }, { value: '25', label: '25' }, { value: '50', label: '50' }, { value: '100', label: '100' }]} value={pageSize} onChange={(event) => { setPageSize(event.target.value); setPage(1) }} className="w-20" triggerClassName="h-8 bg-surface py-1 text-xs" /></label></div>
          <div className="flex items-center gap-1.5"><button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="flex size-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 disabled:opacity-40" aria-label="Previous page">‹</button><span className="min-w-14 text-center font-medium text-fg">{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="flex size-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 disabled:opacity-40" aria-label="Next page">›</button></div>
        </div>
      </Card>


      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (isDeleting) return
          setDeleteError('')
          setDeleteTarget(null)
        }}
        title={deleteTarget?.type === 'bulk' ? 'Delete Categories' : 'Delete Category'}
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            {deleteTarget?.type === 'bulk'
              ? `Delete ${selectedIds.length} selected categories? This cannot be undone.`
              : `Delete ${deleteTarget?.category?.name || 'this category'}? This cannot be undone.`}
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
            <Button type="button" variant="danger" loading={isDeleting} onClick={handleDelete}>
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
