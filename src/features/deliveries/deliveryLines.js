// Display values for the "Packages & Products" table of a delivery.
//
// A delivery line may or may not carry SKU / price (the backend is expected to start sending them).
// Anything it lacks is taken from the parent order line (matched by order_item_id) and, for the SKU,
// from the product catalogue - the same source the Order page uses. Unknown stays null (shown as "—").

const num = (value) => {
  if (value == null || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function itemNeedsOrderData(item) {
  return item.unitPrice == null || !item.sku
}

// Same lookup as OrderDetailView.metadataFor: a variant line shows the variant's SKU, a plain line the product's.
function catalogueFor(item, productMeta) {
  const meta = productMeta?.[item.productId]
  if (!meta) return { sku: '', variantName: '' }
  if (item.variantId) {
    const variant = meta.variants?.[item.variantId]
    return { sku: variant?.sku || '', variantName: variant?.size || '' }
  }
  return { sku: meta.sku || '', variantName: '' }
}

function matchOrderLine(item, orderItems) {
  if (!orderItems?.length) return null
  if (item.orderItemId) return orderItems.find((line) => line.id === item.orderItemId) || null
  // Older lines without an order_item_id: only an unambiguous product + variant match is trusted.
  const same = orderItems.filter((line) => line.productId === item.productId && (line.variantId || '') === (item.variantId || ''))
  return same.length === 1 ? same[0] : null
}

// Value before tax, after discount - the order page's rule. For an order line the order's own
// line total is scaled to this delivery's quantity (it is for the full ordered quantity).
function lineTotalFor(item, unitPrice, discountPercent, orderLine) {
  const own = num(item.lineTotal)
  if (own != null) return own
  const quantity = num(item.plannedQuantity) ?? 0
  const orderTotal = num(orderLine?.lineTotal)
  const orderQuantity = num(orderLine?.quantity)
  if (orderTotal != null && orderQuantity > 0) return (orderTotal / orderQuantity) * quantity
  if (unitPrice == null) return null
  return unitPrice * quantity * (1 - Math.min(Math.max(discountPercent ?? 0, 0), 100) / 100)
}

export function buildDisplayItems(items, orderItems, productMeta) {
  return (items || []).map((item) => {
    const orderLine = matchOrderLine(item, orderItems)
    const catalogue = catalogueFor(item, productMeta)
    const unitPrice = num(item.unitPrice) ?? num(orderLine?.unitPrice)
    const discountPercent = num(item.discountPercent) ?? num(orderLine?.discountPercent)
    return {
      ...item,
      sku: item.sku || catalogue.sku || orderLine?.sku || '',
      variantName: item.variantName || catalogue.variantName || '',
      unitPrice,
      discountPercent,
      taxRate: num(item.taxRate) ?? num(orderLine?.taxRate),
      lineTotal: lineTotalFor(item, unitPrice, discountPercent, orderLine),
    }
  })
}

// "x kg" only for a real weight: 0, null and unreadable values are "not set" (a dash), never "0 kg".
export function weightLabel(weightKg) {
  const weight = num(weightKg)
  return weight != null && weight > 0 ? `${weight} kg` : '—'
}

// Payment Status of the delivery. The API's own status wins; without one it is read from the money:
// due > 0 and nothing paid = Pending, due > 0 and something paid = Partially Paid, due 0 and paid = Paid.
export function paymentStatusLabel(apiStatus, amountDue, paidAmount) {
  if (apiStatus) return apiStatus
  const paise = (value) => Math.round((Number(value) || 0) * 100)
  const due = paise(amountDue), paid = paise(paidAmount)
  if (due > 0) return paid > 0 ? 'Partially Paid' : 'Pending'
  return paid > 0 ? 'Paid' : '—'
}
