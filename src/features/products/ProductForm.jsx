import NumericInput from '../../components/ui/NumericInput'
import { isUuidLike, readableClassification } from '../../utils/productVariants'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  BadgeInfo,
  Barcode,
  Boxes,
  ClipboardList,
  DollarSign,
  FileText,
  ImagePlus,
  Layers3,
  PackageCheck,
  Plus,
  Ruler,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import { listCategories, listSubcategoryVariants, getCategoryBrands } from '../../api/categories'
import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import { getSupplierBrands, listSuppliers } from '../../api/suppliers'
import LoadErrorNotice from '../../components/ui/LoadErrorNotice'
import { mapProductBackendField } from '../../api/products'
import { getAcceptedTypesLabel, getUploadFileError, PRODUCT_FIELD_FILE_KIND } from '../../utils/uploadFileRules'
import { getFileUrl, uploadFile } from '../../api/files'
import { useStagedUploads } from '../../hooks/useStagedUploads'
import { listWarehouses } from '../../api/warehouses'

const MAX_PRICE = 1000000000
const MAX_STOCK_VALUE = 2147483647

const MAX_TOTAL_IMAGES = 5

const emptyVariantInventory = {
  openingStock: '',
  minimumStockLevel: '',
  maximumStockLevel: '',
  reorderLevel: '',
  reorderQuantity: '',
}

function makeEmptyVariant(overrides = {}) {
  return {
    size: '',
    sku: '',
    hsn: '',
    unit: 'Piece',
    gstRate: '',
    purchasePrice: '',
    sellingPrice: '',
    mrp: '',
    wholesalePrice: '',
    dealerPrice: '',
    discountPercent: '',
    taxInclusive: null,
    currency: '',
    variantCode: '',
    imageUrl: '',
    inventory: { ...emptyVariantInventory },
    ...overrides,
    id: overrides.id || '',
    isNew: overrides.isNew ?? true,
  }
}

const emptyForm = {
  productId: '',
  productCode: '',
  barcode: '',
  name: '',
  shortName: '',
  productType: '',
  productTypeId: '',
  category: '',
  subCategory: '',
  subCategoryId: '',
  brand: '',
  brandId: '',
  manufacturer: '',
  modelNumber: '',
  description: '',
  status: 'active',
  coverImage: '',
  images: [],
  videoUrl: '',
  videoFileName: '',
  catalogBrochure: '',
  productManual: '',
  purchasePrice: '',
  sellingPrice: '',
  mrp: '',
  wholesalePrice: '',
  dealerPrice: '',
  discountPercent: '',
  taxInclusivePrice: false,
  currency: 'INR',
  inventoryTracking: true,
  unitOfMeasure: 'Piece',
  openingStock: '',
  minimumStockLevel: '',
  maximumStockLevel: '',
  reorderLevel: '',
  reorderQuantity: '',
  binShelfLocation: '',
  batchTracking: false,
  serialNumberTracking: false,
  expiryTracking: false,
  taxCategory: '',
  gstVatRate: '',
  hsnSacCode: '',
  taxInclusive: false,
  preferredSupplier: '',
  preferredSupplierId: '',
  supplierProductCode: '',
  leadTime: '',
  minimumOrderQuantity: '',
  purchaseUnit: '',
  salesUnit: '',
  commissionEligible: false,
  commissionPercent: '',
  defaultDiscount: '',
  weight: '',
  weightUnit: 'kg',
  length: '',
  width: '',
  height: '',
  volume: '',
  color: '',
  size: '',
  material: '',
  hasVariants: false,
  variantAttributes: '',
  variantSku: '',
  variantBarcode: '',
  variantPrice: '',
  downloadableProduct: false,
  downloadFile: '',
  licenseKeyRequired: false,
  downloadLimit: '',
  warrantyPeriod: '',
  warrantyPeriodUnit: 'months',
  shelfLife: '',
  shelfLifeUnit: 'months',
  countryOfOrigin: '',
  launchDate: '',
  endOfLifeDate: '',
  productTags: '',
  notes: '',
  productDatasheet: '',
  complianceCertificate: '',
  warrantyDocument: '',
  otherAttachmentsName: '',
  variants: [],
}

const options = {
  status: [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'discontinued', label: 'Discontinued' },
  ],
  weightUnit: [
    { value: 'kg', label: 'kg' },
    { value: 'g', label: 'g' },
    { value: 'lb', label: 'lb' },
    { value: 'oz', label: 'oz' },
  ],
  durationUnit: [
    { value: 'days', label: 'Days' },
    { value: 'months', label: 'Months' },
    { value: 'years', label: 'Years' },
  ],
  // Always-available defaults for the UOM combobox - the catalog-derived suggestions alone are
  // empty for an organization's very first product, which made the dropdown look broken.
  unitOfMeasure: [
    'Piece', 'Box', 'Carton', 'Dozen', 'Pair', 'Set', 'Pack', 'Bundle', 'Roll', 'Bag', 'Bottle',
    'Kg', 'Gram', 'Litre', 'Millilitre', 'Meter', 'Centimetre', 'Square Feet',
  ],
}

const sectionMeta = {
  'Basic Information': { icon: BadgeInfo, description: 'Product identity, classification, and status.' },
  'Product Images & Media': { icon: ImagePlus, description: 'Images, video, catalog, and manual uploads.' },
  'Pricing Information': { icon: DollarSign, description: 'Purchase, selling, retail, discount, and currency details.' },
  'Inventory Information': { icon: Boxes, description: 'Stock tracking, UOM, levels, locations, and inventory controls.' },
  'Tax Information': { icon: ClipboardList, description: 'Tax category, rates, HSN/SAC, and inclusive tax settings.' },
  'Purchase Information': { icon: ShoppingBag, description: 'Supplier, purchase unit, lead time, and order quantities.' },
  'Variants & Attributes': { icon: Layers3, description: 'Variant settings, attributes, SKU, barcode, and pricing.' },
  'Physical Specifications': { icon: Ruler, description: 'Weight, dimensions, color, size, and material.' },
  'Digital Product Information': { icon: PackageCheck, description: 'Downloadable product file and license settings.' },
  'Additional Information': { icon: FileText, description: 'Warranty, lifecycle, origin, tags, and internal notes.' },
  Documents: { icon: FileText, description: 'Datasheets, certificates, warranty documents, and attachments.' },
}

function toOptions(values = []) {
  return values.map((value) => (typeof value === 'string' ? { value, label: value } : value))
}

function section(title, fields) {
  const meta = sectionMeta[title] || {}

  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    title,
    description: meta.description || '',
    icon: meta.icon || BadgeInfo,
    fields,
  }
}

function findSectionForErrorField(sections, fieldName) {
  if (fieldName === 'productTypeId') fieldName = 'productType'
  if (fieldName === 'brandId') fieldName = 'brand'
  if (fieldName === 'subCategoryId') fieldName = 'subCategory'
  if (fieldName === 'variants' || fieldName.startsWith('variantRow.')) {
    return sections.find((sectionItem) => sectionItem.id === 'variants-attributes')
  }
  // The per-variant Opening Stock / Min / Max / Reorder inputs are rendered in Inventory Information, so their errors belong there.
  if (fieldName.startsWith('variantInventory.')) {
    return sections.find((sectionItem) => sectionItem.id === 'inventory-information')
  }

  return sections.find((sectionItem) => sectionItem.fields.some((field) => field.name === fieldName))
}

const productSections = [
  section('Basic Information', [
    { name: 'name', label: 'Product Name', required: true, maxLength: 150 },
    { name: 'productCode', label: 'Product Code / SKU', required: true, maxLength: 50 },
    { name: 'shortName', label: 'Short Name' },
    { name: 'barcode', label: 'Barcode' },
    { name: 'category', label: 'Category', input: 'select', required: true },
    { name: 'subCategory', label: 'Sub Category', input: 'select', required: true },
    { name: 'productType', label: 'Product Type', input: 'select', maxLength: 100 },
    { name: 'brand', label: 'Brand', input: 'select' },
    { name: 'preferredSupplier', label: 'Preferred Supplier', input: 'select' },
    { name: 'manufacturer', label: 'Manufacturer', input: 'select' },
    { name: 'status', label: 'Product Status', input: 'select', required: true },
    { name: 'modelNumber', label: 'Model Number' },
    { name: 'description', label: 'Product Description', input: 'textarea', wide: true },
    { name: 'hasVariants', label: 'Do you have multiple variants under this Product?', input: 'checkbox', wide: true },
  ]),
  section('Product Images & Media', [
    { name: 'coverImage', label: 'Primary Product Image', input: 'image', required: true },
    { name: 'images', label: 'Additional Images', input: 'multiImage' },
    { name: 'videoUrl', label: 'Product Video', input: 'video', wide: true },
    { name: 'catalogBrochure', label: 'Product Catalog/Brochure', input: 'file', accept: '.pdf', showAcceptedTypes: true },
    { name: 'productManual', label: 'Product Manual', input: 'file', accept: '.pdf' },
  ]),
  section('Variants & Attributes', [
    {
      name: 'variantAttributes',
      label: 'Attribute Types',
      placeholder: 'e.g. Color, Size',
      wide: true,
    },
    { name: 'variants', label: 'Variants', input: 'variants', wide: true },
  ]),
  section('Inventory Information', [
    { name: 'inventoryTracking', label: 'Track inventory', input: 'checkbox' },
    { name: 'unitOfMeasure', label: 'Unit of Measure (UOM)', input: 'select', required: true },
    { name: 'openingStock', label: 'Opening Stock', input: 'number', whole: true },
    { name: 'variantInventory', label: 'Variant Inventory', input: 'variantInventory', wide: true },
  ]),
  section('Pricing Information', [
    { name: 'purchasePrice', label: 'Purchase Price', input: 'number', step: 'any', required: true },
    { name: 'sellingPrice', label: 'Selling Price', input: 'number', step: 'any', required: true },
    { name: 'mrp', label: 'MSRP/MRP', input: 'number', step: 'any' },
    { name: 'wholesalePrice', label: 'Wholesale Price', input: 'number', step: 'any' },
    { name: 'dealerPrice', label: 'Dealer Price', input: 'number', step: 'any' },
    { name: 'discountPercent', label: 'Discount (%)', input: 'number', step: 'any' },
    { name: 'taxInclusivePrice', label: 'Tax Inclusive Price', input: 'checkbox' },
    { name: 'currency', label: 'Currency', input: 'select' },
  ]),
  section('Tax Information', [
    { name: 'taxCategory', label: 'Tax Category', input: 'select' },
    { name: 'gstVatRate', label: 'GST/VAT Rate', input: 'number', step: 'any' },
    { name: 'hsnSacCode', label: 'HSN/SAC Code' },
    { name: 'taxInclusive', label: 'Tax Inclusive', input: 'checkbox' },
  ]),
  section('Purchase Information', [
    { name: 'supplierProductCode', label: 'Supplier Product Code' },
    { name: 'leadTime', label: 'Lead Time', placeholder: 'e.g. 7 days' },
    { name: 'minimumOrderQuantity', label: 'Minimum Order Quantity', input: 'number', whole: true },
    { name: 'purchaseUnit', label: 'Purchase Unit', input: 'select' },
  ]),
  section('Physical Specifications', [
    { name: 'weight', label: 'Weight', input: 'number', step: 'any' },
    { name: 'weightUnit', label: 'Weight Unit', input: 'select' },
    { name: 'length', label: 'Length', input: 'number', step: 'any' },
    { name: 'width', label: 'Width', input: 'number', step: 'any' },
    { name: 'height', label: 'Height', input: 'number', step: 'any' },
    { name: 'volume', label: 'Volume', input: 'number', step: 'any' },
    { name: 'color', label: 'Color' },
    { name: 'size', label: 'Size' },
    { name: 'material', label: 'Material' },
  ]),
  section('Digital Product Information', [
    { name: 'downloadableProduct', label: 'Downloadable Product', input: 'checkbox' },
    { name: 'licenseKeyRequired', label: 'License Key Required', input: 'checkbox' },
    { name: 'downloadLimit', label: 'Download Limit', input: 'number', whole: true },
    { name: 'downloadFile', label: 'Download File', input: 'compactFile', accept: '.zip,.pdf,image/*' },
  ]),
  section('Additional Information', [
    { name: 'warrantyPeriod', label: 'Warranty Period' },
    { name: 'warrantyPeriodUnit', label: 'Warranty Period Unit', input: 'select' },
    { name: 'shelfLife', label: 'Shelf Life' },
    { name: 'shelfLifeUnit', label: 'Shelf Life Unit', input: 'select' },
    { name: 'countryOfOrigin', label: 'Country of Origin', input: 'select' },
    { name: 'launchDate', label: 'Launch Date', input: 'date' },
    { name: 'endOfLifeDate', label: 'End of Life Date', input: 'date' },
    { name: 'productTags', label: 'Product Tags', placeholder: 'e.g. bestseller, new' },
    { name: 'notes', label: 'Notes' },
  ]),
  section('Documents', [
    { name: 'productDatasheet', label: 'Product Datasheet', input: 'file', accept: '.pdf' },
    { name: 'complianceCertificate', label: 'Compliance Certificate', input: 'file', accept: '.pdf' },
    { name: 'warrantyDocument', label: 'Warranty Document', input: 'file', accept: '.pdf' },
    { name: 'otherAttachmentsName', label: 'Other Attachments', input: 'file', accept: '.pdf,.docx,.png,.jpg,.jpeg', multiple: true },
  ]),
]

