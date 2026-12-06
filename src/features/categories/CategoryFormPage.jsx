import AllowedBrandsField from '../../components/ui/AllowedBrandsField'
import { useCategoryBrandSelection } from '../../hooks/useCategoryBrandSelection'
import { usePermission } from '../../auth/usePermission'
import { useCallback, useEffect, useMemo, useRef, useState, useId } from 'react'
import { ArrowLeft, ImageIcon, Info, Layers, Network, Plus, RotateCcw, Tag, Trash2, Upload, X } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import ProductAssignmentBanner from './ProductAssignmentBanner'
import { createCategory, createSubcategoryVariant, listCategories, setCategoryBrands } from '../../api/categories'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import { readImageAsDataUrl } from '../../utils/imageFile'
import { getFileUrl } from '../../api/files'

const emptyForm = {
  name: '',
  image: '',
  description: '',
  subcategories: [],
}

const normalizeCategory = (category) => ({
  id: category.id,
  name: category.name || category.category_name || '',
  parentId: category.parent_id || category.parentId || '',
})

// A card with a tinted header band (icon + title), the layout of the Create Category design.
function SectionCard({ icon: Icon, title, hint, count, children, className = '' }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-primary-100 bg-surface shadow-(--shadow-card) ${className}`}>
      <header className="flex items-center gap-3 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-5 py-3.5">
        <Icon className="size-6 shrink-0 text-primary-700" strokeWidth={1.6} aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-neutral-900">
            {title}
            {count !== undefined && <span className="ml-1.5 text-primary-600">({count})</span>}
            {hint && <span className="ml-2 text-sm font-normal text-neutral-500">{hint}</span>}
          </h3>
        </div>
      </header>
      {children}
    </section>
  )
}

function CategoryImageUpload({ image, name, disabled, onChange, onRemove, label, compact = false }) {
  const inputId = useId()
  return (
    <div className="space-y-2">
      {label && <p className="text-sm font-medium text-neutral-800">{label} <span className="font-normal text-neutral-500">(Optional)</span></p>}
      <div className="flex flex-wrap items-center gap-4">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface ${compact ? 'size-[4.5rem]' : 'size-28'} ${image ? 'border border-neutral-200 shadow-(--shadow-xs)' : 'border border-dashed border-neutral-300 bg-neutral-50'}`}>
          {image
            ? <img src={getFileUrl(image)} alt={`${name} preview`} className="size-full object-contain p-1.5" />
            : <ImageIcon className={compact ? 'size-6 text-neutral-400' : 'size-8 text-neutral-400'} strokeWidth={1.5} aria-hidden="true" />}
        </div>
        <div className="min-w-0 space-y-2.5">
          <p className="text-xs text-neutral-500">PNG, JPG or WebP. Up to 2MB.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={inputId} className={`relative inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-surface px-4 py-2 text-sm font-medium text-neutral-900 shadow-(--shadow-xs) transition-colors focus-within:ring-2 focus-within:ring-primary-500 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-primary-300 hover:bg-primary-50'}`}>
              <Upload className="size-4" aria-hidden="true" />
              {image ? 'Replace Image' : 'Upload Image'}
              <input id={inputId} type="file" aria-label={`${image ? 'Replace' : 'Upload'} ${name} image`}
                accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={disabled} onChange={onChange} />
            </label>
            {image && <button type="button" disabled={disabled} onClick={onRemove} aria-label={`Remove ${name} image`}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-50">
              <Trash2 className="size-4" aria-hidden="true" /> Remove
            </button>}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CategoryFormPage() {
  const navigate = useNavigate()
  // Opened for a product (e.g. from its detail page): the banner shows where that product is assigned today.
  const productId = useSearchParams()[0].get('productId') || ''
  const { can } = usePermission()
  const canSetBrands = can('products', 'edit')
  const brandSelection = useCategoryBrandSelection(null, canSetBrands)
  const [formData, setFormData] = useState(emptyForm)
  const [categories, setCategories] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [uploadingImages, setUploadingImages] = useState(0)
  const saved = useRef({ categoryId: '', children: {}, variants: new Set() })

  const fieldsDisabled = isSaving || Boolean(saved.current.categoryId)
  const imageControlsDisabled = fieldsDisabled || Boolean(uploadingImages)

  const loadCategories = useCallback(async () => {
    const result = await listCategories()

    if (result.success) {
      setCategories(result.categories.map(normalizeCategory))
    }
  }, [])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  const hasChanges = useMemo(() => JSON.stringify(formData) !== JSON.stringify(emptyForm), [formData])

  const updateField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setFormError('')
  }

  const updateSubcategory = (id, changes) => {
    setFormData((current) => ({ ...current, subcategories: current.subcategories.map((item) => item.id === id ? { ...item, ...changes } : item) }))
    setErrors((current) => ({ ...current, [id]: '' }))
    setFormError('')
  }

  const handleImageUpload = async (event, subcategoryId) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setFormError('')
    setUploadingImages((count) => count + 1)
    try {
      const image = await readImageAsDataUrl(file)
      if (subcategoryId) updateSubcategory(subcategoryId, { image })
      else updateField('image', image)
    } catch (error) {
      setFormError(error.message)
    } finally {
      setUploadingImages((count) => count - 1)
    }
  }

  const addSubcategory = () => {
    setFormData((current) => ({ ...current, subcategories: [...current.subcategories,
      { id: crypto.randomUUID(), name: '', image: '', variants: [], variantDraft: '' },
    ] }))
  }

  const removeSubcategory = (id) => {
    setFormData((current) => ({ ...current, subcategories: current.subcategories.filter((item) => item.id !== id) }))
  }

  const addVariant = (subcategory) => {
    const name = subcategory.variantDraft.trim()
    if (!name || name.length > 150) {
      setErrors((current) => ({ ...current, [subcategory.id]: 'Enter a Variant name of 1 to 150 characters.' }))
      return
    }
    if (subcategory.variants.some((item) => item.toLowerCase() === name.toLowerCase())) {
      setErrors((current) => ({ ...current, [subcategory.id]: 'This Variant is already added.' }))
      return
    }
    updateSubcategory(subcategory.id, { variants: [...subcategory.variants, name], variantDraft: '' })
  }

  const validate = () => {
    const nextErrors = {}
    const name = formData.name.trim()
    const duplicate = Boolean(name) && categories.some((category) => category.name.trim().toLowerCase() === name.toLowerCase())

    if (!name || name === '.') {
      nextErrors.name = 'Enter a valid category name.'
    } else if (name.length > 150) {
      nextErrors.name = 'Category name must be 150 characters or fewer.'
    }

    if (duplicate) {
      nextErrors.name = 'Category name already exists.'
    }
    const childNames = new Set()
    for (const child of formData.subcategories) {
      const childName = child.name.trim().toLowerCase()
      if (!childName || childName === '.') nextErrors[child.id] = 'Enter a valid Sub Category Name.'
      else if (childNames.has(childName)) nextErrors[child.id] = 'Subcategory name already added.'
      childNames.add(childName)
      if (child.variantDraft.trim()) nextErrors[child.id] = 'Click Add to include the pending Variant before saving.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSaving || uploadingImages || (canSetBrands && (brandSelection.loading || brandSelection.error)) || !validate()) return

    setIsSaving(true)
    setFormError('')

    const result = saved.current.categoryId
      ? { success: true, category: { id: saved.current.categoryId } }
      : await createCategory({ name: formData.name, image: formData.image, description: formData.description, parentId: null })

    if (!result.success) {
      setFormError(result.error)
      setIsSaving(false)
      return
    }

    const parentId = result.category?.id
    if (!parentId) {
      setFormError('The category response did not include an ID. Reload the category list before retrying.')
      setIsSaving(false)
      return
    }
    saved.current.categoryId = parentId
    if (canSetBrands && !saved.current.brandsSaved) {
      const mapping = await setCategoryBrands(parentId, brandSelection.selectedIds)
      if (!mapping.success) {
        setFormError(mapping.error)
        setIsSaving(false)
        return
      }
      saved.current.brandsSaved = true
    }
    if (formData.subcategories.length > 0 && parentId) {
      // Sequential, not Promise.all - parallel creates under the same parent can race/conflict
      // on the backend (e.g. a duplicate-name check reading before a sibling's insert commits).
      const failures = []
      for (const subcategory of formData.subcategories) {
        if (saved.current.children[subcategory.id]) continue
        const child = await createCategory({ name: subcategory.name, image: subcategory.image, parentId })
        if (child.success && child.category?.id) {
          saved.current.children[subcategory.id] = child.category.id
        } else {
          failures.push({ name: subcategory.name, error: child.success ? 'Unknown error.' : child.error })
        }
      }

      if (failures.length > 0) {
        setFormError(
          [
            'The category has already been saved. Retry below only retries the subcategories that failed - it will not create the category again.',
            ...failures.map((failure) => `• ${failure.name}: ${failure.error}`),
          ].join('\n'),
        )
        setIsSaving(false)
        return
      }
    }

    for (const subcategory of formData.subcategories) {
      const target = { id: saved.current.children[subcategory.id] }
      const names = subcategory.variants

      for (const [sortOrder, name] of names.entries()) {
        const savedKey = `${target.id}:${name.toLowerCase()}`
        if (saved.current.variants.has(savedKey)) continue
        const variant = await createSubcategoryVariant(target.id, { name, sort_order: sortOrder })
        if (!variant.success) {
          setFormError(`Category saved, but Variant "${name}" could not be saved: ${variant.error} Retry to continue without duplicating saved categories.`)
          setIsSaving(false)
          return
        }
        saved.current.variants.add(savedKey)
      }
    }

    navigate('/admin/categories')
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/categories')}
          aria-label="Back to Categories"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-surface text-neutral-600 transition-colors hover:border-primary-300 hover:text-primary-700"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <nav className="flex items-center gap-2 text-sm text-neutral-400">
          <Link to="/admin/products" className="hover:text-primary-700">Catalog</Link>
          <span aria-hidden="true">/</span>
          <Link to="/admin/categories" className="hover:text-primary-700">Categories</Link>
          <span aria-hidden="true">/</span>
          <span className="text-neutral-700">Create Category</span>
        </nav>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-primary-100 bg-linear-to-br from-primary-50 to-surface text-primary-700 shadow-(--shadow-xs)">
            <Layers className="size-7" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">Create Category</h2>
            <p className="mt-0.5 text-sm text-neutral-500">{productId ? 'Create a new category or manage categories for products.' : 'Add a new category and organize products with optional subcategories.'}</p>
          </div>
        </div>
        <Badge variant="neutral">Draft</Badge>
      </div>

      {productId && <ProductAssignmentBanner productId={productId} categories={categories} />}

      {formError && (
        <div className="whitespace-pre-line rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        <SectionCard icon={Info} title="Category Information">
          <div className="space-y-4 p-5">
            <Input label="Category Name" maxLength={150} disabled={fieldsDisabled} placeholder="e.g. Footwear"
              value={formData.name} onChange={(event) => updateField('name', event.target.value)} error={errors.name} required />
            <Input as="textarea" label="Description" disabled={fieldsDisabled} placeholder="Describe the products in this category..."
              maxLength={500} value={formData.description} onChange={(event) => updateField('description', event.target.value)} inputClassName="min-h-24" />
          </div>
        </SectionCard>
        <SectionCard icon={ImageIcon} title="Category Image" hint="(Optional)">
          <div className="p-5">
            <CategoryImageUpload image={formData.image} name="Category" disabled={imageControlsDisabled}
              onChange={(event) => handleImageUpload(event)} onRemove={() => updateField('image', '')} />
          </div>
        </SectionCard>
      </div>

      {canSetBrands && (
        <SectionCard icon={Tag} title="Allowed Brands">
          <div className="p-5">
            <AllowedBrandsField selection={brandSelection} disabled={fieldsDisabled} label="" />
          </div>
        </SectionCard>
      )}

      <section className="overflow-hidden rounded-2xl border border-primary-100 bg-surface shadow-(--shadow-card)" aria-labelledby="subcategories-heading">
        <header className="flex items-center gap-3 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-5 py-3.5">
          <Network className="size-6 shrink-0 text-primary-700" strokeWidth={1.6} aria-hidden="true" />
          <div className="min-w-0">
            <h3 id="subcategories-heading" className="text-base font-semibold text-neutral-900">Subcategories <span className="text-primary-600">({formData.subcategories.length})</span></h3>
            <p className="text-xs text-neutral-500">Group related products and add variants for each subcategory.</p>
          </div>
        </header>
        <div className="space-y-4 p-4 sm:p-5">
          {formData.subcategories.length === 0 && <p className="py-2 text-sm text-neutral-500">No subcategories added. Add one below, or save this Category on its own.</p>}
          {formData.subcategories.map((subcategory, index) => (
            <fieldset key={subcategory.id} disabled={fieldsDisabled} className="min-w-0 overflow-hidden rounded-2xl border border-primary-100 bg-surface">
              <legend className="sr-only">Subcategory {index + 1}</legend>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-4 py-2.5">
                <p className="flex min-w-0 items-center gap-3 text-base font-semibold text-neutral-900">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-100 text-xs font-semibold tabular-nums text-primary-700">{index + 1}</span>
                  <span className="break-words">{subcategory.name.trim() || 'New Subcategory'}</span>
                </p>
                <button type="button" onClick={() => removeSubcategory(subcategory.id)}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50">
                  <Trash2 className="size-4" aria-hidden="true" /> Remove Subcategory
                </button>
              </div>
              <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-2 lg:gap-8">
                <div className="space-y-4">
                  <Input label="Sub Category Name" required value={subcategory.name} placeholder="e.g. Casual Footwear"
                    onChange={(event) => updateSubcategory(subcategory.id, { name: event.target.value })} />
                  <div className="space-y-3">
                    <div className="flex items-end gap-2">
                      <Input label="Variants" placeholder="Enter variant name" maxLength={150} value={subcategory.variantDraft} className="min-w-0 flex-1"
                        onChange={(event) => updateSubcategory(subcategory.id, { variantDraft: event.target.value })}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addVariant(subcategory) } }} />
                      <Button type="button" variant="outline" className="rounded-full" onClick={() => addVariant(subcategory)}><Plus className="size-4" aria-hidden="true" /> Add</Button>
                    </div>
                    {subcategory.variants.length > 0 && <div className="flex flex-wrap gap-2">
                      {subcategory.variants.map((name) => <span key={name} className="inline-flex max-w-full items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-3 py-1 text-sm text-primary-800">
                        <span className="min-w-0 break-words">{name}</span>
                        <button type="button" aria-label={`Remove Variant ${name} from ${subcategory.name || `Subcategory ${index + 1}`}`}
                          className="shrink-0 rounded-full p-0.5 hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-primary-500"
                          onClick={() => updateSubcategory(subcategory.id, { variants: subcategory.variants.filter((item) => item !== name) })}>
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </span>)}
                    </div>}
                  </div>
                  {errors[subcategory.id] && <p role="alert" className="text-xs text-red-600">{errors[subcategory.id]}</p>}
                </div>
                <CategoryImageUpload compact label="Subcategory Image" image={subcategory.image} name={`Subcategory ${index + 1}`} disabled={imageControlsDisabled}
                  onChange={(event) => handleImageUpload(event, subcategory.id)} onRemove={() => updateSubcategory(subcategory.id, { image: '' })} />
              </div>
            </fieldset>
          ))}
          <Button type="button" variant="outline" className="rounded-full" disabled={fieldsDisabled} onClick={addSubcategory}>
            <Plus className="size-4" aria-hidden="true" /> Add Another Subcategory
          </Button>
        </div>
      </section>

      <div className="sticky bottom-0 z-10 py-3">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" className="rounded-full px-6" disabled={isSaving} onClick={() => navigate('/admin/categories')}>
            Cancel
          </Button>
          <Button type="submit" className="rounded-full px-6" loading={isSaving} disabled={!hasChanges || Boolean(uploadingImages) || (canSetBrands && (brandSelection.loading || Boolean(brandSelection.error)))}>
            {saved.current.categoryId ? (
              <>
                <RotateCcw className="size-4" aria-hidden="true" />
                Retry Failed Subcategories
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Create Category
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  )
}
