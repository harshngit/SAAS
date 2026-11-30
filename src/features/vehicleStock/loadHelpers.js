// Pure helpers shared by the Admin Vehicle Loading and Edit Load forms.

// A product's selectable variants (empty when it has none). Backend: products carry `variations`.
export function variantsOf(product) {
  const rows = Array.isArray(product?.variations) ? product.variations : []
  return rows.map((variant) => ({ value: variant.id, label: variant.name || variant.sku || 'Variant' }))
}

export function lineKey(productId, variantId) {
  return `${productId || ''}::${variantId || ''}`
}
