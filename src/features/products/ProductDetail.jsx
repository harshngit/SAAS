import { variantMargin } from '../../utils/productVariants'
import { listCategories } from '../../api/categories'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Boxes,
  Calendar,
  Coins,
  Download,
  Edit,
  FileText,
  ImageIcon,
  IndianRupee,
  Info,
  Layers,
  Package,
  Paperclip,
  Pencil,
  Percent,
  Plus,
  Power,
  Receipt,
  Ruler,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  Video,
} from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import EmptyState from '../../components/ui/EmptyState'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import SectionCard from '../../components/ui/SectionCard'
import { getFileUrl } from '../../api/files'
import {
  addProductAttachments,
  deleteProduct,
  deleteProductAttachment,
  getProduct,
  getProductBatches,
  getProductSerials,
  listProductAttachments,
  updateProduct,
} from '../../api/products'
import { formatCurrency } from '../../utils/format'
import { formatVariantCurrency, normalizeApiProduct } from './productUtils'
import ProductForm from './ProductForm'
import { isRefusedSave } from '../../hooks/useStagedUploads'

function formatDateLabel(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function Field({ label, value, linkTo, linkLabel }) {
  return (
    <div>
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="mt-1 text-sm font-medium text-neutral-900">{value || '—'}</p>
      {linkTo && <Link to={linkTo} className="mt-0.5 inline-block text-xs font-medium text-primary-700 hover:underline">{linkLabel}</Link>}
    </div>
  )
}

// One summary tile of the header row: tinted icon circle on the left, label + big value on the right.
const TILE_TONES = {
  primary: 'bg-primary-100 text-primary-700',
  success: 'bg-emerald-100 text-emerald-600',
  info: 'bg-sky-100 text-sky-600',
  warning: 'bg-amber-100 text-amber-600',
  neutral: 'bg-neutral-100 text-neutral-500',
}
function StatTile({ icon: Icon, tone = 'neutral', label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-surface-border bg-surface px-4 py-4 shadow-(--shadow-card)">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${TILE_TONES[tone]}`}><Icon className="size-5" aria-hidden="true" /></span>
      <div className="min-w-0">
        <p className="text-sm text-neutral-600">{label}</p>
        <p className="truncate text-xl font-bold text-neutral-900">{value}</p>
      </div>
    </div>
  )
}

// "Label : value" rows with a dotted rule, as in the reference. rows: [label, value, { linkTo, linkLabel }?]
function KeyValueRows({ rows, compact = false, plain = false }) {
  return (
    <dl>
      {rows.map(([label, value, extra]) => (
        <div key={label} className={`grid grid-cols-[minmax(0,1fr)_0.75rem_minmax(0,1.1fr)] items-baseline gap-x-1 ${plain ? '' : 'border-b border-dotted border-neutral-300 last:border-b-0'} ${compact ? 'py-1.5 text-[0.8rem]' : 'py-2 text-sm'}`}>
          <dt className="text-neutral-700">{label}</dt>
          <span className="text-neutral-400" aria-hidden="true">:</span>
          <dd className="min-w-0 break-words font-semibold text-neutral-900">
            {value || value === 0 ? value : '—'}
            {extra?.linkTo && <Link to={extra.linkTo} className="mt-0.5 block text-xs font-medium text-primary-700 hover:underline">{extra.linkLabel}</Link>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

// A small bordered block inside the Specifications card.
function SubCard({ icon: Icon, title, children }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-primary-100 bg-surface">
      <div className="flex items-center gap-2.5 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-4 py-2.5">
        <Icon className="size-5 shrink-0 text-primary-700" strokeWidth={1.6} aria-hidden="true" />
        <h4 className="text-sm font-semibold text-neutral-900">{title}</h4>
      </div>
      <div className="px-4 py-2">{children}</div>
    </div>
  )
}

function DocumentLink({ label, url }) {
  return (
    <div>
      <p className="text-xs text-neutral-400">{label}</p>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline"
        >
          <Download className="size-3.5" aria-hidden="true" />
          View file
        </a>
      ) : (
        <p className="mt-1 text-sm font-medium text-neutral-900">—</p>
      )}
    </div>
  )
}

function HeroThumbnail({ src, alt }) {
  const [hasError, setHasError] = useState(false)

  if (src && !hasError) {
    return (
      <img
        src={src}
        alt={alt}
        onError={() => setHasError(true)}
        className="size-16 shrink-0 rounded-xl border border-neutral-100 object-cover sm:size-20"
      />
    )
  }

  return (
    <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-neutral-100 bg-neutral-50 text-neutral-300 sm:size-20">
      <Package className="size-6" aria-hidden="true" />
    </div>
  )
}

const statusLabel = { active: 'Active', inactive: 'Inactive', discontinued: 'Discontinued' }

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [product, setProduct] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  // Where the Edit form opens: null = the first section (plain Edit); otherwise one of the entry points below.
  const [formEntry, setFormEntry] = useState(null)
  const openForm = (entry = null) => {
    setFormEntry(entry)
    setIsFormOpen(true)
  }
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [formErrorFields, setFormErrorFields] = useState([])
  const [formFieldErrors, setFormFieldErrors] = useState({})
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false)
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [statusError, setStatusError] = useState('')
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [activeImage, setActiveImage] = useState(0)

  const [batches, setBatches] = useState([])
  const [serials, setSerials] = useState([])
  const [attachments, setAttachments] = useState([])
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false)
  const [attachmentError, setAttachmentError] = useState('')
  const [deletingAttachmentId, setDeletingAttachmentId] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadProduct() {
      setIsLoading(true)
      setLoadError('')

      const [result, batchesResult, serialsResult, attachmentsResult, categoriesResult] = await Promise.all([
        getProduct(id),
        getProductBatches(id),
        getProductSerials(id),
        listProductAttachments(id),
        listCategories(),
      ])

      if (!isMounted) return

      setIsLoading(false)

      // Batches/serials/attachments are best-effort extras - a product that isn't
      // batch/serial-tracked simply returns an empty list, not an error.
      if (batchesResult.success) setBatches(batchesResult.batches)
      if (serialsResult.success) setSerials(serialsResult.serials)
      if (attachmentsResult.success) setAttachments(attachmentsResult.attachments)

      if (!result.success) {
        setLoadError(result.error)
        return
      }

      const normalized = normalizeApiProduct(result.product)
      // Fallback only - normalizeApiProduct already reads the product's own embedded
      // subcategory.parent_name (crm_changes18/19) and formats "Parent › Sub" itself. This only
      // fills in when that was missing, and keeps the SAME "Parent › Sub" format when it does.
      if (categoriesResult.success) {
        if (!normalized.categoryLabel) {
          normalized.categoryLabel = categoriesResult.categories.find((category) => category.id === normalized.categoryId)?.name || normalized.categoryLabel
        }
        if (!normalized.subCategory) {
          const match = categoriesResult.categories.find((category) => category.id === normalized.subCategoryId)
          const parentMatch = match?.parent_id ? categoriesResult.categories.find((category) => category.id === match.parent_id) : null
          normalized.subCategory = match ? (parentMatch?.name ? `${parentMatch.name} › ${match.name}` : match.name) : normalized.subCategory
        }
      }
      setProduct(normalized)
    }

    loadProduct()

    return () => {
      isMounted = false
    }
  }, [id])

  if (isLoading) {
    return <LoadingSpinner variant="detail" layout="product" label="Loading product details..." />
  }

  if (!product) {
    return (
      <Card>
        <EmptyState
          icon={Package}
          title="Product not found"
          description={loadError || 'This product may have been deleted or the link is out of date.'}
          action={{ label: 'Back to Products', onClick: () => navigate('/admin/products') }}
        />
      </Card>
    )
  }

  const sellingPrices = product.variants.length
    ? product.variants.map((variant) => variant.sellingPrice).filter((value) => value !== '' && value != null).map(Number)
    : product.sellingPrice !== '' && product.sellingPrice != null ? [Number(product.sellingPrice)] : []
  const priceRange = !sellingPrices.length ? '—' : Math.min(...sellingPrices) === Math.max(...sellingPrices)
    ? formatCurrency(sellingPrices[0]) : `${formatCurrency(Math.min(...sellingPrices))} - ${formatCurrency(Math.max(...sellingPrices))}`
  const avgGst = product.gstVatRate === '' ? null : Number(product.gstVatRate)
  const margins = product.variants.length ? product.variants.map(variantMargin).filter((value) => value != null) : [variantMargin(product)].filter((value) => value != null)
  const avgMargin = margins.length ? Math.round(margins.reduce((sum, value) => sum + value, 0) / margins.length) : null

  const hasVariants = product.variants.length > 0
  const variantValues = (key) => product.variants.filter((variant) => variant[key] !== '' && variant[key] != null).map((variant) => Number(variant[key])).filter(Number.isFinite)
  const rangeText = (values, suffix = '') => {
    if (!values.length) return ''
    const low = Math.min(...values)
    const high = Math.max(...values)
    const show = (value) => (suffix === '%' ? `${value}%` : formatCurrency(value))
    return low === high ? show(low) : `${show(low)} - ${show(high)}`
  }
  const money0 = (value) => (value !== '' && value != null ? formatCurrency(Number(value)) : '')
  const purchaseText = hasVariants ? rangeText(variantValues('purchasePrice')) : money0(product.purchasePrice)
  const mrpText = hasVariants ? rangeText(variantValues('mrp')) : money0(product.mrp)
  const discountText = hasVariants ? rangeText(variantValues('discountPercent'), '%') : product.discountPercent !== '' && product.discountPercent != null ? `${product.discountPercent}%` : ''
  const profits = hasVariants
    ? product.variants.filter((variant) => variant.sellingPrice !== '' && variant.purchasePrice !== '').map((variant) => Number(variant.sellingPrice) - Number(variant.purchasePrice)).filter(Number.isFinite)
    : product.sellingPrice !== '' && product.purchasePrice !== '' && product.sellingPrice != null && product.purchasePrice != null ? [Number(product.sellingPrice) - Number(product.purchasePrice)] : []
  const profitText = rangeText(profits) || '—'
  const galleryImages = [...new Set([product.coverImage, ...(product.images || [])].filter(Boolean).map((image) => getFileUrl(image)))]
  // [label, saved file, the Edit form's field name] - Upload / Replace opens the form on that very field.
  const documentSlots = [
    ['Catalog / Brochure', product.catalogBrochure, 'catalogBrochure'],
    ['Product Manual', product.productManual, 'productManual'],
    ['Product Datasheet', product.productDatasheet, 'productDatasheet'],
    ['Compliance Certificate', product.complianceCertificate, 'complianceCertificate'],
    ['Warranty Document', product.warrantyDocument, 'warrantyDocument'],
  ]

  const handleSaveProduct = async (productData) => {
    setIsSaving(true)
    setFormError('')
    setFormErrorFields([])
    setFormFieldErrors({})

    const result = await updateProduct(product.id, productData)

    setIsSaving(false)

    if (!result.success) {
      setFormError(result.error)
      setFormErrorFields(result.errorFields || [])
      setFormFieldErrors(result.fieldErrors || {})
      // 4xx = nothing was saved: the form may delete its own uploads again.
      return { rejected: isRefusedSave(result.status) }
    }

    setProduct(normalizeApiProduct(result.product, productData))
    setIsFormOpen(false)
  }

  const handleToggleStatus = async () => {
    const nextIsActive = product.status !== 'active'
    setIsUpdatingStatus(true)
    setStatusError('')

    const result = await updateProduct(product.id, { isActive: nextIsActive })

    setIsUpdatingStatus(false)

    if (!result.success) {
      setStatusError(result.error)
      return
    }

    setProduct(normalizeApiProduct(result.product, product))
    setIsStatusModalOpen(false)
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    setDeleteError('')

    const result = await deleteProduct(product.id)

    setIsDeleting(false)

    if (!result.success) {
      setDeleteError(result.error)
      return
    }

    navigate('/admin/products')
  }

  const handleUploadAttachments = async (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    setIsUploadingAttachment(true)
    setAttachmentError('')

    const result = await addProductAttachments(product.id, files)

    setIsUploadingAttachment(false)

    if (!result.success) {
      setAttachmentError(result.error)
      return
    }

    setAttachments(result.attachments)
  }

  const handleDeleteAttachment = async (attachmentId) => {
    setDeletingAttachmentId(attachmentId)
    setAttachmentError('')

    const result = await deleteProductAttachment(product.id, attachmentId)

    setDeletingAttachmentId('')

    if (!result.success) {
      setAttachmentError(result.error)
      return
    }

    setAttachments((current) => current.filter((attachment) => (attachment.id || attachment.file_id) !== attachmentId))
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
        product={product}
        entry={formEntry}
        onSave={handleSaveProduct}
        saving={isSaving}
        formError={formError}
        formErrorFields={formErrorFields}
        formFieldErrors={formFieldErrors}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <Button variant="secondary" size="sm" className="rounded-full" onClick={() => navigate('/admin/products')}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
          <HeroThumbnail src={getFileUrl(product.coverImage)} alt={product.name} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-neutral-900">{product.name}</h1>
              <Badge variant={product.status === 'active' ? 'success' : 'danger'}>
                {product.status === 'active' ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            {(product.productId || product.sku) && (
              <p className="mt-0.5 text-xs text-neutral-500">
                {[product.productId ? `Product ID: ${product.productId}` : '', product.sku ? `SKU: ${product.sku}` : ''].filter(Boolean).join(' | ')}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {product.brand && <Badge variant="primary">{product.brand}</Badge>}
              {(product.categoryLabel || product.category) && <Badge variant="primary">{product.categoryLabel || product.category}</Badge>}
              {product.subCategory && <Badge variant="primary">{product.subCategory}</Badge>}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
              {product.createdAt && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3" aria-hidden="true" />
                  Created: {formatDateLabel(product.createdAt)}
                </span>
              )}
              {product.updatedAt && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3" aria-hidden="true" />
                  Updated: {formatDateLabel(product.updatedAt)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => openForm()}>
            <Edit className="size-4" aria-hidden="true" />
            Edit
          </Button>
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => setIsStatusModalOpen(true)}>
            <Power className="size-4" aria-hidden="true" />
            {product.status === 'active' ? 'Deactivate' : 'Activate'}
          </Button>
          <Button variant="danger" size="sm" className="rounded-full" onClick={() => setIsDeleteModalOpen(true)}>
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatTile icon={Boxes} tone="primary" label="Variants" value={product.variants.length} />
        <StatTile icon={IndianRupee} tone="success" label="Selling Price" value={priceRange} />
        <StatTile icon={Percent} tone="info" label={hasVariants ? 'Avg. GST Rate' : 'GST Rate'} value={avgGst == null ? '—' : `${avgGst}%`} />
        <StatTile icon={TrendingUp} tone="warning" label={hasVariants ? 'Avg. Margin' : 'Margin'} value={avgMargin == null ? '—' : `${avgMargin}%`} />
        <StatTile icon={Package} tone="neutral" label="Total Stock" value={product.totalStock} />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
       <div className="space-y-5">
        <SectionCard icon={FileText} title="Product Overview">
          <div className="px-5 py-3">
            <KeyValueRows rows={[
              ['Product Name', product.name],
              ['SKU', product.sku],
              ['Category', product.categoryLabel, { linkTo: `/admin/categories/new?productId=${product.id}`, linkLabel: 'View assignment / create category' }],
              ['Sub Category', product.subCategory],
              ['Brand', product.brand],
              ['Short Name', product.shortName],
              ['Barcode', product.barcode],
            ]} />
          </div>
        </SectionCard>

        <SectionCard icon={Info} title="Overview">
          <p className="px-5 py-4 text-sm leading-6 text-neutral-700">{product.description || 'No description added.'}</p>
        </SectionCard>
       </div>

       <div className="space-y-5">
        {(galleryImages.length > 0 || product.videoUrl) && (
          <SectionCard icon={ImageIcon} title="Images & Media">
            <div className="flex gap-3 p-4">
              <div className="flex min-h-56 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-neutral-100 bg-neutral-50">
                {galleryImages.length > 0
                  ? <img src={galleryImages[activeImage] || galleryImages[0]} alt={product.name} className="max-h-80 w-full object-contain" />
                  : <ImageIcon className="size-10 text-neutral-300" aria-hidden="true" />}
              </div>
              {(galleryImages.length > 1 || product.videoUrl) && (
                <div className="flex w-24 shrink-0 flex-col gap-2.5">
                  {galleryImages.map((src, index) => (
                    <button key={src + index} type="button" onClick={() => setActiveImage(index)} aria-label={`Show image ${index + 1}`} aria-pressed={index === activeImage}
                      className={`overflow-hidden rounded-xl border-2 bg-neutral-50 transition-colors ${index === activeImage ? 'border-primary-500' : 'border-neutral-100 hover:border-primary-200'}`}>
                      <img src={src} alt={`${product.name} ${index + 1}`} className="aspect-square w-full object-cover" />
                    </button>
                  ))}
                  {product.videoUrl && (
                    <a href={getFileUrl(product.videoUrl)} target="_blank" rel="noreferrer"
                      className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-neutral-200 bg-neutral-50 text-neutral-500 hover:border-primary-200 hover:text-primary-700">
                      <Video className="size-5" aria-hidden="true" />
                      <span className="text-xs font-medium">Video</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </SectionCard>
        )}

        <SectionCard icon={Tag} tone="green" title="Pricing & Profitability">
          <div className="space-y-2 px-5 py-3">
            <KeyValueRows plain rows={[
              ['Purchase Price', purchaseText],
              ['MRP', mrpText],
            ]} />
            <div className="flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary-800"><Tag className="size-4" aria-hidden="true" />Selling Price</span>
              <span className="text-xl font-bold text-primary-800">{priceRange}</span>
            </div>
            <KeyValueRows plain rows={[['Discount', discountText]]} />
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-amber-100 text-amber-600"><Percent className="size-5" aria-hidden="true" /></span>
                <div><p className="text-xs font-medium text-neutral-600">{hasVariants ? 'Avg. Margin' : 'Margin'}</p><p className="text-xl font-bold text-neutral-900">{avgMargin == null ? '—' : `${avgMargin}%`}</p></div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><Coins className="size-5" aria-hidden="true" /></span>
                <div><p className="text-xs font-medium text-neutral-600">Profit per Unit</p><p className="text-xl font-bold text-neutral-900">{profitText}</p></div>
              </div>
            </div>
          </div>
        </SectionCard>
       </div>
      </div>

      {product.variants.length > 0 && (
        <SectionCard icon={Layers} title="Variants" count={product.variants.length} subtitle="Size, tax and pricing configuration for this product."
          actions={<Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => openForm({ kind: 'add-variant' })}><Plus className="size-4" aria-hidden="true" />Add Variant</Button>}>
          <div className="overflow-x-auto p-3">
            <table className="w-full min-w-3xl overflow-hidden rounded-xl text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                  <th className="whitespace-nowrap px-4 py-3">#</th>
                  <th className="whitespace-nowrap px-4 py-3" />
                  <th className="whitespace-nowrap px-4 py-3">Variant Code</th>
                  <th className="whitespace-nowrap px-4 py-3">Variant (Size)</th>
                  <th className="whitespace-nowrap px-4 py-3">SKU</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Purchase Price</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Selling Price</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">MRP</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Stock</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Margin</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {product.variants.map((variant, index) => {
                  const margin = variantMargin(variant)
                  const money = (value) => formatVariantCurrency(value, variant.currency)

                  return (
                    <tr key={`${product.id}-${index}`} className="transition-colors hover:bg-primary-50/35">
                      <td className="px-4 py-2 text-neutral-500">{index + 1}</td>
                      <td className="px-4 py-2">
                        {variant.imageUrl ? (
                          <img src={getFileUrl(variant.imageUrl)} alt={variant.size} className="size-9 rounded-lg border border-neutral-100 object-cover" />
                        ) : (
                          <div className="flex size-9 items-center justify-center rounded-lg border border-neutral-100 bg-neutral-50 text-neutral-300">
                            <Package className="size-4" aria-hidden="true" />
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-neutral-500">{variant.variantCode || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-neutral-800">{variant.size}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-neutral-500">{variant.sku || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-neutral-600">{money(variant.purchasePrice)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium text-neutral-900">{money(variant.sellingPrice)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-neutral-600">{money(variant.mrp)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-neutral-600">
                        {variant.inventory?.openingStock === '' ? '—' : variant.inventory?.openingStock ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-neutral-500">{margin == null ? '—' : `${Math.round(margin)}%`}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">
                        <button type="button" onClick={() => openForm({ kind: 'variant', variantId: variant.id })} aria-label={`Edit variant ${variant.size}`}
                          className="inline-flex size-8 items-center justify-center rounded-full border border-neutral-200 text-neutral-600 transition-colors hover:border-primary-300 hover:text-primary-700">
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <SectionCard icon={Package} title="Specifications">
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <SubCard icon={Info} title="Classification">
              <KeyValueRows compact rows={[
                ['Lifecycle Status', statusLabel[product.statusValue] || statusLabel[product.status]],
                ['Product Type', product.productType],
                ['Manufacturer', product.manufacturer],
                ['Model Number', product.modelNumber],
                ['Unit of Measure', product.unitOfMeasure],
                ['Currency', product.currency],
              ]} />
            </SubCard>
            <SubCard icon={Tag} title="Pricing">
              <KeyValueRows compact rows={[
                ['Purchase Price', purchaseText],
                ['MRP', mrpText],
                ['Wholesale Price', hasVariants ? '' : money0(product.wholesalePrice)],
                ['Dealer Price', hasVariants ? '' : money0(product.dealerPrice)],
                ['Discount', discountText],
              ]} />
            </SubCard>
            <SubCard icon={Receipt} title="Tax & Purchase">
              <KeyValueRows compact rows={[
                ['HSN/SAC Code', product.hsnSacCode],
                ['Tax Category', product.taxCategory],
                ['GST/VAT Rate', product.gstVatRate !== '' ? `${product.gstVatRate}%` : ''],
                ['Tax Inclusive', product.taxInclusive ? 'Yes' : 'No'],
                ['Suppliers', product.suppliers?.map((supplier) => supplier.name || supplier).join(', ') || product.supplierName],
                ['Supplier Code', product.supplierProductCode],
                ['Lead Time', product.leadTime],
                ['Min. Order Qty', product.minimumOrderQuantity],
                ['Purchase Unit', product.purchaseUnit],
                ['Sales Unit', product.salesUnit],
                ['Commission Eligible', product.commissionEligible ? 'Yes' : 'No'],
                ['Commission %', product.commissionPercent !== '' ? `${product.commissionPercent}%` : ''],
                ['Default Discount', product.defaultDiscount !== '' ? `${product.defaultDiscount}%` : ''],
              ]} />
            </SubCard>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SubCard icon={Ruler} title="Physical Specifications">
              <KeyValueRows compact rows={[
                ['Weight', product.weight !== '' ? `${product.weight} ${product.weightUnit || ''}`.trim() : ''],
                ['Dimensions (L × W × H)', product.length || product.width || product.height ? `${product.length || 0} × ${product.width || 0} × ${product.height || 0}` : ''],
                ['Volume', product.volume],
                ['Color', product.color],
                ['Material', product.material],
                ['Size', product.size],
              ]} />
            </SubCard>
            <SubCard icon={Info} title="Additional Information">
              <KeyValueRows compact rows={[
                ['Warranty', product.warrantyPeriod ? `${product.warrantyPeriod} ${product.warrantyPeriodUnit || ''}`.trim() : ''],
                ['Shelf Life', product.shelfLife ? `${product.shelfLife} ${product.shelfLifeUnit || ''}`.trim() : ''],
                ['Country of Origin', product.countryOfOrigin],
                ['Launch Date', product.launchDate ? formatDateLabel(product.launchDate) : ''],
                ['End of Life Date', product.endOfLifeDate ? formatDateLabel(product.endOfLifeDate) : ''],
                ['Attribute Types', product.variantAttributes],
                ['Tags', product.productTags],
                ['Internal Notes', product.notes],
              ]} />
            </SubCard>
          </div>
        </div>
      </SectionCard>

      {(product.downloadableProduct || product.downloadFile) && (
        <SectionCard icon={Download} title="Digital Product Information">
          <div className="grid grid-cols-2 gap-4 p-5 lg:grid-cols-4">
            <Field label="Downloadable Product" value={product.downloadableProduct ? 'Yes' : 'No'} />
            <Field label="License Key Required" value={product.licenseKeyRequired ? 'Yes' : 'No'} />
            <Field label="Download Limit" value={product.downloadLimit} />
            <DocumentLink label="Download File" url={product.downloadFile} />
          </div>
        </SectionCard>
      )}

      {batches.length > 0 && (
        <SectionCard icon={Boxes} title="Batches" subtitle="Batch/expiry-tracked stock lots for this product" bodyClassName="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                  <th className="whitespace-nowrap px-5 py-3">Batch #</th>
                  <th className="whitespace-nowrap px-5 py-3">Warehouse</th>
                  <th className="whitespace-nowrap px-5 py-3 text-right">Quantity</th>
                  <th className="whitespace-nowrap px-5 py-3">Expiry</th>
                  <th className="whitespace-nowrap px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {batches.map((batch, index) => (
                  <tr key={batch.id || index}>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-neutral-800">{batch.batch_number || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-neutral-500">{batch.warehouse_name || batch.warehouse?.name || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-neutral-600">{batch.quantity ?? batch.in_stock_quantity ?? 0}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-neutral-500">{formatDateLabel(batch.expiry_date)}</td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <Badge variant={batch.is_expired ? 'danger' : 'success'} dot>
                        {batch.is_expired ? 'Expired' : `${batch.days_to_expiry ?? '?'}d left`}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
        </SectionCard>
      )}

      {serials.length > 0 && (
        <SectionCard icon={Boxes} title="Serial Numbers" subtitle="Individually tracked units for this product" bodyClassName="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                  <th className="whitespace-nowrap px-5 py-3">Serial Number</th>
                  <th className="whitespace-nowrap px-5 py-3">Status</th>
                  <th className="whitespace-nowrap px-5 py-3">Sold At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {serials.map((serial, index) => (
                  <tr key={serial.id || index}>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-neutral-800">{serial.serial_number}</td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <Badge variant={serial.status === 'sold' ? 'neutral' : 'success'}>{serial.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-neutral-500">{formatDateLabel(serial.sold_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
        </SectionCard>
      )}

      <SectionCard icon={Paperclip} title="Attachments" subtitle="Product documents and extra files attached to this product (up to 10)"
        actions={
          <label className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-4 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700">
            {isUploadingAttachment ? 'Uploading...' : <><Upload className="size-3.5" aria-hidden="true" />Upload</>}
            <input type="file" multiple className="sr-only" disabled={isUploadingAttachment || attachments.length >= 10} onChange={handleUploadAttachments} />
          </label>
        }>
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {documentSlots.map(([label, url, fieldName]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-100 bg-surface px-4 py-3 shadow-(--shadow-xs)">
                <p className="text-sm font-semibold text-neutral-900">{label}</p>
                <div className="flex items-center gap-2">
                  {url
                    ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-4 text-sm font-medium text-primary-700 hover:bg-primary-100"><Download className="size-3.5" aria-hidden="true" />View file</a>
                    : <span className="flex h-9 min-w-24 items-center justify-center rounded-xl border border-dashed border-neutral-200 px-3 text-xs text-neutral-400">No file</span>}
                  <button type="button" onClick={() => openForm({ kind: 'field', field: fieldName })} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-200 px-4 text-sm font-medium text-neutral-700 transition-colors hover:border-primary-300 hover:text-primary-700">
                    <Upload className="size-3.5" aria-hidden="true" />{url ? 'Replace' : 'Upload'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {attachmentError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{attachmentError}</div>
          )}
          {attachments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-200 py-5 text-center text-sm text-neutral-400">No attachments uploaded yet.</p>
          ) : (
            <div className="space-y-2">
              {attachments.map((attachment) => {
                const attachmentId = attachment.id || attachment.file_id
                return (
                  <div key={attachmentId} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-100 bg-neutral-50 px-3.5 py-2.5">
                    <a
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-w-0 items-center gap-2 text-sm font-medium text-primary-700 hover:underline"
                    >
                      <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{attachment.name || attachment.filename || 'Attachment'}</span>
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      loading={deletingAttachmentId === attachmentId}
                      onClick={() => handleDeleteAttachment(attachmentId)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </SectionCard>

      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => {
          if (isUpdatingStatus) return
          setStatusError('')
          setIsStatusModalOpen(false)
        }}
        title={`${product.status === 'active' ? 'Deactivate' : 'Activate'} Product`}
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            {product.status === 'active'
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
                setIsStatusModalOpen(false)
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={product.status === 'active' ? 'danger' : 'primary'}
              loading={isUpdatingStatus}
              onClick={handleToggleStatus}
            >
              {product.status === 'active' ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (isDeleting) return
          setDeleteError('')
          setIsDeleteModalOpen(false)
        }}
        title="Delete Product"
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            Delete {product.name}? This cannot be undone.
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
                setIsDeleteModalOpen(false)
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
