import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CalendarClock, CalendarPlus, Check, Edit, ImageIcon, Info, Layers, Network, Plus, Tag, Trash2, X } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { createCategory, createSubcategoryVariant, getCategory, listCategories, listSubcategoryVariants, setCategoryBrands, updateCategory } from '../../api/categories'
import { getFileUrl } from '../../api/files'
import { usePermission } from '../../auth/usePermission'
import AllowedBrandsField from '../../components/ui/AllowedBrandsField'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import ProductTypeSuggestions from './ProductTypeSuggestions'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/toastContext'
import { useCategoryBrandSelection } from '../../hooks/useCategoryBrandSelection'
import { readImageAsDataUrl } from '../../utils/imageFile'
import CategoryImageUpload from './CategoryImageUpload'
import SectionCard from './SectionCard'

const normalizeCategory = (category) => ({
  id: category.id,
  name: category.name || category.category_name || '',
  image: category.image || category.category_image || '',
  description: category.description || category.category_description || '',
  parentId: category.parent_id || category.parentId || '',
  createdAt: category.created_at || category.createdAt || '',
  updatedAt: category.updated_at || category.updatedAt || '',
})

const formatDateLabel = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const LOAD_ERROR_MESSAGE = 'Could not load this category. The server is slow or not reachable.'

const newDraft = () => ({ id: crypto.randomUUID(), name: '', image: '', variants: [], variantDraft: '' })

// One read-only value of the details page: the same label-over-value rhythm as the Create Category fields.
function InfoRow({ label, icon: Icon, children }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-sm font-medium text-neutral-500">
        {Icon && <Icon className="size-4" aria-hidden="true" />}
        {label}
      </p>
      <div className="mt-1 text-sm leading-6 text-neutral-900">{children}</div>
    </div>
  )
}