function normalizeVariantInventory(variant = {}, fallbackOpeningStock = '') {
  const inventory = variant.inventory && typeof variant.inventory === 'object' ? variant.inventory : {}

  return {
    ...emptyVariantInventory,
    ...inventory,
    openingStock: inventory.openingStock ?? (typeof variant.inventory !== 'object' ? variant.inventory : undefined) ?? variant.stock ?? fallbackOpeningStock ?? '',
    minimumStockLevel: inventory.minimumStockLevel ?? variant.minimumStockLevel ?? variant.minimum_stock_level ?? '',
    maximumStockLevel: inventory.maximumStockLevel ?? variant.maximumStockLevel ?? variant.maximum_stock_level ?? '',
    reorderLevel: inventory.reorderLevel ?? variant.reorderLevel ?? variant.reorder_level ?? '',
    reorderQuantity: inventory.reorderQuantity ?? variant.reorderQuantity ?? variant.reorder_quantity ?? '',
  }
}

function getVariantName(variant, index) {
  return variant.size || variant.name || variant.sku || `Variant ${index + 1}`
}

function getVariantInventoryNumber(variant, field) {
  const inventory = normalizeVariantInventory(variant)
  return Number(inventory[field]) || 0
}

function hydrateProduct(product) {
  const firstVariant = product?.variants?.[0] || {}
  const productCode = product?.productCode || product?.sku || ''

  return {
    ...emptyForm,
    ...product,
    // Real, backend-assigned business ID when the backend sends one - left blank otherwise
    // (shown in the header after saving). Never a frontend placeholder, never the internal UUID.
    productId: product?.productId || '',
    productCode,
    category: String(product?.category_id || product?.categoryId || product?.category || ''),
    categoryId: String(product?.category_id || product?.categoryId || ''),
    productType: product?.product_type_ref?.name || readableClassification(product?.productType || product?.product_type),
    productTypeId: product?.productTypeId || product?.product_type_id || '',
    brandId: product?.brandId || product?.brand_id || '',
    brand: product?.brand_ref?.name || product?.brand || '',
    hasVariants: product?.hasVariants ?? product?.has_variants ?? Boolean(product?.variants?.length),
    // ONE backend flag: pricing.tax_inclusive. The Pricing tab ("Tax Inclusive Price") and the Tax tab
    // ("Tax Inclusive") are two views of it, so both load from it (productUtils maps it to `taxInclusive`).
    taxInclusive: Boolean(product?.taxInclusive ?? product?.taxInclusivePrice ?? false),
    taxInclusivePrice: Boolean(product?.taxInclusive ?? product?.taxInclusivePrice ?? false),
    purchasePrice: product?.purchasePrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    unitOfMeasure: product?.unitOfMeasure || firstVariant.unit || 'Piece',
    openingStock: product?.openingStock ?? '',
    hsnSacCode: product?.hsnSacCode || firstVariant.hsn || '',
    gstVatRate: product?.gstVatRate ?? firstVariant.gstRate ?? '',
    coverImage: product?.coverImage || '',
    images: product?.images || [],
    status: product?.statusValue || product?.status || 'active',
    variants: product?.variants?.length
      ? product.variants.map((variant) => {
        const backendId = variant.id || variant.variantId || variant.variant_id || ''
        return {
          ...makeEmptyVariant(),
          ...variant,
          id: backendId,
          sellingPrice: variant.sellingPrice ?? variant.price ?? '',
          mrp: variant.mrp ?? '',
          inventory: normalizeVariantInventory(variant),
          // Only a real backend-issued id is safe to send back on save (toVariationPayload) -
          // New rows are keyed by their position in the form, never by a fabricated UUID.
          isNew: !backendId,
        }
      })
      : [],
  }
}

// Keep only the saved Brand available when editing an unchanged classification.
function withCurrentOption(scopedOptions, currentValue, allOptions) {
  if (!currentValue || scopedOptions.some((option) => option.value === currentValue)) return scopedOptions
  const fallback = allOptions.find((option) => option.value === currentValue)
  return fallback ? [fallback, ...scopedOptions] : scopedOptions
}

function ProductUploadField({ field, value, isUploading, onFileSelected, onRemove, error }) {
  return (
    <div className="min-w-0" data-product-field={field.name}>
    <div className={`flex min-h-28 items-center rounded-xl border bg-neutral-50 px-4 py-3 ${error ? 'border-red-300' : 'border-neutral-200'}`}>
      <div className="grid w-full grid-cols-1 gap-3 xl:grid-cols-[minmax(10rem,1fr)_auto_auto] xl:items-center">
        <div className="min-w-0 pr-2">
          <p className="text-sm font-semibold leading-5 text-neutral-900">
            {field.label}
            {field.required && <span className="text-red-500"> *</span>}
          </p>
          {value && <p className="mt-1 truncate text-xs font-medium text-primary-700">{value}</p>}
          {field.showAcceptedTypes && (
            <p data-testid={`${field.name}-accepted-types`} className="mt-1 text-xs font-medium text-neutral-500">
              Accepted file types: {getAcceptedTypesLabel(PRODUCT_FIELD_FILE_KIND[field.name])}
            </p>
          )}
        </div>
        {value ? (
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            className="flex h-16 min-w-28 items-center justify-center rounded-lg border border-dashed border-primary-200 bg-surface px-3 text-xs font-medium text-primary-600"
          >
            Preview
          </a>
        ) : (
          <span className="flex h-16 min-w-28 items-center justify-center rounded-lg border border-dashed border-neutral-200 bg-surface px-3 text-xs font-medium text-neutral-400">
            {isUploading ? 'Uploading...' : 'No file'}
          </span>
        )}
        <div className="flex shrink-0 flex-col items-start gap-2">
          <label className="inline-flex h-8 w-24 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all focus-within:ring-4 focus-within:ring-primary-500/30 hover:from-primary-500 hover:to-primary-700">
            <Upload className="size-3.5" aria-hidden="true" />
            {isUploading ? 'Uploading' : 'Upload'}
            <input
              type="file"
              accept={field.accept || '.pdf,.docx,.png,.jpg,.jpeg,.webp'}
              className="sr-only"
              disabled={isUploading}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) onFileSelected(file)
              }}
            />
          </label>
          <Button type="button" variant="outline" size="sm" className="h-8 w-24 rounded-full px-3 text-xs" disabled={!value} onClick={onRemove}>
            <Trash2 className="size-3.5" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

