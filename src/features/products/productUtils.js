import { normalizeProductVariant, readableClassification } from '../../utils/productVariants'
import { formatCurrency } from '../../utils/format'
import { getFileUrl } from '../../api/files'

export function formatVariantCurrency(value, currency) {
  if (value === '' || value == null) return '—'
  if (!currency) return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(value))
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value))
  } catch {
    return `${value} ${currency}`
  }
}

function toCommaString(value, fallbackValue = '') {
  if (Array.isArray(value)) return value.join(', ')
  return value || fallbackValue
}

export function normalizeApiProduct(product, fallback = {}) {
  const sourceVariants = Array.isArray(product.variations) ? product.variations : fallback.variants || []
  const categoryLabel =
    product.category?.name ||
    product.category_name ||
    product.categoryName ||
    fallback.categoryLabel ||
    readableClassification(fallback.category) ||
    ''
  // "Parent › Sub" everywhere a subcategory name is shown on its own (crm_changes18/19) - sub
  // category names are now only unique per parent, so the bare name alone can be ambiguous.
  // Read straight off the product's own embedded `subcategory.parent_name` (no separate
  // categories-list lookup needed); baked in here once so every consumer of this normalizer
  // (product list, detail, purchase/supplier views) gets it for free.
  const subCategoryName = readableClassification(
    product.subcategory?.name || product.sub_category || fallback.subCategory || '',
  )
  const subCategoryParentName = product.subcategory?.parent_name || ''

  return {
    ...fallback,
    id: product.id || fallback.id,
    // Server-generated business ID (e.g. PRD-0001) - distinct from both the internal UUID
    // above and the user-settable SKU/productCode below. Read-only, never generated here.
    productId: product.product_id || fallback.productId || '',
    name: product.name || fallback.name,
    brand: product.brand_ref?.name || product.brand || fallback.brand || '',
    manufacturer: product.manufacturer || fallback.manufacturer || '',
    sku: product.sku ?? fallback.sku ?? '',
    price: product.price ?? fallback.price ?? 0,
    categoryId: product.category_id || fallback.categoryId || fallback.category_id || fallback.category || '',
    category: readableClassification(categoryLabel),
    categoryLabel: readableClassification(categoryLabel),
    productTypeId: product.product_type_id !== undefined ? product.product_type_id || '' : fallback.productTypeId || '',
    productType: readableClassification(product.product_type_ref?.name || (product.product_type !== undefined ? product.product_type : fallback.productType)),
    legacyProductType: product.product_type !== undefined ? product.product_type || '' : fallback.legacyProductType ?? fallback.productType ?? '',
    barcode: product.barcode || fallback.barcode || '',
    shortName: product.short_name || fallback.shortName || '',
    modelNumber: product.model_number || fallback.modelNumber || '',
    subCategory: product.sub_category_id === null || product.sub_category_id === ''
      ? ''
      : subCategoryParentName && subCategoryName ? `${subCategoryParentName} › ${subCategoryName}` : subCategoryName,
    subCategoryId: product.sub_category_id !== undefined ? product.sub_category_id || '' : fallback.subCategoryId || '',
    brandId: product.brand_id || fallback.brandId || '',
    supplierName: product.supplier?.name || fallback.supplierName || '',
    suppliers: Array.isArray(product.suppliers)
      ? product.suppliers
      : product.supplier
        ? [product.supplier]
        : fallback.suppliers || [],
    unitOfMeasure: product.uom || fallback.unitOfMeasure || '',
    taxCategory: product.tax_category || fallback.taxCategory || '',
    hsnSacCode: product.hsn_code || fallback.hsnSacCode || '',
    gstVatRate: product.tax_rate ?? fallback.gstVatRate ?? '',
    taxInclusive: Boolean(product.pricing?.tax_inclusive ?? product.tax_inclusive ?? fallback.taxInclusive ?? false),
    // Backend keeps these under `pricing` for a product record, but `price` (bare, top-level) is
    // what list/detail views and the save payload use as the selling price - fall back to it so
    // a product saved before `pricing` existed, or missing the nested object for any reason,
    // still hydrates a non-empty Selling Price in the edit form.
    purchasePrice: product.pricing?.purchase_price ?? fallback.purchasePrice ?? '',
    sellingPrice: product.pricing?.selling_price ?? product.price ?? fallback.sellingPrice ?? '',
    mrp: product.pricing?.mrp ?? fallback.mrp ?? '',
    wholesalePrice: product.pricing?.wholesale_price ?? fallback.wholesalePrice ?? '',
    dealerPrice: product.pricing?.dealer_price ?? fallback.dealerPrice ?? '',
    discountPercent: product.pricing?.discount_percent ?? fallback.discountPercent ?? '',
    preferredSupplierId: product.preferred_supplier_id || fallback.preferredSupplierId || '',
    supplierProductCode: product.supplier_product_code || fallback.supplierProductCode || '',
    leadTime: product.lead_time ?? fallback.leadTime ?? '',
    minimumOrderQuantity: product.minimum_order_quantity ?? fallback.minimumOrderQuantity ?? '',
    purchaseUnit: product.purchase_unit || fallback.purchaseUnit || '',
    salesUnit: product.sales_unit || fallback.salesUnit || '',
    commissionEligible: Boolean(product.commission_eligible ?? fallback.commissionEligible ?? false),
    commissionPercent: product.commission ?? fallback.commissionPercent ?? '',
    defaultDiscount: product.default_discount ?? fallback.defaultDiscount ?? '',
    weight: product.weight ?? fallback.weight ?? '',
    weightUnit: product.weight_unit || fallback.weightUnit || '',
    length: product.length ?? fallback.length ?? '',
    width: product.width ?? fallback.width ?? '',
    height: product.height ?? fallback.height ?? '',
    volume: product.volume ?? fallback.volume ?? '',
    color: product.color || fallback.color || '',
    size: product.physical_size || fallback.size || '',
    material: product.material || fallback.material || '',
    downloadableProduct: Boolean(product.downloadable_product ?? fallback.downloadableProduct ?? false),
    licenseKeyRequired: Boolean(product.license_key_required ?? fallback.licenseKeyRequired ?? false),
    downloadLimit: product.download_limit ?? fallback.downloadLimit ?? '',
    warrantyPeriod: product.warranty_period || fallback.warrantyPeriod || '',
    warrantyPeriodUnit: product.warranty_period_unit || fallback.warrantyPeriodUnit || '',
    shelfLife: product.shelf_life || fallback.shelfLife || '',
    shelfLifeUnit: product.shelf_life_unit || fallback.shelfLifeUnit || '',
    launchDate: product.launch_date || fallback.launchDate || '',
    endOfLifeDate: product.end_of_life_date || fallback.endOfLifeDate || '',
    productTags: toCommaString(product.product_tags, fallback.productTags || ''),
    variantAttributes: toCommaString(product.variant_attributes, fallback.variantAttributes || ''),
    notes: product.notes || fallback.notes || '',
    currency: product.pricing?.currency || product.currency || fallback.currency || '',
    countryOfOrigin: product.country_of_origin || fallback.countryOfOrigin || '',
    statusValue: product.status || fallback.statusValue || (product.is_active === false ? 'inactive' : 'active'),
    status: product.is_active === false ? 'inactive' : 'active',
    createdAt: product.created_at || product.createdAt || fallback.createdAt || '',
    updatedAt: product.updated_at || product.updatedAt || fallback.updatedAt || '',
    description: product.description || fallback.description || '',
    // Stored as "/files/{id}" (or a bare id) - resolve to a full URL for <img src>.
    coverImage: getFileUrl(product.cover_image) || fallback.coverImage || '',
    images: (product.images || fallback.images || []).map((image) => getFileUrl(image)).filter(Boolean),
    videoUrl: product.product_video || fallback.videoUrl || '',
    catalogBrochure: product.product_catalog_brochure || fallback.catalogBrochure || '',
    productManual: product.product_manual || fallback.productManual || '',
    productDatasheet: product.product_datasheet || fallback.productDatasheet || '',
    complianceCertificate: product.compliance_certificate || fallback.complianceCertificate || '',
    warrantyDocument: product.warranty_document || fallback.warrantyDocument || '',
    downloadFile: product.download_file || fallback.downloadFile || '',
    totalStock: product.total_stock ?? fallback.totalStock ?? 0,
    // Must be read back as stored: the edit form defaults to ON, so leaving it out silently re-enabled tracking.
    inventoryTracking: Boolean(product.inventory_tracking ?? fallback.inventoryTracking ?? true),
    batchTracking: Boolean(product.batch_tracking ?? fallback.batchTracking ?? false),
    serialNumberTracking: Boolean(product.serial_number_tracking ?? fallback.serialNumberTracking ?? false),
    // Every save sends these too, so each one not read back here is silently reset by an unrelated edit.
    expiryTracking: Boolean(product.expiry_tracking ?? fallback.expiryTracking ?? false),
    openingStock: product.opening_stock ?? fallback.openingStock ?? '',
    minimumStockLevel: product.minimum_stock_level ?? fallback.minimumStockLevel ?? '',
    maximumStockLevel: product.maximum_stock_level ?? fallback.maximumStockLevel ?? '',
    reorderLevel: product.reorder_level ?? fallback.reorderLevel ?? '',
    reorderQuantity: product.reorder_quantity ?? fallback.reorderQuantity ?? '',
    binShelfLocation: product.bin_shelf_location ?? fallback.binShelfLocation ?? '',
    variants: sourceVariants.map(normalizeProductVariant),
    hasVariants: product.has_variants ?? (sourceVariants.length > 0),
  }
}