function CategoryImage({ image, name, className }) {
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface ${className} ${image ? 'border border-neutral-200 shadow-(--shadow-xs)' : 'border border-dashed border-neutral-300 bg-neutral-50'}`}>
      {image
        ? <img src={getFileUrl(image)} alt={`${name} image`} className="size-full object-contain p-1.5" />
        : <ImageIcon className="size-8 text-neutral-400" strokeWidth={1.5} aria-hidden="true" />}
    </div>
  )
}

function VariantChips({ variants }) {
  if (!variants) return <p className="text-sm text-neutral-400">Loading variants...</p>
  if (variants.length === 0) return <p className="text-sm text-neutral-400">No variants added.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {variants.map((variant) => (
        <span key={variant.id || variant.name} className="inline-flex max-w-full items-center rounded-full border border-primary-100 bg-primary-50 px-3 py-1 text-sm text-primary-800">
          <span className="min-w-0 break-words">{variant.name}</span>
        </span>
      ))}
    </div>
  )
}

export default function CategoryDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { can } = usePermission()
  const [searchParams, setSearchParams] = useSearchParams()
  const [category, setCategory] = useState(null)
  const [allCategories, setAllCategories] = useState([])
  // { [subcategoryId]: variant[] } - filled after the page is shown; a failure leaves that subcategory's list empty.
  const [variantsById, setVariantsById] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // Editing happens on this page, in the same cards (no popup).
  const [isEditing, setIsEditing] = useState(false)
  const [formData, setFormData] = useState({ name: '', description: '', image: '', parentId: '' })
  const [drafts, setDrafts] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [uploadingImages, setUploadingImages] = useState(0)
  // What a failed save already created, so a retry never creates it twice.
  const saved = useRef({ children: {}, variants: new Set() })

  const isSubcategory = Boolean(category?.parentId)
  const canEdit = can('products', 'edit')
  const canAddSubcategory = can('products', 'create') && !isSubcategory
  const brandSelection = useCategoryBrandSelection(category?.id, Boolean(category) && !isSubcategory && can('products', 'view'))

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true)
      setVariantsById({})
    }
    setError('')
    const [detail, list] = await Promise.all([getCategory(id), listCategories()])

    // The list is what tells this page the parent and the subcategories, so a failed list is an error too: showing a
    // page without them would put a wrong parent ("-") and a wrong Back target on screen.
    const failed = !detail.success ? detail : !list.success ? list : null
    if (failed) {
      setCategory(null)
      setAllCategories([])
      setError(failed.unreachable ? LOAD_ERROR_MESSAGE : failed.error)
      setIsLoading(false)
      return
    }

    const current = normalizeCategory(detail.category)
    const all = list.categories.map(normalizeCategory)
    setCategory(current)
    setAllCategories(all)
    setIsLoading(false)

    // A subcategory shows its own variants; a category shows the variants of each of its subcategories.
    const targets = current.parentId ? [current] : all.filter((item) => item.parentId === current.id)
    const results = await Promise.all(targets.map(async (target) => [target.id, (await listSubcategoryVariants(target.id)).variants || []]))
    setVariantsById(Object.fromEntries(results))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const subcategories = useMemo(
    () => allCategories.filter((item) => item.parentId === category?.id).sort((a, b) => a.name.localeCompare(b.name)),
    [allCategories, category?.id],
  )
  const parent = allCategories.find((item) => item.id === category?.parentId)
  const parentOptions = useMemo(
    () => allCategories.filter((item) => !item.parentId && item.id !== category?.id).map((item) => ({ value: item.id, label: item.name })),
    [allCategories, category?.id],
  )
  const selectedBrands = brandSelection.brands.filter((brand) => brandSelection.selectedIds.includes(brand.id))
  const showBrands = Boolean(category) && !isSubcategory && can('products', 'view')

  const startEditing = useCallback((withNewSubcategory = false) => {
    if (!category) return
    setFormData({ name: category.name, description: category.description, image: category.image, parentId: category.parentId })
    setDrafts(withNewSubcategory ? [newDraft()] : [])
    setErrors({})
    setFormError('')
    saved.current = { children: {}, variants: new Set() }
    setIsEditing(true)
  }, [category])

  // "Edit" and "Add Subcategory" on the Categories list open this page already in edit mode.
  useEffect(() => {
    if (!category || isEditing) return
    const wantsEdit = searchParams.get('edit') === '1' && canEdit
    const wantsAdd = searchParams.get('addSubcategory') === '1' && canAddSubcategory
    if (!wantsEdit && !wantsAdd) return
    startEditing(wantsAdd)
    setSearchParams({}, { replace: true })
  }, [category, isEditing, searchParams, canEdit, canAddSubcategory, startEditing, setSearchParams])

  const cancelEditing = () => {
    if (isSaving) return
    setIsEditing(false)
    setDrafts([])
    setErrors({})
    setFormError('')
    brandSelection.reload()
  }

  const updateField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setFormError('')
  }

  const updateDraft = (draftId, changes) => {
    setDrafts((current) => current.map((item) => (item.id === draftId ? { ...item, ...changes } : item)))
    setErrors((current) => ({ ...current, [draftId]: '' }))
    setFormError('')
  }

  const handleImageUpload = async (event, draftId) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setFormError('')
    setUploadingImages((count) => count + 1)
    try {
      const image = await readImageAsDataUrl(file)
      if (draftId) updateDraft(draftId, { image })
      else updateField('image', image)
    } catch (uploadError) {
      setFormError(uploadError.message)
    } finally {
      setUploadingImages((count) => count - 1)
    }
  }

  const addVariant = (draft) => {
    const name = draft.variantDraft.trim()
    if (!name || name.length > 150) {
      setErrors((current) => ({ ...current, [draft.id]: 'Enter a Variant name of 1 to 150 characters.' }))
      return
    }
    if (draft.variants.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setErrors((current) => ({ ...current, [draft.id]: 'This Variant is already added.' }))
      return
    }
    updateDraft(draft.id, { variants: [...draft.variants, name], variantDraft: '' })
  }

  const validate = () => {
    const nextErrors = {}
    if (canEdit) {
      const name = formData.name.trim()
      // A top-level name clashes only with other top-level categories; a subcategory name only with siblings under the
      // same parent. The CURRENT parent selection counts, so changing the parent checks the new parent's siblings.
      const duplicate = Boolean(name) && allCategories.some((item) => {
        if (item.id === category.id || item.name.trim().toLowerCase() !== name.toLowerCase()) return false
        return formData.parentId ? item.parentId === formData.parentId : !item.parentId
      })
      if (!name || name === '.') nextErrors.name = 'Enter a valid category name.'
      else if (name.length > 150) nextErrors.name = 'Category name must be 150 characters or fewer.'
      else if (duplicate) nextErrors.name = formData.parentId ? 'This parent already has a subcategory with this name.' : 'A category with this name already exists.'
      if (isSubcategory && !formData.parentId) nextErrors.parentId = 'Choose a parent category.'
    }

    const taken = new Set(subcategories.map((item) => item.name.trim().toLowerCase()))
    for (const draft of drafts) {
      const draftName = draft.name.trim().toLowerCase()
      if (!draftName || draftName === '.') nextErrors[draft.id] = 'Enter a valid Sub Category Name.'
      else if (taken.has(draftName)) nextErrors[draft.id] = 'A subcategory with this name already exists here.'
      else if (draft.variantDraft.trim()) nextErrors[draft.id] = 'Click Add to include the pending Variant before saving.'
      taken.add(draftName)
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (isSaving || uploadingImages || !validate()) return
    if (canEdit && !isSubcategory && (brandSelection.loading || brandSelection.error)) return

    setIsSaving(true)
    setFormError('')

    if (canEdit) {
      const result = await updateCategory(category.id, {
        name: formData.name,
        image: formData.image,
        description: formData.description,
        ...(isSubcategory ? { parentId: formData.parentId } : {}),
      })
      if (!result.success) {
        setFormError(result.error)
        setIsSaving(false)
        return
      }
      if (!isSubcategory) {
        const mapping = await setCategoryBrands(category.id, brandSelection.selectedIds)
        if (!mapping.success) {
          setFormError(mapping.error)
          setIsSaving(false)
          return
        }
      }
    }

    // New subcategories, one after another: parallel creates under one parent can race on the backend's name check.
    const failures = []
    for (const draft of drafts) {
      if (!saved.current.children[draft.id]) {
        const child = await createCategory({ name: draft.name, image: draft.image, parentId: category.id })
        if (child.success && child.category?.id) saved.current.children[draft.id] = child.category.id
        else {
          failures.push(`• ${draft.name}: ${child.success ? 'Unknown error.' : child.error}`)
          continue
        }
      }
      const childId = saved.current.children[draft.id]
      for (const [sortOrder, variantName] of draft.variants.entries()) {
        const key = `${childId}:${variantName.toLowerCase()}`
        if (saved.current.variants.has(key)) continue
        const variant = await createSubcategoryVariant(childId, { name: variantName, sort_order: sortOrder })
        if (!variant.success) {
          failures.push(`• ${draft.name}: Variant "${variantName}" could not be saved: ${variant.error}`)
          break
        }
        saved.current.variants.add(key)
      }
    }

    if (failures.length > 0) {
      setFormError(['Your changes were saved, but some subcategories were not. Save again to retry only the ones below; nothing is created twice.', ...failures].join('\n'))
      setIsSaving(false)
      return
    }

    await load({ silent: true })
    setIsEditing(false)
    setDrafts([])
    setIsSaving(false)
    showToast({ title: 'Saved', message: `${formData.name.trim() || category.name} was updated.` })
  }

  const kind = isSubcategory ? 'Subcategory' : 'Category'
  const fieldsLocked = isSaving
  const imageLocked = isSaving || Boolean(uploadingImages)

  return (
    <form onSubmit={handleSave} className="w-full space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(parent ? `/admin/categories/${parent.id}` : '/admin/categories')}
          aria-label={parent ? `Back to ${parent.name}` : 'Back to Categories'}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-surface text-neutral-600 transition-colors hover:border-primary-300 hover:text-primary-700"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <nav className="flex min-w-0 items-center gap-2 text-sm text-neutral-400" aria-label="Breadcrumb">
          <Link to="/admin/products" className="hover:text-primary-700">Catalog</Link>
          <span aria-hidden="true">/</span>
          <Link to="/admin/categories" className="hover:text-primary-700">Categories</Link>
          {parent && (
            <>
              <span aria-hidden="true">/</span>
              <Link to={`/admin/categories/${parent.id}`} className="truncate hover:text-primary-700">{parent.name}</Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className="truncate text-neutral-700">{category?.name || 'Category details'}</span>
        </nav>
      </div>

      {isLoading ? (
        <LoadingSpinner variant="detail" label="Loading category details..." />
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-sm text-red-700" role="alert">
          <p>{error}</p>
          <div className="mt-3 flex gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => load()}>Retry</Button>
            <Button type="button" variant="secondary" size="sm" className="rounded-full" onClick={() => navigate('/admin/categories')}>Back to Categories</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-primary-100 bg-linear-to-br from-primary-50 to-surface text-primary-700 shadow-(--shadow-xs)">
                <Layers className="size-7" strokeWidth={1.6} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 text-balance">
                    {isEditing ? `Edit ${kind}` : category.name || 'Unnamed category'}
                  </h2>
                  <Badge variant={isEditing ? 'primary' : 'neutral'}>{isEditing ? 'Editing' : kind}</Badge>
                </div>
                <p className="mt-0.5 text-sm text-neutral-500">
                  {isEditing
                    ? `Change the details of ${category.name}, then save.`
                    : isSubcategory
                      ? <>Subcategory of <Link to={`/admin/categories/${category.parentId}`} className="font-medium text-neutral-700 hover:text-primary-700">{parent?.name || 'another category'}</Link></>
                      : `${subcategories.length} ${subcategories.length === 1 ? 'subcategory' : 'subcategories'} in this category.`}
                </p>
              </div>
            </div>
            {!isEditing && (
              <div className="flex flex-wrap gap-2">
                {canEdit && (
                  <Button type="button" variant="outline" className="rounded-full px-5" onClick={() => startEditing()}>
                    <Edit className="size-4" aria-hidden="true" />
                    Edit {kind}
                  </Button>
                )}
                {canAddSubcategory && (
                  <Button type="button" className="rounded-full px-5" onClick={() => startEditing(true)}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add Subcategory
                  </Button>
                )}
              </div>
            )}
          </div>

          {formError && (
            <div role="alert" className="whitespace-pre-line rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-700">{formError}</div>
          )}

          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
            <SectionCard icon={Info} title={`${kind} Information`}>
              {isEditing && canEdit ? (
                <div className="space-y-4 p-5">
                  <Input label={isSubcategory ? 'Sub Category Name' : 'Category Name'} maxLength={150} disabled={fieldsLocked} placeholder="e.g. Footwear"
                    value={formData.name} onChange={(event) => updateField('name', event.target.value)} error={errors.name} required />
                  {isSubcategory && (
                    <Select label="Parent Category" required options={parentOptions} value={formData.parentId} disabled={fieldsLocked}
                      onChange={(event) => updateField('parentId', event.target.value)} error={errors.parentId} />
                  )}
                  <Input as="textarea" label="Description" disabled={fieldsLocked} placeholder="Describe the products in this category..."
                    maxLength={500} value={formData.description} onChange={(event) => updateField('description', event.target.value)} inputClassName="min-h-24" />
                </div>
              ) : (
                <div className="space-y-4 p-5">
                  <InfoRow label={isSubcategory ? 'Sub Category Name' : 'Category Name'}>{category.name || '-'}</InfoRow>
                  {isSubcategory && (
                    <InfoRow label="Parent Category">
                      {parent ? <Link to={`/admin/categories/${parent.id}`} className="font-medium text-primary-700 hover:underline">{parent.name}</Link> : '-'}
                    </InfoRow>
                  )}
                  <InfoRow label="Description">
                    {category.description ? <p className="whitespace-pre-line text-pretty">{category.description}</p> : <span className="text-neutral-400">No description added.</span>}
                  </InfoRow>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <InfoRow label="Created" icon={CalendarPlus}>{formatDateLabel(category.createdAt)}</InfoRow>
                    <InfoRow label="Updated" icon={CalendarClock}>{formatDateLabel(category.updatedAt)}</InfoRow>
                  </div>
                </div>
              )}
            </SectionCard>
            <SectionCard icon={ImageIcon} title={`${kind} Image`} hint={isEditing && canEdit ? '(Optional)' : undefined}>
              {isEditing && canEdit ? (
                <div className="p-5">
                  <CategoryImageUpload image={formData.image} name={kind} disabled={imageLocked}
                    onChange={(event) => handleImageUpload(event)} onRemove={() => updateField('image', '')} />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4 p-5">
                  <CategoryImage image={category.image} name={category.name} className="size-28" />
                  {!category.image && <p className="text-sm text-neutral-500">No image added.</p>}
                </div>
              )}
            </SectionCard>
          </div>

          {showBrands && (
            <SectionCard icon={Tag} title="Allowed Brands">
              <div className="p-5">
                {isEditing && canEdit ? (
                  <AllowedBrandsField selection={brandSelection} disabled={fieldsLocked} label="" />
                ) : brandSelection.loading ? (
                  <p className="text-sm text-neutral-400">Loading brands...</p>
                ) : brandSelection.error ? (
                  <div className="flex items-center gap-2">
                    <p role="alert" className="text-sm text-red-600">{brandSelection.error}</p>
                    <Button type="button" size="sm" variant="ghost" onClick={brandSelection.reload}>Retry</Button>
                  </div>
                ) : selectedBrands.length === 0 ? (
                  <p className="text-sm text-neutral-500">No brand limit is set, so products in this category can use any brand.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedBrands.map((brand) => (
                      <span key={brand.id} className="inline-flex items-center rounded-lg bg-primary-50 px-2.5 py-1 text-sm text-primary-700">{brand.name}</span>
                    ))}
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {isSubcategory ? (
            <SectionCard icon={Network} title="Variants" count={(variantsById[category.id] || []).length} hint="Product types of this subcategory">
              <div className="p-5">
                <VariantChips variants={variantsById[category.id]} />
              </div>
            </SectionCard>
          ) : (
            <SectionCard icon={Network} title="Subcategories" count={subcategories.length + drafts.length}
              hint="Group related products, with the variants of each subcategory.">
              <div className="space-y-4 p-4 sm:p-5">
                {subcategories.length === 0 && drafts.length === 0 && (
                  <p className="py-2 text-sm text-neutral-500">No subcategories added yet.{canAddSubcategory ? (isEditing ? ' Add one below.' : ' Use Add Subcategory above to create one.') : ''}</p>
                )}
                {subcategories.map((subcategory, index) => (
                  <article key={subcategory.id} className="min-w-0 overflow-hidden rounded-2xl border border-primary-100 bg-surface" aria-label={`Subcategory ${subcategory.name}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-4 py-2.5">
                      <p className="flex min-w-0 items-center gap-3 text-base font-semibold text-neutral-900">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-100 text-xs font-semibold tabular-nums text-primary-700">{index + 1}</span>
                        <span className="break-words">{subcategory.name}</span>
                      </p>
                      <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={isSaving} onClick={() => navigate(`/admin/categories/${subcategory.id}`)}>
                        View Details
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-2 lg:gap-8">
                      <div className="space-y-4">
                        <InfoRow label="Variants"><VariantChips variants={variantsById[subcategory.id]} /></InfoRow>
                        {subcategory.description && <InfoRow label="Description"><p className="whitespace-pre-line text-pretty">{subcategory.description}</p></InfoRow>}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-neutral-500">Subcategory Image</p>
                        <div className="mt-1 flex items-center gap-4">
                          <CategoryImage image={subcategory.image} name={subcategory.name} className="size-[4.5rem]" />
                          {!subcategory.image && <p className="text-sm text-neutral-500">No image added.</p>}
                        </div>
                      </div>
                    </div>
                  </article>
                ))}

                {isEditing && drafts.map((draft, index) => (
                  <fieldset key={draft.id} disabled={fieldsLocked} className="min-w-0 overflow-hidden rounded-2xl border border-primary-100 bg-surface">
                    <legend className="sr-only">New subcategory {index + 1}</legend>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-4 py-2.5">
                      <p className="flex min-w-0 items-center gap-3 text-base font-semibold text-neutral-900">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-100 text-xs font-semibold tabular-nums text-primary-700">{subcategories.length + index + 1}</span>
                        <span className="break-words">{draft.name.trim() || 'New Subcategory'}</span>
                        <Badge variant="primary">New</Badge>
                      </p>
                      <button type="button" onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))}
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50">
                        <Trash2 className="size-4" aria-hidden="true" /> Remove Subcategory
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-2 lg:gap-8">
                      <div className="space-y-4">
                        <Input label="Sub Category Name" required value={draft.name} placeholder="e.g. Casual Footwear"
                          onChange={(event) => updateDraft(draft.id, { name: event.target.value })} />
                        <div className="space-y-3">
                          <div className="flex items-end gap-2">
                            <Input label="Variants" placeholder="Enter variant name" maxLength={150} value={draft.variantDraft} className="min-w-0 flex-1" list={`product-type-suggestions-${draft.id}`}
                              onChange={(event) => updateDraft(draft.id, { variantDraft: event.target.value })}
                              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addVariant(draft) } }} />
                            <ProductTypeSuggestions id={`product-type-suggestions-${draft.id}`} />
                            <Button type="button" variant="outline" className="rounded-full" onClick={() => addVariant(draft)}><Plus className="size-4" aria-hidden="true" /> Add</Button>
                          </div>
                          {draft.variants.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {draft.variants.map((variantName) => (
                                <span key={variantName} className="inline-flex max-w-full items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-3 py-1 text-sm text-primary-800">
                                  <span className="min-w-0 break-words">{variantName}</span>
                                  <button type="button" aria-label={`Remove Variant ${variantName} from ${draft.name || `new subcategory ${index + 1}`}`}
                                    className="shrink-0 rounded-full p-0.5 hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-primary-500"
                                    onClick={() => updateDraft(draft.id, { variants: draft.variants.filter((item) => item !== variantName) })}>
                                    <X className="size-3.5" aria-hidden="true" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        {errors[draft.id] && <p role="alert" className="text-xs text-red-600">{errors[draft.id]}</p>}
                      </div>
                      <CategoryImageUpload compact label="Subcategory Image" image={draft.image} name={`New subcategory ${index + 1}`} disabled={imageLocked}
                        onChange={(event) => handleImageUpload(event, draft.id)} onRemove={() => updateDraft(draft.id, { image: '' })} />
                    </div>
                  </fieldset>
                ))}

                {isEditing && canAddSubcategory && (
                  <Button type="button" variant="outline" className="rounded-full" disabled={fieldsLocked} onClick={() => setDrafts((current) => [...current, newDraft()])}>
                    <Plus className="size-4" aria-hidden="true" /> Add Another Subcategory
                  </Button>
                )}
              </div>
            </SectionCard>
          )}

          {isEditing && (
            <div className="sticky bottom-0 z-10 py-3">
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button type="button" variant="secondary" className="rounded-full px-6" disabled={isSaving} onClick={cancelEditing}>
                  Cancel
                </Button>
                <Button type="submit" className="rounded-full px-6" loading={isSaving}
                  disabled={Boolean(uploadingImages) || (canEdit && !isSubcategory && (brandSelection.loading || Boolean(brandSelection.error)))}>
                  <Check className="size-4" aria-hidden="true" />
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </form>
  )
}