export default function ProductForm({
  isOpen,
  onClose,
  product,
  onSave,
  saving = false,
  formError = '',
  formErrorFields = [],
  formFieldErrors = {},
  catalogProducts = [],
  // Where the Product Detail page sent the person: { kind: 'add-variant' } | { kind: 'variant', variantId } | { kind: 'field', field }.
  // Null (a plain Edit) opens on the first section exactly as before.
  entry = null,
}) {
  const { visible, required, visibleErrors } = useFormFieldSettings('product')
  const [productTypes, setProductTypes] = useState([])
  const [productTypesError, setProductTypesError] = useState('')
  const [isLoadingProductTypes, setIsLoadingProductTypes] = useState(false)
  const [formData, setFormData] = useState(emptyForm)
  const [initialFormData, setInitialFormData] = useState(emptyForm)
  const [categoryOptions, setCategoryOptions] = useState([])
  // Categories / suppliers: 'loading' | 'ready' | 'error'. Save waits for the categories; a failed load shows Retry.
  const [lookupStatus, setLookupStatus] = useState({ categories: 'loading', suppliers: 'loading' })
  const [lookupTick, setLookupTick] = useState(0)
  // The brands the chosen Preferred Supplier carries (GET /suppliers/{id}/brands). Brand options are limited to them.
  const [supplierBrands, setSupplierBrands] = useState({ supplierId: '', ids: null, status: 'idle', error: '' })
  const [supplierBrandsTick, setSupplierBrandsTick] = useState(0)
  const [subCategoryOptionsAll, setSubCategoryOptionsAll] = useState([])
  const [supplierOptions, setSupplierOptions] = useState([])
  const [categoryBrandOptions, setCategoryBrandOptions] = useState([])
  const [isLoadingCategoryBrands, setIsLoadingCategoryBrands] = useState(false)
  const [categoryBrandsError, setCategoryBrandsError] = useState('')
  const [loadedBrandCategoryId, setLoadedBrandCategoryId] = useState('')
  const [activeSection, setActiveSection] = useState(productSections[0].id)
  const entryRef = useRef(entry)
  const formRootRef = useRef(null)
  const [pendingFocus, setPendingFocus] = useState(null)
  const [errors, setErrors] = useState({})
  const [imageError, setImageError] = useState('')
  const [uploadingFields, setUploadingFields] = useState({})
  const [documentUploadError, setDocumentUploadError] = useState('')
  const [validationBanner, setValidationBanner] = useState('')
  // Files picked under Documents > Other Attachments on a NEW product. They are sent to the product's attachment API
  // right after the product exists (that API needs the product id), see ProductList.handleSaveProduct.
  const [pendingAttachments, setPendingAttachments] = useState([])
  // Opening Stock on a NEW product goes into the default warehouse (backend rule) - named next to the field so
  // nobody has to guess where the stock lands. `loaded` is false until the warehouse list has answered.
  const [defaultWarehouse, setDefaultWarehouse] = useState({ loaded: false, name: '' })
  // Files THIS form uploaded and no save has taken yet (see useStagedUploads). Remove, replacing a file and leaving the
  // form without saving delete them; a file that came with the saved product is never touched.
  const uploads = useStagedUploads()
  // The values on screen now, for upload handlers that finish later: that is what the new file replaces.
  const formDataRef = useRef(formData)
  useEffect(() => { formDataRef.current = formData }, [formData])

  useEffect(() => {
    if (!isOpen || product) return undefined
    let cancelled = false
    listWarehouses({ is_active: true }).then((result) => {
      if (cancelled) return
      const found = result.success ? result.warehouses.find((warehouse) => warehouse.isDefault) : null
      setDefaultWarehouse({ loaded: Boolean(result.success), name: found?.name || '' })
    })
    return () => { cancelled = true }
  }, [isOpen, product])

  useEffect(() => {
    let cancelled = false
    setProductTypes([])
    setProductTypesError('')
    setIsLoadingProductTypes(false)
    if (!isOpen || !formData.subCategoryId) return undefined
    setIsLoadingProductTypes(true)
    listSubcategoryVariants(formData.subCategoryId, { includeInactive: Boolean(product) }).then((result) => {
      if (cancelled) return
      setIsLoadingProductTypes(false)
      if (result.success) setProductTypes(result.variants)
      else setProductTypesError(result.error)
    })
    return () => { cancelled = true }
  }, [isOpen, formData.subCategoryId, product])

  const showProductType = Boolean(formData.subCategoryId) && !isLoadingProductTypes && !productTypesError
    && productTypes.some((item) => item.is_active !== false || item.id === formData.productTypeId)
  const fieldIsVisible = (field) => visible(field.name)
    && (field.name !== 'productType' || showProductType)
    && !(formData.hasVariants && ['purchasePrice', 'sellingPrice', 'mrp', 'wholesalePrice', 'dealerPrice', 'discountPercent', 'taxInclusivePrice', 'currency', 'openingStock'].includes(field.name))
    && !(!formData.hasVariants && ['variants', 'variantAttributes', 'variantInventory'].includes(field.name))
  const visibleSections = productSections.map((item) => ({ ...item, fields: item.fields.filter(fieldIsVisible) })).filter((item) => item.fields.length)
  const activeFormSection = visibleSections.find((item) => item.id === activeSection) || visibleSections[0]
  const activeSectionIndex = visibleSections.findIndex((item) => item.id === activeFormSection.id)
  const isFirstSection = activeSectionIndex <= 0
  const isLastSection = activeSectionIndex === visibleSections.length - 1
  const hasChanges = !product || JSON.stringify(formData) !== JSON.stringify(initialFormData)
  const anyUploading = Object.values(uploadingFields).some(Boolean)
  const totalImageCount = (formData.coverImage ? 1 : 0) + formData.images.length
  const suggestionOptions = useMemo(() => {
    const collect = (...groups) =>
      Array.from(
        new Set(
          groups
            .flat()
            .map((value) => String(value ?? '').trim())
            .filter(Boolean),
        ),
      ).map((value) => ({ value, label: value }))

    return {
      productType: collect(catalogProducts.map((item) => readableClassification(item.productType))),
      subCategory: collect(catalogProducts.map((item) => item.subCategory)),
      brand: collect(catalogProducts.map((item) => item.brand)),
      manufacturer: collect(catalogProducts.map((item) => item.manufacturer)),
      unitOfMeasure: collect(
        options.unitOfMeasure,
        catalogProducts.flatMap((item) => [item.unitOfMeasure, ...(item.variants || []).map((variant) => variant.unit)]),
      ),
      taxCategory: collect(catalogProducts.map((item) => item.taxCategory)),
      purchaseUnit: collect(catalogProducts.map((item) => item.purchaseUnit)),
      salesUnit: collect(catalogProducts.map((item) => item.salesUnit)),
      currency: collect(catalogProducts.map((item) => item.currency)),
      countryOfOrigin: collect(catalogProducts.map((item) => item.countryOfOrigin)),
    }
  }, [catalogProducts])

  useEffect(() => {
    // Another product (or a closed form) starts clean: uploads made before are no longer on screen.
    uploads.discardAll()
    if (!isOpen) return

    let nextForm = hydrateProduct(product)
    let nextSection = productSections[0].id
    const entryNow = entryRef.current
    if (entryNow?.kind === 'add-variant') {
      // A new blank row, same defaults as the New Variant button. It is part of the starting point, so closing the form
      // without typing anything does not count as an unsaved change.
      nextForm = {
        ...nextForm,
        hasVariants: true,
        variants: [...nextForm.variants, { ...makeEmptyVariant(), unit: nextForm.unitOfMeasure, hsn: nextForm.hsnSacCode, gstRate: nextForm.gstVatRate }],
      }
      nextSection = 'variants-attributes'
      setPendingFocus({ kind: 'add-variant' })
    } else if (entryNow?.kind === 'variant') {
      nextSection = 'variants-attributes'
      setPendingFocus({ kind: 'variant', variantId: entryNow.variantId })
    } else if (entryNow?.kind === 'field') {
      // Catalog/Brochure and Manual sit under Images & Media, the other documents under Documents.
      nextSection = findSectionForErrorField(productSections, entryNow.field)?.id || nextSection
      setPendingFocus({ kind: 'field', field: entryNow.field })
    }
    setFormData(nextForm)
    setInitialFormData(nextForm)
    setActiveSection(nextSection)
    setErrors({})
    setImageError('')
  }, [product, isOpen, uploads])

  // Once the chosen section has rendered, put the cursor where the person asked to go.
  useEffect(() => {
    if (!pendingFocus) return
    const root = formRootRef.current
    let target = null
    if (pendingFocus.kind === 'add-variant') {
      const rows = root?.querySelectorAll('[data-variant-row]')
      target = rows?.length ? rows[rows.length - 1].querySelector('[data-variant-name]') : null
    } else if (pendingFocus.kind === 'variant') {
      target = root?.querySelector(`[data-variant-row="${CSS.escape(pendingFocus.variantId)}"] [data-variant-name]`)
    } else {
      target = root?.querySelector(`[data-product-field="${CSS.escape(pendingFocus.field)}"] input[type="file"]`)
    }
    if (!target) return // the section is not on screen yet; this runs again after the next render
    target.focus({ preventScroll: true })
    ;(target.closest('[data-variant-row], [data-product-field]') || target).scrollIntoView({ block: 'center', behavior: 'smooth' })
    setPendingFocus(null)
  }, [pendingFocus, activeSection, formData.variants.length])

  useEffect(() => {
    if (!isOpen) return undefined

    let cancelled = false
    setLookupStatus({ categories: 'loading', suppliers: 'loading' })
    Promise.all([listCategories(), listSuppliers()]).then(([categoriesResult, suppliersResult]) => {
      if (cancelled) return
      setLookupStatus({ categories: categoriesResult.success ? 'ready' : 'error', suppliers: suppliersResult.success ? 'ready' : 'error' })
      if (categoriesResult.success) {
        const allCategories = categoriesResult.categories
          .map((category) => ({
            value: String(category.id),
            label: category.name || category.category_name || '',
            parentId: category.parent_id || category.parentId || '',
            parentName: category.parent_name || category.parentName || '',
          }))
          .filter((option) => option.value && option.label)

        setCategoryOptions(allCategories.filter((option) => !option.parentId))
        setSubCategoryOptionsAll(allCategories)
      }

      if (suppliersResult.success) {
        setSupplierOptions(
          suppliersResult.suppliers
            .map((supplier) => {
              const name = supplier.name || supplier.supplier_name || ''
              return {
                value: String(supplier.id),
                label: supplier.supplier_code ? `${name} · ${supplier.supplier_code}` : name,
              }
            })
            .filter((option) => option.value && option.label),
        )
      }
    })
    return () => { cancelled = true }
  }, [isOpen, lookupTick])

  // Category is the only source of Brand options. Supplier choices do not
  // override the category's allowed list, including an unrestricted category.
  useEffect(() => {
    let cancelled = false
    const categoryId = formData.categoryId
    setCategoryBrandOptions([])
    setCategoryBrandsError('')
    setLoadedBrandCategoryId('')
    setIsLoadingCategoryBrands(false)
    if (!isOpen || !categoryId || !categoryOptions.some((option) => option.value === categoryId)) return undefined
    setIsLoadingCategoryBrands(true)
    getCategoryBrands(categoryId).then((result) => {
      if (cancelled) return
      setIsLoadingCategoryBrands(false)
      if (!result.success) { setCategoryBrandsError(result.error); return }
      const choices = result.brands.map((brand) => ({ value: String(brand.id), label: brand.name }))
      setCategoryBrandOptions(choices)
      setLoadedBrandCategoryId(categoryId)
      setFormData((current) => {
        if (current.categoryId !== categoryId) return current
        const unchangedSaved = Boolean(product && current.categoryId === initialFormData.categoryId && current.brandId === initialFormData.brandId)
        if (!current.brandId || unchangedSaved || choices.some((choice) => choice.value === current.brandId)) return current
        return { ...current, brandId: '', brand: '' }
      })
    })
    return () => { cancelled = true }
  }, [isOpen, formData.categoryId, categoryOptions, product, initialFormData.categoryId, initialFormData.brandId])

  const unchangedSavedBrand = Boolean(product && formData.categoryId === initialFormData.categoryId && formData.brandId === initialFormData.brandId)
  const effectiveBrandOptions = unchangedSavedBrand
    ? withCurrentOption(categoryBrandOptions, initialFormData.brandId, [{ value: initialFormData.brandId, label: product.brand_ref?.name || initialFormData.brand || 'Saved brand' }])
    : categoryBrandOptions
  const brandFieldDisabled = !formData.categoryId || isLoadingCategoryBrands || loadedBrandCategoryId !== formData.categoryId || Boolean(categoryBrandsError)
  const effectiveCategoryOptions = categoryOptions

  useEffect(() => {
    const supplierId = formData.preferredSupplierId
    if (!isOpen || !supplierId) {
      setSupplierBrands({ supplierId: '', ids: null, status: 'idle', error: '' })
      return undefined
    }
    let cancelled = false
    setSupplierBrands({ supplierId, ids: null, status: 'loading', error: '' })
    getSupplierBrands(supplierId).then((result) => {
      if (cancelled) return
      setSupplierBrands(result.success
        ? { supplierId, ids: new Set(result.links.map((link) => String(link.brandId))), status: 'ready', error: '' }
        : { supplierId, ids: null, status: 'error', error: result.error })
    })
    return () => { cancelled = true }
  }, [isOpen, formData.preferredSupplierId, supplierBrandsTick])

  // With a supplier chosen, only the brands that supplier carries (and the category allows) are offered. A brand picked
  // before the supplier changed stays visible, flagged with an error under the field, so the pair is fixed BEFORE Save.
  const supplierBrandsReady = Boolean(formData.preferredSupplierId) && supplierBrands.supplierId === formData.preferredSupplierId && supplierBrands.status === 'ready'
  const supplierBrandOptions = supplierBrandsReady ? withCurrentOption(effectiveBrandOptions.filter((option) => supplierBrands.ids.has(option.value)), formData.brandId, effectiveBrandOptions) : effectiveBrandOptions
  const brandSupplierMismatch = Boolean(formData.brandId) && supplierBrandsReady && !supplierBrands.ids.has(String(formData.brandId))
  const brandSupplierError = brandSupplierMismatch ? `${formData.preferredSupplier ? formData.preferredSupplier.split(' · ')[0] : 'This supplier'} is not linked to ${formData.brand || 'this brand'}. Pick a brand this supplier carries, change the supplier, or link them under Suppliers > Brands & Products.` : ''
  const supplierBrandsLoading = Boolean(formData.preferredSupplierId) && Boolean(formData.brandId) && supplierBrands.status === 'loading'

  // "Parent › Sub" in the dropdown itself (crm_changes18/19 - sub category names are now only
  // unique per parent) - `bareLabel` keeps the plain name for what actually gets stored/shown
  // elsewhere (formData.subCategory), so this prefix never leaks into saved data.
  const subCategoryOptions = useMemo(
    () => subCategoryOptionsAll
      .filter((option) => option.parentId === formData.category)
      .map((option) => ({
        ...option,
        bareLabel: option.label,
        label: option.parentName ? `${option.parentName} › ${option.label}` : option.label,
      })),
    [subCategoryOptionsAll, formData.category],
  )

  useEffect(() => {
    if (!categoryOptions.length || !formData.category) return
    if (categoryOptions.some((option) => option.value === formData.category)) return

    const match = categoryOptions.find(
      (option) => option.label.trim().toLowerCase() === String(formData.category).trim().toLowerCase(),
    )

    if (!match) return

    setFormData((current) => ({
      ...current,
      category: match.value,
      categoryId: match.value,
    }))
  }, [categoryOptions, formData.category])

  // Server-side validation errors (e.g. a 422 on save) carry the same weight as the client-side
  // ones handleSubmit already jumps to a tab for - just sourced from the backend's field names
  // instead of the local validate() function.
  useEffect(() => {
    if (!formErrorFields || formErrorFields.length === 0) return

    const mappedFieldName = formErrorFields.map(mapProductBackendField).find(Boolean)
    const fieldErrorNames = Object.keys(formFieldErrors || {})
    const jumpTo = fieldErrorNames[0] || mappedFieldName
    if (!jumpTo) return

    const sectionWithError = findSectionForErrorField(productSections, jumpTo)
    if (sectionWithError) setActiveSection(sectionWithError.id)
    if (['brand', 'brandId'].includes(mappedFieldName)) setErrors((current) => ({ ...current, brand: formError }))
    // Backend messages go under the field they belong to (SKU 409, cover_image 400, pricing / opening_stock 422).
    if (fieldErrorNames.length) setErrors((current) => ({ ...current, ...formFieldErrors }))
    setTimeout(() => document.querySelector('form [role="alert"], form .text-red-600')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150)
  }, [formErrorFields, formError, formFieldErrors])

  if (!isOpen) return null

  const updateField = (field, value) => {
    // The two tax-inclusive checkboxes write the same backend field (pricing.tax_inclusive) - keep them in step.
    const linked = field === 'taxInclusive' || field === 'taxInclusivePrice'
      ? { taxInclusive: Boolean(value), taxInclusivePrice: Boolean(value) }
      // Track inventory OFF (or serial tracking ON): Opening Stock is 0 and disabled - serial stock enters through a GRN or a
      // Stock Adjust with serial numbers, never as a bare number.
      : (field === 'inventoryTracking' && !value) || (field === 'serialNumberTracking' && value) ? { openingStock: '0' } : {}
    setFormData((current) => ({ ...current, [field]: value, ...linked }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setValidationBanner('')
  }

  const rememberUpload = uploads.remember
  const discardUploads = uploads.discard

  const removeFileField = (field) => {
    discardUploads(formData[field])
    updateField(field, '')
  }

  // Uploads immediately via the universal file endpoint (no product id required) and stores
  // the real URL, so it's part of the form payload the same way coverImage/images already are -
  // no more filename-only fields that quietly never reach the backend.
  const handleDocumentUpload = async (field, file) => {
    if (!file) return

    setDocumentUploadError('')
    // Wrong file type -> stopped here, nothing is uploaded; the message sits under the field.
    const typeError = getUploadFileError(file, PRODUCT_FIELD_FILE_KIND[field])
    if (typeError) {
      setErrors((current) => ({ ...current, [field]: typeError }))
      return
    }
    setUploadingFields((current) => ({ ...current, [field]: true }))

    const result = await uploadFile(file)

    setUploadingFields((current) => ({ ...current, [field]: false }))

    if (!result.success) {
      setErrors((current) => ({ ...current, [field]: result.error }))
      return
    }

    rememberUpload(result.file)
    discardUploads(formDataRef.current[field])
    updateField(field, result.file.url)
  }

  // Same immediate upload-then-store pattern as handleDocumentUpload, just writing into a
  // variant's own imageUrl instead of a top-level field - works identically whether the product
  // is new or already saved, since the image only rides along inside `variations` on Save.
  const handleAttachmentsPicked = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return
    const rejected = files.map((file) => ({ file, message: getUploadFileError(file, 'attachment') })).find((entry) => entry.message)
    if (rejected) {
      setErrors((current) => ({ ...current, otherAttachmentsName: `${rejected.file.name}: ${rejected.message}` }))
      return
    }
    if (pendingAttachments.length + files.length > 10) {
      setErrors((current) => ({ ...current, otherAttachmentsName: 'You can attach up to 10 files.' }))
      return
    }
    setErrors((current) => ({ ...current, otherAttachmentsName: '' }))
    setPendingAttachments((current) => [...current, ...files])
  }

  const handleVariantImageUpload = async (index, file) => {
    if (!file) return

    const fieldKey = `variantImage-${index}`
    setDocumentUploadError('')
    const typeError = getUploadFileError(file, 'image')
    if (typeError) {
      setDocumentUploadError(typeError)
      return
    }
    setUploadingFields((current) => ({ ...current, [fieldKey]: true }))

    const result = await uploadFile(file)

    setUploadingFields((current) => ({ ...current, [fieldKey]: false }))

    if (!result.success) {
      setDocumentUploadError(result.error)
      return
    }

    rememberUpload(result.file)
    discardUploads(formDataRef.current.variants[index]?.imageUrl)
    updateVariant(index, 'imageUrl', result.file.url)
  }

  // Every rule of the form, as a plain result (nothing is set here). Save runs all of it; Next runs it and keeps only
  // the current tab's part (goToNextSection). `forNavigation` skips the two rules that depend on lists still loading
  // (Category brands, sub category options) so a slow list never blocks Next with a false error - Save still checks them.
  const collectErrors = ({ forNavigation = false } = {}) => {
    const nextErrors = {}

    if (!formData.name.trim()) nextErrors.name = 'Product name is required.'
    if (formData.name.trim().length > 150) nextErrors.name = 'Product name must be 150 characters or fewer.'
    if (!formData.productCode.trim()) nextErrors.productCode = 'Product code / SKU is required.'
    if (!formData.category) nextErrors.category = 'Category is required.'
    // Save waits for the category list to have loaded (a failed load must be retried first).
    if (!forNavigation && lookupStatus.categories !== 'ready') nextErrors.category = lookupStatus.categories === 'loading' ? 'Categories are still loading - wait a moment, then save.' : "Categories couldn't be loaded - press Retry under the Category field, then save."
    if (!forNavigation && brandSupplierMismatch) nextErrors.brand = brandSupplierError
    if (!forNavigation && supplierBrandsLoading) nextErrors.brand = "Checking the supplier's brands - wait a moment, then save."
    if (!forNavigation && formData.brandId && brandFieldDisabled) nextErrors.brand = categoryBrandsError || 'Wait for the Category brands to load before saving.'
    if (!formData.subCategoryId) nextErrors.subCategory = 'Sub Category is required.'
    if (isUuidLike(formData.productType)) nextErrors.productType = 'Enter a Product Type name, not a category ID.'
    if (formData.subCategoryId && !(forNavigation && !subCategoryOptionsAll.length) && !subCategoryOptions.some((option) => option.value === formData.subCategoryId)) nextErrors.subCategory = 'Select a sub category belonging to this category.'
    if (!formData.status) nextErrors.status = 'Status is required.'
    if (!formData.hasVariants && Number(formData.purchasePrice) < 0) nextErrors.purchasePrice = 'Purchase price cannot be negative.'
    if (!formData.hasVariants && !formData.purchasePrice && formData.purchasePrice !== 0) nextErrors.purchasePrice = 'Purchase price is required.'
    if (!formData.hasVariants && Number(formData.sellingPrice) < 0) nextErrors.sellingPrice = 'Selling price cannot be negative.'
    if (!formData.hasVariants && !formData.sellingPrice && formData.sellingPrice !== 0) nextErrors.sellingPrice = 'Selling price is required.'
    if (formData.inventoryTracking && !formData.unitOfMeasure) nextErrors.unitOfMeasure = 'UOM is required for inventory-managed products.'
    // A NEW product needs its Primary Product Image (uploaded first); an existing one without an image can still be edited.
    if (!product && !formData.coverImage) nextErrors.coverImage = uploadingFields.coverImage ? 'The primary product image is still uploading.' : 'Primary product image is required.'
    // Numbers are checked as typed - nothing is rounded or corrected for the person.
    if (!formData.hasVariants) {
      for (const [fieldName, label] of [['mrp', 'MRP'], ['wholesalePrice', 'Wholesale price'], ['dealerPrice', 'Dealer price']]) {
        const raw = formData[fieldName]
        if (raw === '' || raw == null) continue
        if (!Number.isFinite(Number(raw))) nextErrors[fieldName] = `${label} must be a number.`
        else if (Number(raw) < 0) nextErrors[fieldName] = `${label} cannot be negative.`
        else if (Number(raw) > MAX_PRICE) nextErrors[fieldName] = `${label} cannot be more than 1,000,000,000.`
      }
      for (const [fieldName, label] of [['purchasePrice', 'Purchase price'], ['sellingPrice', 'Selling price']]) {
        if (!nextErrors[fieldName] && Number(formData[fieldName]) > MAX_PRICE) nextErrors[fieldName] = `${label} cannot be more than 1,000,000,000.`
      }
      const discountRaw = formData.discountPercent
      if (discountRaw !== '' && discountRaw != null && (!Number.isFinite(Number(discountRaw)) || Number(discountRaw) < 0 || Number(discountRaw) > 100)) nextErrors.discountPercent = 'Discount must be between 0 and 100.'
    }
    // GST / VAT is a percentage.
    {
      const gstRaw = String(formData.gstVatRate ?? '').trim()
      if (gstRaw !== '') {
        if (!Number.isFinite(Number(gstRaw))) nextErrors.gstVatRate = 'GST/VAT rate must be a number.'
        else if (Number(gstRaw) < 0 || Number(gstRaw) > 100) nextErrors.gstVatRate = 'GST/VAT rate must be between 0 and 100.'
      }
    }
    for (const [fieldName, label] of [['openingStock', 'Opening stock'], ['minimumOrderQuantity', 'Minimum order quantity'], ['downloadLimit', 'Download limit']]) {
      if (fieldName === 'openingStock' && (!formData.inventoryTracking || formData.serialNumberTracking)) continue
      const raw = String(formData[fieldName] ?? '').trim()
      if (raw === '') continue
      if (Number.isFinite(Number(raw)) && Number(raw) < 0) nextErrors[fieldName] = `${label} cannot be negative.`
      else if (!/^\d+$/.test(raw)) nextErrors[fieldName] = 'Please enter a whole number.'
      else if (Number(raw) > MAX_STOCK_VALUE) nextErrors[fieldName] = `${label} cannot be more than 2,147,483,647.`
    }
    // Variant problems are reported per row as variantRow.<key>.<field> -> a readable message such as
    // "Variant 2 (Blue): enter a selling price." The Variant List shows these above the table, puts a
    // red border on the offending input, and the top banner quotes the first one.
    const pricingLabels = { purchasePrice: 'purchase price', sellingPrice: 'selling price', mrp: 'MRP', wholesalePrice: 'wholesale price', dealerPrice: 'dealer price', discountPercent: 'discount' }
    if (formData.hasVariants && !formData.variants.length) nextErrors.variants = 'Add at least one variant or turn off variants.'
    ;(formData.hasVariants ? formData.variants : []).forEach((variant, index) => {
      const inventory = normalizeVariantInventory(variant)
      const variantLabel = getVariantName(variant, index)
      const rowKey = variant.id || index
      const rowLabel = variant.size?.trim() ? `Variant ${index + 1} (${variant.size.trim()})` : `Variant ${index + 1}`
      const flagVariant = (field, message) => {
        nextErrors[`variantRow.${rowKey}.${field}`] = message
      }
      if (!variant.size.trim()) flagVariant('size', `${rowLabel}: enter a variant name.`)
      if (variant.isNew && (variant.sellingPrice === '' || variant.sellingPrice == null)) flagVariant('sellingPrice', `${rowLabel}: enter a selling price.`)
      for (const field of ['purchasePrice', 'sellingPrice', 'mrp', 'wholesalePrice', 'dealerPrice', 'discountPercent']) {
        const value = variant[field]
        if (value !== '' && value != null && (!Number.isFinite(Number(value)) || Number(value) < 0 || (field === 'discountPercent' && Number(value) > 100) || (field !== 'discountPercent' && Number(value) > MAX_PRICE))) {
          flagVariant(field, `${rowLabel}: enter a valid ${pricingLabels[field]}${field === 'discountPercent' ? ' (0-100%)' : ' (0 or more)'}.`)
        }
      }

      Object.entries(inventory).forEach(([field, value]) => {
        if (value !== '' && value != null && Number(value) < 0) {
          nextErrors[`variantInventory.${variant.id || index}.${field}`] = `${variantLabel}: stock values cannot be negative.`
        } else if (value !== '' && value != null && !/^\d+$/.test(String(value).trim())) {
          nextErrors[`variantInventory.${variant.id || index}.${field}`] = `${variantLabel}: please enter a whole number.`
        } else if (value !== '' && value != null && Number(value) > MAX_STOCK_VALUE) {
          nextErrors[`variantInventory.${variant.id || index}.${field}`] = `${variantLabel}: stock cannot be more than 2,147,483,647.`
        }
      })

      if (
        inventory.minimumStockLevel !== ''
        && inventory.maximumStockLevel !== ''
        && Number(inventory.minimumStockLevel) > Number(inventory.maximumStockLevel)
      ) {
        nextErrors[`variantInventory.${variant.id || index}.minimumStockLevel`] = `${variantLabel}: Min must be less than or equal to Max.`
      }
    })

    // Two variants with the same combination (Small / small / " Small ") cannot both be created.
    if (formData.hasVariants) {
      const normalizeCombination = (name) => String(name || '').split('/').map((part) => part.trim().replace(/\s+/g, ' ')).join('/').toLowerCase()
      const seen = new Set()
      formData.variants.forEach((variant, index) => {
        const key = normalizeCombination(variant.size)
        if (!key) return
        if (seen.has(key)) nextErrors[`variantRow.${variant.id || index}.size`] = `Variant ${index + 1} (${variant.size.trim()}): Duplicate variant combination is not allowed.`
        else seen.add(key)
      })
    }

    // Variant SKUs: compared trimmed and case-insensitively against the base SKU and the other rows.
    // (Catalogue-wide uniqueness is still decided by the server.)
    if (formData.hasVariants) {
      const skuKey = (value) => String(value || '').trim().toLowerCase()
      const baseSku = skuKey(formData.productCode)
      const seenSkus = new Map()
      formData.variants.forEach((variant, index) => {
        const key = skuKey(variant.sku)
        if (!key) return
        const rowLabel = variant.size?.trim() ? `Variant ${index + 1} (${variant.size.trim()})` : `Variant ${index + 1}`
        if (baseSku && key === baseSku) nextErrors[`variantRow.${variant.id || index}.sku`] = `${rowLabel}: the SKU is the same as the product SKU. Use a different SKU.`
        else if (seenSkus.has(key)) nextErrors[`variantRow.${variant.id || index}.sku`] = `${rowLabel}: the SKU is already used by ${seenSkus.get(key)}.`
        else seenSkus.set(key, rowLabel)
      })
    }

    return visibleErrors(nextErrors)
  }

  // Final Save: the whole form, errors shown on every tab that has one.
  const validate = () => {
    const shownErrors = collectErrors()
    setErrors(shownErrors)
    return shownErrors
  }

  // Brings the first error of the open tab into view: text boxes also get the cursor (a dropdown is not focused, that
  // would open its list). Looks inside the tab's own section, so the banner above is never picked.
  const showFirstError = () => {
    setTimeout(() => {
      const message = document.querySelector('form section .text-red-600, form section [role="alert"]')
      if (!message) return
      const field = message.parentElement?.querySelector('input:not([type="hidden"]):not([type="file"]), textarea')
      if (field && !field.closest('[data-select-trigger="true"]') && !field.disabled) field.focus({ preventScroll: true })
      message.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 60)
  }

  // Proper file-upload flow: pick -> POST /files/upload -> store the returned "/files/{id}" path.
  // The backend no longer accepts inline base64 data: URLs.
  const handleCoverImageChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setImageError('')
    const validationError = getUploadFileError(file, 'image')
    if (validationError) {
      setErrors((current) => ({ ...current, coverImage: validationError }))
      return
    }

    // Upload first, create the product afterwards: POST /files/upload -> "/files/{id}" -> cover_image on POST /products.
    // If the upload fails nothing is selected, so Add Product stays blocked and no product is created.
    setErrors((current) => ({ ...current, coverImage: '' }))
    setUploadingFields((current) => ({ ...current, coverImage: true }))
    const result = await uploadFile(file)
    setUploadingFields((current) => ({ ...current, coverImage: false }))

    if (!result.success) {
      setErrors((current) => ({ ...current, coverImage: result.error }))
      return
    }
    rememberUpload(result.file)
    discardUploads(formDataRef.current.coverImage)
    updateField('coverImage', result.file.path)
  }

  const handleAdditionalImagesChange = async (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    setImageError('')

    const remainingSlots = MAX_TOTAL_IMAGES - totalImageCount
    if (remainingSlots <= 0) {
      setImageError(`You can upload up to ${MAX_TOTAL_IMAGES} images per product.`)
      return
    }

    const filesToUpload = files.slice(0, remainingSlots)
    if (files.length > remainingSlots) {
      setImageError(`Only ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'} can be added.`)
    }

    const invalid = filesToUpload.map((file) => getUploadFileError(file, 'image')).find(Boolean)
    if (invalid) {
      setImageError(invalid)
      return
    }

    setUploadingFields((current) => ({ ...current, images: true }))
    const results = await Promise.all(filesToUpload.map((file) => uploadFile(file)))
    setUploadingFields((current) => ({ ...current, images: false }))

    results.filter((result) => result.success).forEach((result) => rememberUpload(result.file))
    const nextPaths = results.filter((result) => result.success).map((result) => result.file.path)
    const failure = results.find((result) => !result.success)

    if (nextPaths.length > 0) {
      // Added to what is there now: an image removed while these were uploading is deleted and must not come back.
      setFormData((current) => ({ ...current, images: [...current.images, ...nextPaths] }))
      setErrors((current) => ({ ...current, images: '' }))
    }
    if (failure) {
      setImageError(failure.error)
    }
  }

  const removeImage = (index) => {
    discardUploads(formData.images[index])
    updateField('images', formData.images.filter((_, imageIndex) => imageIndex !== index))
  }

  const syncVariants = (nextData) => {
    const variants = nextData.hasVariants ? nextData.variants : []

    return {
      ...nextData,
      variants: variants.map((variant) => ({
        ...variant,
        // Track inventory OFF / serial-tracked -> a new variant's opening stock is 0 as well.
        inventory: nextData.inventoryTracking && !nextData.serialNumberTracking ? normalizeVariantInventory(variant) : { ...normalizeVariantInventory(variant), openingStock: 0 },
      })),
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    // No second submit while a file or the product itself is being saved.
    if (saving || anyUploading) return
    setValidationBanner('')

    const nextErrors = validate()
    const errorFieldNames = Object.keys(nextErrors)

    if (errorFieldNames.length > 0) {
      const sectionWithError = findSectionForErrorField(productSections, errorFieldNames[0])

      if (sectionWithError && sectionWithError.id !== activeSection) {
        setActiveSection(sectionWithError.id)
      }
      showFirstError()

      // Quote the real message (first one) instead of only counting fields.
      const messages = [...new Set(Object.values(nextErrors).filter((value) => typeof value === 'string' && value))]
      const extra = messages.length - 1
      setValidationBanner(
        `Can't save yet${sectionWithError ? ` (${sectionWithError.title} tab)` : ''} — ${messages[0] || `${errorFieldNames.length} field${errorFieldNames.length > 1 ? 's' : ''} need${errorFieldNames.length > 1 ? '' : 's'} attention.`}${extra > 0 ? ` (+${extra} more)` : ''}`,
      )
      return
    }

    const syncedData = syncVariants(formData)

    const totalVariantInventory = syncedData.variants.reduce((sum, variant) => sum + getVariantInventoryNumber(variant, 'openingStock'), 0)

    // Files named in this save may end up on the product, so nothing here deletes them from now on. Only a
    // definite rejection by the server (4xx) hands them back; a timeout or server error keeps them safe.
    const sent = uploads.take(syncedData)

    Promise.resolve(onSave({
      ...syncedData,
      sku: syncedData.productCode.trim(),
      name: syncedData.name.trim(),
      brand: syncedData.brand,
      category: syncedData.category,
      categoryId: syncedData.categoryId || syncedData.category,
      productTypeId: syncedData.productTypeId || null,
      productType: product?.legacyProductType ?? (syncedData.productTypeId ? '' : syncedData.productType.trim()),
      price: Number(syncedData.sellingPrice) || 0,
      // Track inventory OFF, or serial-tracked -> Opening Stock is sent as 0.
      openingStock: syncedData.inventoryTracking && !syncedData.serialNumberTracking ? syncedData.openingStock : 0,
      attachmentFiles: product ? undefined : pendingAttachments,
      totalInventory: syncedData.variants.length ? (syncedData.variants.every((variant) => variant.inventory.openingStock !== '') ? totalVariantInventory : undefined) : (syncedData.inventoryTracking ? Number(syncedData.openingStock) || 0 : 0),
      isActive: syncedData.status === 'active',
      variants: syncedData.variants.map((variant) => ({
        ...variant,
        size: variant.size.trim(),
        sku: variant.sku.trim(),
        hsn: variant.hsn || syncedData.hsnSacCode,
        unit: variant.unit || syncedData.unitOfMeasure,
        gstRate: Number(variant.gstRate) || 0,
        inventory: {
          ...emptyVariantInventory,
          ...variant.inventory,
          openingStock: variant.inventory.openingStock,
          minimumStockLevel: variant.inventory.minimumStockLevel,
          maximumStockLevel: variant.inventory.maximumStockLevel,
          reorderLevel: variant.inventory.reorderLevel,
          reorderQuantity: variant.inventory.reorderQuantity,
        },
      })),
    })).then((outcome) => uploads.settle(sent, outcome))
  }

  const goToPreviousSection = () => {
    if (isFirstSection) return
    setActiveSection(visibleSections[activeSectionIndex - 1].id)
  }

  // Next checks only the open tab. A problem there keeps the person on it, marks the field and says how many need
  // attention; a clean tab moves on. Save (last tab) still checks the whole form.
  const goToNextSection = () => {
    if (isLastSection) return
    setValidationBanner('')
    const tabId = activeFormSection.id
    const onThisTab = (key) => findSectionForErrorField(productSections, key)?.id === tabId
    const tabErrors = Object.fromEntries(Object.entries(collectErrors({ forNavigation: true })).filter(([key, message]) => message && onThisTab(key)))
    // Replaces this tab's earlier client messages with today's result; a server message (e.g. duplicate SKU) stays until its field is edited.
    setErrors((current) => ({
      ...Object.fromEntries(Object.entries(current).filter(([key, message]) => !onThisTab(key) || (message && formFieldErrors?.[key] === message))),
      ...tabErrors,
    }))
    const count = Object.keys(tabErrors).length
    if (count > 0) {
      setValidationBanner(`${count} field${count > 1 ? 's' : ''} on the ${activeFormSection.title} tab need${count > 1 ? '' : 's'} attention before you continue.`)
      showFirstError()
      return
    }
    setActiveSection(visibleSections[activeSectionIndex + 1].id)
  }

  const updateVariant = (index, field, value) => {
    setFormData((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) => (
        variantIndex === index
          ? {
            ...variant,
            [field]: field === 'inventory'
              ? { ...normalizeVariantInventory(variant), openingStock: value }
              : value,
          }
          : variant
      )),
    }))
    setErrors((current) => {
      const errorKey = `variantRow.${formData.variants[index]?.id || index}.${field === 'inventory' ? 'openingStock' : field}`
      return current[errorKey] ? { ...current, [errorKey]: '' } : current
    })
  }

  const updateVariantInventory = (variantIndex, field, value) => {
    setFormData((current) => ({
      ...current,
      variants: current.variants.map((variant, index) => (
        index === variantIndex
          ? {
            ...variant,
            inventory: {
              ...normalizeVariantInventory(variant),
              [field]: value,
            },
          }
          : variant
      )),
    }))
    setErrors((current) => ({
      ...current,
      [`variantInventory.${formData.variants[variantIndex]?.id || variantIndex}.${field}`]: '',
    }))
  }

  const addVariant = () => {
    setFormData((current) => ({
      ...current,
      hasVariants: true,
      variants: [
        ...current.variants,
        {
          ...makeEmptyVariant(),
          unit: current.unitOfMeasure,
          hsn: current.hsnSacCode,
          gstRate: current.gstVatRate,
        },
      ],
    }))
  }

  const removeVariant = (index) => {
    discardUploads(formData.variants[index]?.imageUrl)
    const nextVariantCount = formData.variants.length - 1
    setFormData((current) => ({
      ...current,
      hasVariants: nextVariantCount > 0,
      variants: current.variants.filter((_, variantIndex) => variantIndex !== index),
    }))
  }

  const renderField = (field) => {
    if (!visible(field.name)) return null
    if (formData.hasVariants && ['purchasePrice', 'sellingPrice', 'mrp', 'wholesalePrice', 'dealerPrice', 'discountPercent', 'taxInclusivePrice', 'currency'].includes(field.name)) return null
    if (!formData.hasVariants && ['variants', 'variantAttributes', 'variantInventory'].includes(field.name)) return null
    const commonProps = {
      label: field.label,
      value: formData[field.name] ?? '',
      onChange: (event) => updateField(field.name, event.target.value),
      error: errors[field.name],
      // validate() always requires Product Code / SKU while it is visible, even though the org
      // field catalog lists sku as optional - so it always carries the red asterisk.
      // Same for Purchase Price and Selling Price (validate() always demands them for a product without variants).
      // Same for Status: it is an optional catalog field now (an admin may hide it), but while it is shown validate() still demands it.
      // Same for Category and Sub Category: validate() below always demands both, so the asterisk must not depend on
      // the organization's field settings (an org marking them "optional" would otherwise show no * yet still block).
      required: (required(field.name, field.required) || ['productCode', 'category', 'subCategory', 'status', 'purchasePrice', 'sellingPrice'].includes(field.name)) && !(formData.hasVariants && ['purchasePrice', 'sellingPrice'].includes(field.name)),
      maxLength: field.maxLength,
      placeholder: field.placeholder,
    }

    if (field.input === 'select') {
      if (field.name === 'productType') {
        const current = productTypes.find((item) => item.id === formData.productTypeId)
        const choices = productTypes.filter((item) => item.is_active !== false || item.id === formData.productTypeId).map((item) => ({ value: item.id, label: `${item.name}${item.is_active === false ? ' (inactive)' : ''}` }))
        if (formData.productTypeId && !current) choices.unshift({ value: formData.productTypeId, label: formData.productType || 'Saved Product Type (unavailable)' })
        return <div className="space-y-1"><Select {...commonProps}
          value={formData.productTypeId} options={[{ value: '', label: 'None' }, ...choices]} searchable
          disabled={!formData.subCategoryId || isLoadingProductTypes || Boolean(productTypesError)}
          placeholder={isLoadingProductTypes ? 'Loading Product Types...' : formData.subCategoryId ? 'Select a Product Type' : 'Select a subcategory first'}
          onChange={(event) => setFormData((currentData) => ({ ...currentData, productTypeId: event.target.value, productType: productTypes.find((item) => item.id === event.target.value)?.name || '' }))} />
          {!formData.productTypeId && (product?.legacyProductType || formData.productType) && <p className="text-xs text-neutral-500">Legacy Product Type: {product?.legacyProductType || formData.productType}</p>}
          {productTypesError && <p role="alert" className="text-xs text-red-600">{productTypesError}</p>}
          {!isLoadingProductTypes && !productTypesError && formData.subCategoryId && !choices.length && <p className="text-xs text-neutral-500">No Product Types configured for this subcategory.</p>}
        </div>
      }
      if (field.name === 'category') {
        return (
          <div className="flex flex-col gap-2">
          <Select
            {...commonProps}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={effectiveCategoryOptions}
            disabled={lookupStatus.categories === 'loading'}
            placeholder={lookupStatus.categories === 'loading' ? 'Loading categories...' : 'Select a category'}
            onChange={(event) => {
              setFormData((current) => ({
                ...current,
                category: event.target.value,
                categoryId: event.target.value,
                brandId: event.target.value ? current.brandId : '',
                brand: event.target.value ? current.brand : '',
                categoryLabel: effectiveCategoryOptions.find((option) => option.value === event.target.value)?.label || '',
                subCategory: '',
                subCategoryId: '',
                // Category -> Subcategory -> Product Type is a dependency chain (client spec
                // §4): changing Category invalidates whatever Subcategory was selected, which in
                // turn invalidates Product Type (its options come from the Subcategory). Clear
                // both, not just Subcategory.
                productType: '',
                productTypeId: '',
              }))
              setErrors((current) => ({ ...current, category: '', brand: '' }))
            }}
            searchable
          />
          {lookupStatus.categories === 'error' && <LoadErrorNotice message="Couldn't load the categories." onRetry={() => setLookupTick((tick) => tick + 1)} />}
          </div>
        )
      }

      if (field.name === 'status') {
        return (
          <Select
            {...commonProps}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={toOptions(options.status)}
            placeholder={`Select ${field.label.toLowerCase()}`}
          />
        )
      }

      if (field.name === 'subCategory') {
        return (
          <Select
            label={field.label}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={subCategoryOptions}
            value={formData.subCategoryId}
            error={errors.subCategory}
            required={commonProps.required}
            onChange={(event) => {
              const option = subCategoryOptions.find((opt) => opt.value === event.target.value)
              // Product Type's available options are scoped to the selected Subcategory (client
              // spec §4) - whatever was selected under the PREVIOUS Subcategory is no longer
              // necessarily valid, so clear it on every Subcategory change.
              setFormData((current) => ({ ...current, subCategoryId: event.target.value, subCategory: option?.bareLabel || option?.label || '', productType: '', productTypeId: '' }))
              setErrors((current) => ({ ...current, subCategory: '' }))
              setValidationBanner('')
            }}
            placeholder={formData.category ? 'Select sub category' : 'Select a category first'}
            disabled={!formData.category}
            searchable
          />
        )
      }

      if (field.name === 'brand') {
        return (
          <Select
            label={field.label}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={supplierBrandOptions}
            value={formData.brandId}
            disabled={brandFieldDisabled}
            onChange={(event) => {
              const option = supplierBrandOptions.find((opt) => opt.value === event.target.value)
              // Optional catalog metadata does not reset the Category hierarchy.
              setFormData((current) => ({
                ...current,
                brandId: event.target.value,
                brand: option?.label || '',
              }))
              setErrors((current) => ({ ...current, brand: '' }))
            }}
            error={errors.brand || brandSupplierError || categoryBrandsError}
            placeholder={!formData.categoryId ? 'Select a category first' : isLoadingCategoryBrands || supplierBrands.status === 'loading' ? 'Loading brands...' : supplierBrandsReady && supplierBrandOptions.length === 0 ? 'No brand of this category is linked to the supplier' : 'Search and select a brand'}
            searchable
          />
        )
      }

      if (field.name === 'preferredSupplier') {
        return (
          <div className="flex flex-col gap-2">
          <Select
            label={field.label}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={supplierOptions}
            value={formData.preferredSupplierId}
            onChange={(event) => {
              const option = supplierOptions.find((opt) => opt.value === event.target.value)
              // Keep the selected classification and Brand when changing Supplier.
              setFormData((current) => ({
                ...current,
                preferredSupplierId: event.target.value,
                preferredSupplier: option?.label || '',
              }))
            }}
            placeholder="Search and select a supplier"
            searchable
          />
          {supplierBrands.status === 'error' && formData.preferredSupplierId && <LoadErrorNotice message="Couldn't load this supplier's brands, so the Brand list is not limited to them." onRetry={() => setSupplierBrandsTick((tick) => tick + 1)} />}
          </div>
        )
      }

      if (field.name === 'weightUnit' || field.name === 'warrantyPeriodUnit' || field.name === 'shelfLifeUnit') {
        return (
          <Select
            {...commonProps}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={field.name === 'weightUnit' ? options.weightUnit : options.durationUnit}
            placeholder={`Select ${field.label.toLowerCase()}`}
          />
        )
      }

      if (field.name === 'unitOfMeasure') {
        return (
          <Select
            {...commonProps}
            className="w-full max-w-full"
            triggerClassName="w-full max-w-full"
            options={suggestionOptions.unitOfMeasure}
            placeholder="Type or pick unit of measure (UOM)"
            searchable
            creatable
          />
        )
      }

      const suggestionListId = `product-${field.name}-options`
      const suggestions = suggestionOptions[field.name] || []

      return (
        <div className="flex flex-col gap-1.5">
          <Input
            {...commonProps}
            list={suggestionListId}
            placeholder={`Type or pick ${field.label.toLowerCase()}`}
          />
          <datalist id={suggestionListId}>
            {suggestions.map((option) => (
              <option key={option.value} value={option.value} />
            ))}
          </datalist>
        </div>
      )
    }

    if (field.input === 'textarea') {
      return <Input {...commonProps} as="textarea" />
    }

    if (field.input === 'checkbox') {
      return (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-transparent select-none" aria-hidden="true">
            {field.label}
          </span>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={Boolean(formData[field.name])}
              onChange={(event) => updateField(field.name, event.target.checked)}
              className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20"
            />
            {field.label}
            {field.required && <span className="text-red-500">*</span>}
          </label>
        </div>
      )
    }

    if (field.input === 'button') {
      return (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-transparent select-none" aria-hidden="true">
            {field.label}
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full justify-center border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
          >
            <Barcode className="size-4" aria-hidden="true" />
            {field.label}
          </Button>
        </div>
      )
    }

    if (field.input === 'variantInventory') {
      const inventoryFields = [
        { key: 'openingStock', label: 'Opening Stock', width: 'w-32' },
        { key: 'minimumStockLevel', label: 'Min', width: 'w-24' },
        { key: 'maximumStockLevel', label: 'Max', width: 'w-24' },
        { key: 'reorderLevel', label: 'Reorder Level', width: 'w-32' },
        { key: 'reorderQuantity', label: 'Reorder Quantity', width: 'w-36' },
      ]
      const variantInventoryErrors = Object.entries(errors).filter(([key, value]) => key.startsWith('variantInventory.') && value)

      if (formData.variants.length === 0) {
        return (
          <div className="rounded-2xl border border-neutral-100 bg-surface shadow-[0_14px_35px_-32px_rgb(15_23_42/0.55)]">
            <div className="border-b border-neutral-100 px-4 py-4 sm:px-5">
              <p className="text-base font-semibold text-neutral-950">{field.label}</p>
            </div>
            <div className="p-3 sm:p-4">
              <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 px-4 py-8 text-center">
                <p className="text-sm font-medium text-neutral-700">No variants added yet.</p>
              </div>
            </div>
          </div>
        )
      }

      return (
        <div className="flex flex-col gap-2">
          <div>
            <p className="text-sm font-semibold text-neutral-900">{field.label}</p>
          </div>
          <div className="max-h-[350px] overflow-auto rounded-xl border border-neutral-100 bg-surface shadow-(--shadow-xs)">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-neutral-100 bg-neutral-50/95 text-[0.68rem] font-semibold text-neutral-400">
                  <th className="w-full min-w-72 whitespace-nowrap px-4 py-3">Variant Name</th>
                  {inventoryFields.map((inventoryField) => (
                    <th key={inventoryField.key} className={`whitespace-nowrap px-3 py-3 ${inventoryField.width}`}>
                      {inventoryField.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50">
                {formData.variants.map((variant, index) => {
                  const inventory = normalizeVariantInventory(variant)
                  const variantName = getVariantName(variant, index)

                  return (
                    <tr key={variant.id || index} className="transition-colors hover:bg-primary-50/35">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-neutral-800">{variantName}</td>
                      {inventoryFields.map((inventoryField) => {
                        const errorKey = `variantInventory.${variant.id || index}.${inventoryField.key}`
                        return (
                          <td key={inventoryField.key} className="px-3 py-2.5">
                            <NumericInput
                              type="number"
                              min="0"
                              step="1"
                              value={inventory[inventoryField.key] ?? ''}
                              disabled={inventoryField.key === 'openingStock' && ((Boolean(variant.id) && !variant.isNew) || !formData.inventoryTracking || formData.serialNumberTracking)}
                              title={inventoryField.key === 'openingStock' && variant.id && !variant.isNew ? 'Use Inventory stock adjustment to change saved stock.' : undefined}
                              onChange={(event) => updateVariantInventory(index, inventoryField.key, event.target.value)}
                              aria-label={`${variantName} ${inventoryField.label}`}
                              className={`h-9 ${inventoryField.width} rounded-lg border bg-neutral-50 px-2.5 text-sm text-neutral-900 transition-all focus:bg-surface focus:outline-none focus:ring-4 ${
                                errors[errorKey]
                                  ? 'border-red-300 focus:border-red-400 focus:ring-red-500/15'
                                  : 'border-neutral-200 focus:border-primary-400 focus:ring-primary-500/12'
                              }`}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {variantInventoryErrors.length > 0 && (
            <div className="space-y-1">
              {variantInventoryErrors.map(([key, value]) => (
                <p key={key} className="text-xs text-red-600">{value}</p>
              ))}
            </div>
          )}
        </div>
      )
    }

    if (field.input === 'variants') {
      const variantListMessages = [
        ...(typeof errors.variants === 'string' && errors.variants ? [errors.variants] : []),
        ...Object.entries(errors).filter(([key, value]) => key.startsWith('variantRow.') && value).map(([, value]) => value),
      ]
      const variantRowErrorKey = (variant, index, name) => `variantRow.${variant.id || index}.${name}`
      const variantInputBorder = (variant, index, name) => (
        errors[variantRowErrorKey(variant, index, name)]
          ? 'border-red-400 ring-2 ring-red-500/15 focus:ring-red-500/25'
          : 'border-neutral-200 focus:ring-primary-500/25'
      )
      return (
        <div className="rounded-2xl border border-neutral-100 bg-surface shadow-[0_14px_35px_-32px_rgb(15_23_42/0.55)]">
          <div className="flex flex-col gap-4 border-b border-neutral-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-neutral-950">Variant List</p>
                {/* <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                  {formData.variants.length} {formData.variants.length === 1 ? 'variant' : 'variants'}
                </span> */}
              </div>
              <p className="mt-1 text-sm text-neutral-500">Add every sellable variant with its stock, MRP, and selling price.</p>
            </div>
            <Button type="button" size="sm" className="h-10 px-4 shadow-[0_12px_26px_-14px_rgb(0_9_42/0.9)]" onClick={addVariant}>
              <Plus className="size-4" aria-hidden="true" />
              New Variant
            </Button>
          </div>

          {variantListMessages.length > 0 && (
            <div role="alert" className="mx-4 mt-3 space-y-1 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 sm:mx-5">
              {variantListMessages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          )}

          {formData.variants.length === 0 ? (
            <div className="p-3 sm:p-4">
              <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50 px-4 py-8 text-center">
                <p className="text-sm font-medium text-neutral-700">No variants added yet.</p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-3xl text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-100 text-[0.68rem] font-semibold text-neutral-400">
                    <th className="px-5 py-3">Variant Code</th>
                    <th className="px-5 py-3">Variant</th>
                    <th className="px-3 py-3">SKU</th>
                    <th className="px-3 py-3 text-center">Stock</th>
                    <th className="px-3 py-3">Purchase Price</th>
                    <th className="px-3 py-3">Selling Price <span className="text-red-500" title="Required for a new variant">*</span></th>
                    <th className="px-3 py-3">MRP</th>
                    <th className="px-3 py-3">Wholesale Price</th>
                    <th className="px-3 py-3">Dealer Price</th>
                    <th className="px-3 py-3">Discount %</th>
                    <th className="px-3 py-3">Tax Inclusive</th>
                    <th className="px-3 py-3">Currency</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-50">
                  {formData.variants.map((variant, index) => {
                    const variantInventory = normalizeVariantInventory(variant)
                    const isUploadingImage = Boolean(uploadingFields[`variantImage-${index}`])

                    return (
                      <tr key={variant.id || index} data-variant-row={variant.id || ''}>
                        <td className="whitespace-nowrap px-5 py-3.5 text-neutral-500">{variant.variantCode || 'Generated on save'}</td>
                        <td className="min-w-60 px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <label className="group relative flex size-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                              {variant.imageUrl ? (
                                <img src={getFileUrl(variant.imageUrl)} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <ImagePlus className="size-4 text-neutral-300" aria-hidden="true" />
                              )}
                              <span className="absolute inset-0 hidden items-center justify-center bg-black/45 group-hover:flex">
                                <Upload className="size-3.5 text-white" aria-hidden="true" />
                              </span>
                              {isUploadingImage && (
                                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[0.6rem] font-medium text-white">
                                  ...
                                </span>
                              )}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg,image/webp"
                                className="sr-only"
                                disabled={isUploadingImage}
                                onChange={(event) => {
                                  const file = event.target.files?.[0]
                                  event.target.value = ''
                                  if (file) handleVariantImageUpload(index, file)
                                }}
                              />
                              {variant.imageUrl && !isUploadingImage && (
                                <button
                                  type="button"
                                  title="Remove variant image"
                                  onClick={(event) => {
                                    event.preventDefault()
                                    discardUploads(variant.imageUrl)
                                    updateVariant(index, 'imageUrl', '')
                                  }}
                                  className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-surface text-red-600 shadow-sm ring-1 ring-neutral-200"
                                >
                                  <X className="size-2.5" aria-hidden="true" />
                                </button>
                              )}
                            </label>
                            <input
                              type="text"
                              value={variant.size}
                              data-variant-name
                              placeholder="e.g. Red / Large"
                              onChange={(event) => updateVariant(index, 'size', event.target.value)}
                              aria-invalid={Boolean(errors[variantRowErrorKey(variant, index, 'size')])}
                              className={`h-9 w-full min-w-35 rounded-lg border bg-surface px-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 ${variantInputBorder(variant, index, 'size')}`}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <input
                            type="text"
                            value={variant.sku}
                            onChange={(event) => updateVariant(index, 'sku', event.target.value)}
                            className="h-9 w-40 min-w-32 rounded-lg border border-neutral-200 bg-surface px-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500/25"
                          />
                        </td>
                        <td className="px-3 py-3.5">
                          <NumericInput
                            type="number"
                            min="0"
                            step="1"
                            value={variantInventory.openingStock}
                            disabled={Boolean(variant.id) && !variant.isNew}
                            title={variant.id && !variant.isNew ? 'Use Inventory stock adjustment to change saved stock.' : undefined}
                            onChange={(event) => updateVariant(index, 'inventory', event.target.value)}
                            className="h-9 w-20 rounded-lg border border-neutral-200 bg-surface px-2.5 text-center text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500/25"
                          />
                        </td>
                        {['purchasePrice', 'sellingPrice', 'mrp', 'wholesalePrice', 'dealerPrice', 'discountPercent'].map((pricingField) => (
                          <td key={pricingField} className="px-3 py-3.5">
                            <NumericInput type="number" min="0" max={pricingField === 'discountPercent' ? 100 : undefined} step="any"
                              value={variant[pricingField] ?? ''} aria-label={`${getVariantName(variant, index)} ${pricingField}`}
                              onChange={(event) => updateVariant(index, pricingField, event.target.value)}
                              aria-invalid={Boolean(errors[variantRowErrorKey(variant, index, pricingField)])}
                              className={`h-9 w-24 rounded-lg border bg-surface px-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 ${variantInputBorder(variant, index, pricingField)}`} />
                          </td>
                        ))}
                        <td className="px-3 py-3.5">
                          <select value={variant.taxInclusive == null ? '' : String(variant.taxInclusive)}
                            aria-label={`${getVariantName(variant, index)} tax inclusive`}
                            onChange={(event) => updateVariant(index, 'taxInclusive', event.target.value === '' ? null : event.target.value === 'true')}
                            className="h-9 rounded-lg border border-neutral-200 bg-surface px-2 text-sm">
                            <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
                          </select>
                        </td>
                        <td className="px-3 py-3.5">
                          <input value={variant.currency} aria-label={`${getVariantName(variant, index)} currency`}
                            onChange={(event) => updateVariant(index, 'currency', event.target.value)}
                            className="h-9 w-20 rounded-lg border border-neutral-200 bg-surface px-2.5 text-sm" />
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          {/* Only a row that has not been saved yet can be dropped here. Leaving a saved variant out of the list
                              does NOT delete it (the server keeps it), so no trash is offered on saved variants. */}
                          {(!variant.id || variant.isNew) && (
                            <button
                              type="button"
                              onClick={() => removeVariant(index)}
                              className="rounded-lg p-2 text-red-600 transition-colors hover:bg-red-50"
                              aria-label={`Remove ${getVariantName(variant, index)}`}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )
    }

    if (field.name === 'otherAttachmentsName') {
      // Attachments belong to a saved product. On a new product the picked files wait here and go to the product's
      // attachment API as soon as the product exists; on an existing product they are managed on its detail page.
      if (product) {
        return <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">Other attachments are managed on the Product Detail page (Attachments).</p>
      }
      return (
        <div className="min-w-0">
          <div className={`rounded-xl border bg-neutral-50 px-4 py-3 ${errors.otherAttachmentsName ? 'border-red-300' : 'border-neutral-200'}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-neutral-900">{field.label}<span className="ml-1 text-xs font-normal text-neutral-400">PDF, DOCX, PNG or JPG - up to 10 files</span></p>
              <label className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-4 text-xs font-medium tracking-tight text-white">
                <Upload className="size-3.5" aria-hidden="true" />
                Add files
                <input type="file" multiple accept={field.accept} className="sr-only" disabled={saving} onChange={handleAttachmentsPicked} />
              </label>
            </div>
            {pendingAttachments.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {pendingAttachments.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-1.5 text-xs text-neutral-700">
                    <span className="truncate">{file.name}</span>
                    <button type="button" disabled={saving} onClick={() => setPendingAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`} className="text-neutral-400 hover:text-red-600"><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {errors.otherAttachmentsName && <p role="alert" className="mt-1 text-xs text-red-600">{errors.otherAttachmentsName}</p>}
        </div>
      )
    }

    if (field.input === 'file') {
      return (
        <ProductUploadField
          field={field}
          error={errors[field.name]}
          value={formData[field.name]}
          isUploading={Boolean(uploadingFields[field.name])}
          onFileSelected={(file) => handleDocumentUpload(field.name, file)}
          onRemove={() => removeFileField(field.name)}
        />
      )
    }

    if (field.input === 'compactFile') {
      const isUploading = Boolean(uploadingFields[field.name])

      return (
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-neutral-700">{field.label}</label>
          <div className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2">
            {formData[field.name] ? (
              <a href={formData[field.name]} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium text-primary-700">
                {formData[field.name]}
              </a>
            ) : (
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-400">
                {isUploading ? 'Uploading...' : 'No file'}
              </span>
            )}
            <div className="flex shrink-0 items-center gap-2">
              <label className="inline-flex h-8 w-24 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700">
                <Upload className="size-3.5" aria-hidden="true" />
                {isUploading ? 'Uploading' : 'Upload'}
                <input
                  type="file"
                  accept={field.accept || '.zip,.pdf,image/*'}
                  className="sr-only"
                  disabled={isUploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) handleDocumentUpload(field.name, file)
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-24 rounded-full px-3 text-xs"
                disabled={!formData[field.name]}
                onClick={() => removeFileField(field.name)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
          {errors[field.name] && <p role="alert" className="text-xs text-red-600">{errors[field.name]}</p>}
        </div>
      )
    }

    if (field.input === 'video') {
      const isUploading = Boolean(uploadingFields.videoUrl)

      return (
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-neutral-700">{field.label}</label>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <Input
              value={formData.videoUrl}
              type="url"
              placeholder="Paste video URL, or upload a file"
              onChange={(event) => updateField('videoUrl', event.target.value)}
              error={errors.videoUrl}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-10 w-28 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-sm font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700">
                <Upload className="size-4" aria-hidden="true" />
                {isUploading ? 'Uploading' : 'Upload'}
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/ogg,video/*"
                  className="sr-only"
                  disabled={isUploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) handleDocumentUpload('videoUrl', file)
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 w-28 rounded-full px-3 text-sm"
                disabled={!formData.videoUrl}
                onClick={() => removeFileField('videoUrl')}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
          {errors.videoUrl && <p role="alert" className="text-xs text-red-600">{errors.videoUrl}</p>}
        </div>
      )
    }

    if (field.input === 'image') {
      return (
        <div className={`rounded-xl border bg-neutral-50 px-5 py-4 ${errors.coverImage ? 'border-red-300' : 'border-neutral-200'}`} style={{ minHeight: '13rem' }}>
          <div className="flex h-full flex-col gap-3">
            <div className="min-h-10 min-w-0">
              <p className="text-sm font-semibold leading-5 text-neutral-900">
                {field.label}
                {field.required && <span className="text-red-500"> *</span>}
              </p>
              <p className="mt-1 text-xs font-medium text-neutral-400">PNG, JPG, JPEG, or WebP</p>
            </div>
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-neutral-200 bg-surface px-3 text-xs font-medium text-neutral-400"
              style={{ height: '4.75rem', cursor: 'pointer' }}
            >
              {uploadingFields.coverImage ? (
                'Uploading…'
              ) : formData.coverImage ? (
                <img
                  src={getFileUrl(formData.coverImage)}
                  alt="Primary product"
                  className="h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                  }}
                />
              ) : (
                'Preview'
              )}
            </button>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <label className="inline-flex h-8 w-24 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700">
                <Upload className="size-3.5" aria-hidden="true" />
                Upload
                <input type="file" accept="image/png,image/jpeg,image/jpg,image/webp" className="sr-only" onChange={handleCoverImageChange} />
              </label>
              <Button type="button" variant="outline" size="sm" className="h-8 w-24 rounded-full px-3 text-xs" disabled={!formData.coverImage} onClick={() => removeFileField('coverImage')}>
                <Trash2 className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
            {errors.coverImage && <p role="alert" className="text-xs text-red-600">{errors.coverImage}</p>}
          </div>
        </div>
      )
    }

    if (field.input === 'multiImage') {
      return (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-5 py-4" style={{ minHeight: '13rem' }}>
          <div className="flex h-full flex-col gap-3">
            <div className="min-h-10 min-w-0">
              <p className="text-sm font-semibold leading-5 text-neutral-900">{field.label}</p>
              <p className="mt-1 text-xs font-medium text-neutral-400">Up to {MAX_TOTAL_IMAGES} total images</p>
            </div>
            {formData.images.length > 0 ? (
              <div
                className="flex w-full cursor-pointer items-center rounded-lg border border-dashed border-neutral-200 bg-surface p-2"
                style={{ height: '4.75rem', cursor: 'pointer' }}
              >
                <div className="flex flex-wrap gap-2">
                  {formData.images.map((image, index) => (
                    <div key={image} className="relative">
                      <img
                        src={getFileUrl(image)}
                        alt={`Additional product ${index + 1}`}
                        className="size-12 rounded-lg border border-neutral-200 object-cover"
                        onError={(event) => {
                          event.currentTarget.style.visibility = 'hidden'
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        aria-label="Remove additional image"
                        className="absolute -right-1.5 -top-1.5 rounded-full bg-surface p-0.5 text-neutral-500 shadow-(--shadow-xs) ring-1 ring-neutral-200 hover:text-red-600"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center rounded-lg border border-dashed border-neutral-200 bg-surface p-2"
                style={{ height: '4.75rem', cursor: 'pointer' }}
              >
                <span className="mx-auto text-xs font-medium text-neutral-400">Preview</span>
              </button>
            )}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <label className="inline-flex h-8 w-24 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700">
                <ImagePlus className="size-3.5" aria-hidden="true" />
                Add
                <input type="file" accept="image/png,image/jpeg,image/jpg,image/webp" multiple className="sr-only" onChange={handleAdditionalImagesChange} />
              </label>
              <Button type="button" variant="outline" size="sm" className="h-8 w-24 rounded-full px-3 text-xs" disabled={formData.images.length === 0} onClick={() => { discardUploads(...formData.images); updateField('images', []) }}>
                <Trash2 className="size-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      )
    }

    // Whole-number fields are text boxes so what is typed ("2.5", "-1", "abc") stays visible and gets a clear message
    // on Save instead of being dropped or rounded by the browser.
    // Opening Stock is locked (and shows 0) when the product is serial-tracked or inventory is not tracked; each case says why.
    const isStockField = field.name === 'openingStock'
    const serialTracked = isStockField && Boolean(formData.serialNumberTracking)
    const stockOff = isStockField && (!formData.inventoryTracking || serialTracked)
    const input = (
      <Input
        {...commonProps}
        value={stockOff ? '0' : commonProps.value}
        disabled={isStockField && (Boolean(product) || stockOff)}
        type={field.whole ? 'text' : field.input === 'number' ? 'number' : field.input === 'date' ? 'date' : field.input === 'url' ? 'url' : 'text'}
        inputMode={field.whole ? 'numeric' : undefined}
        min={field.input === 'number' && !field.whole ? '0' : undefined}
        step={field.input === 'number' && !field.whole ? field.step : undefined}
      />
    )
    if (serialTracked) return <div className="space-y-1">{input}<p className="text-xs text-neutral-500">Add stock through a GRN or Stock Adjust with serial numbers</p></div>
    if (stockOff) return <div className="space-y-1">{input}<p className="text-xs text-neutral-500">Stock is not tracked for this product</p></div>
    if (isStockField && !product) {
      if (defaultWarehouse.name) return <div className="space-y-1">{input}<p className="text-xs text-neutral-500">Goes into: {defaultWarehouse.name}</p></div>
      if (defaultWarehouse.loaded) return <div className="space-y-1">{input}<p className="text-xs text-amber-700">No default warehouse is set - set one under Warehouses so Opening Stock has somewhere to go.</p></div>
    }
    return input
  }

  return (
    <form
      ref={formRootRef}
      onSubmit={handleSubmit}
      noValidate
      className="w-full overflow-hidden rounded-2xl border border-neutral-100 bg-surface shadow-(--shadow-card)"
    >
      <div className="grid min-h-[34rem]" style={{ gridTemplateColumns: '17rem minmax(0, 1fr)' }}>
        <aside className="border-b border-neutral-100 p-4 lg:border-b-0 lg:border-r lg:p-5">
          <nav className="sticky top-6 flex flex-col gap-3">
            {visibleSections.map((sectionItem) => {
              const Icon = sectionItem.icon
              const isActive = sectionItem.id === activeSection
              // A tab that holds a field with an error is marked red so the person does not have to guess where it is.
              const hasError = Object.entries(errors).some(([key, value]) => value && findSectionForErrorField(productSections, key)?.id === sectionItem.id)

              return (
                <button
                  key={sectionItem.id}
                  type="button"
                  onClick={() => setActiveSection(sectionItem.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-surface text-primary-700 shadow-(--shadow-xs) ring-1 ring-neutral-200'
                      : 'text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900'
                  }`}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className={`truncate ${hasError ? 'text-red-600' : ''}`}>{sectionItem.title}</span>
                  {hasError && <span className="ml-auto size-2 shrink-0 rounded-full bg-red-500" aria-label="This tab has an error" />}
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col p-6">
          <div className="flex flex-col gap-4 border-b border-neutral-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-lg font-semibold text-neutral-900">{activeFormSection.title}</p>
              <p className="mt-1 text-sm text-neutral-500">{activeFormSection.description}</p>
              {product && formData.productId && <div className="mt-2"><Badge variant="neutral">Product ID: {formData.productId}</Badge></div>}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Back to Products
            </Button>
          </div>

          {(formError || imageError || documentUploadError || validationBanner) && (
            <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {formError || imageError || documentUploadError || validationBanner}
            </div>
          )}

          <section className="border-b border-neutral-100 py-5">
            {activeFormSection.id === 'basic-information' && productTypesError && <p role="alert" className="mb-4 text-sm text-red-600">{productTypesError}</p>}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {activeFormSection.fields.map((field) => (
                <Fragment key={field.name}>
                  <div className={`min-w-0 ${field.wide ? 'lg:col-span-2' : field.name === 'brand' && !showProductType ? 'lg:col-start-2' : ''}`}>
                    {renderField(field)}
                  </div>
                </Fragment>
              ))}
            </div>
          </section>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={goToPreviousSection} disabled={saving || isFirstSection}>
              Back
            </Button>
            {/* The keys matter: without them React turns the clicked "Next" node into the submit button during the
                same click, and the browser then submits the form on arriving at the last tab. */}
            {isLastSection ? (
              <Button key="save" type="submit" loading={saving} disabled={!hasChanges || anyUploading}>
                {product ? 'Save Changes' : 'Add Product'}
              </Button>
            ) : (
              <Button key="next" type="button" onClick={goToNextSection} disabled={saving}>
                Next
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  )
}