export function priceRange(variants) {
  if (!variants?.length) {
    return formatCurrency(0)
  }

  const prices = variants.map((variant) => variant.sellingPrice).filter((price) => price !== '' && price != null).map(Number)
  if (!prices.length) return '—'
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} - ${formatCurrency(max)}`
}

// A product with variants keeps its prices on the variants (the product-level price is 0), so a screen must not show that 0.
// Returns the variants' selling prices, or null when the product has no priced variant.
export function variantSellingPrices(product) {
  const prices = (product?.variants || []).map((variant) => variant.sellingPrice).filter((price) => price !== '' && price != null).map(Number).filter(Number.isFinite)
  return prices.length ? prices : null
}

// What a list shows in its Price column: the plain price, or "From ₹<lowest variant price>" when the variants differ.
export function productPriceLabel(product) {
  const prices = variantSellingPrices(product)
  if (!prices) return formatCurrency(Number(product?.price ?? 0) || 0)
  const min = Math.min(...prices)
  return min === Math.max(...prices) ? formatCurrency(min) : `From ${formatCurrency(min)}`
}

// The number to sort / total by: the lowest variant price for a variant product.
export function productListPrice(product) {
  const prices = variantSellingPrices(product)
  return prices ? Math.min(...prices) : Number(product?.price ?? 0) || 0
}
