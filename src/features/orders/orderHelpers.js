import { CheckCircle2, Clock, FileText, PackageCheck, PackageSearch, ShoppingCart, Sparkles, Truck, XCircle } from 'lucide-react'

// =============================================================================
// Order module helpers
// -----------------------------------------------------------------------------
// The two things the UI must keep SEPARATE:
//   Order status   - business state: Draft / Confirmed / Completed / Cancelled
//   Delivery status - operational step: Not Planned / Assigned / Loaded / ...
// `order.status` is normalized to exactly draft|confirmed|completed|cancelled at the API
// boundary (api/orders.js normalizeOrder) - every helper below assumes only those values.
// =============================================================================

export const ORDER_STATUS_LABEL = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const ORDER_STATUS_VARIANT = {
  draft: 'neutral',
  confirmed: 'primary',
  completed: 'success',
  cancelled: 'danger',
}

export function formatOrderStatus(status) {
  return ORDER_STATUS_LABEL[status] || String(status || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

// -----------------------------------------------------------------------------
// Payment status - paid / partial / pending / pending_reconciliation. A THIRD axis, kept separate from
// Order status and Delivery status (backend contract §11). `order.paymentStatus`
// is set from the API `payment_status` field (api/orders.js normalizeOrder);
// backend `paid_amount` / `remaining_amount` are the source of truth for figures.
// -----------------------------------------------------------------------------
export const PAYMENT_STATUS_LABEL = {
  paid: 'Paid',
  partial: 'Partial',
  pending: 'Pending',
  pending_reconciliation: 'Awaiting Approval',
}

export const PAYMENT_STATUS_VARIANT = {
  paid: 'success',
  partial: 'warning',
  pending: 'danger',
  pending_reconciliation: 'info',
}

export function formatPaymentStatus(status) {
  return PAYMENT_STATUS_LABEL[status] || ''
}

// Pre-submit only: the Create-Order preview has no backend response yet, so it derives the
// status it is about to send from the amount typed vs the order total. Once the order exists,
// the UI always reads `order.paymentStatus` from the backend instead of recomputing.
export function derivePaymentStatus(orderTotal, paidAmount) {
  // Compared to the paisa (2 decimals), not to the rupee - an order of 100.40 with 100.00 paid is partial.
  const toPaise = (value) => Math.round((Number(value) || 0) * 100)
  const total = toPaise(orderTotal)
  const paid = Math.max(0, toPaise(paidAmount))
  if (paid <= 0) return 'pending'
  if (paid >= total) return 'paid'
  return 'partial'
}

// List/filter tabs - canonical statuses only (GET /orders accepts `draft`).
export const ORDER_TABS = [
  { value: 'all', label: 'All', apiStatus: null },
  { value: 'draft', label: 'Draft', apiStatus: 'draft' },
  { value: 'confirmed', label: 'Confirmed', apiStatus: 'confirmed' },
  { value: 'completed', label: 'Completed', apiStatus: 'completed' },
  { value: 'cancelled', label: 'Cancelled', apiStatus: 'cancelled' },
]

// Matches the backend's GET /orders?source= vocabulary (crm_changes17) exactly - a real
// server-side filter now, not inferred client-side from quotationId.
export const ORDER_SOURCE_OPTIONS = [
  { value: 'all', label: 'All Sources' },
  { value: 'direct', label: 'Direct' },
  { value: 'quotation', label: 'From Quotation' },
  { value: 'office', label: 'Office' },
  { value: 'delivery_vehicle', label: 'Delivery Vehicle' },
]

// -----------------------------------------------------------------------------
// Fulfilment method - Takeaway vs Home Delivery. Reuses the existing
// `order.fulfilmentMethod` (normalizeOrder maps `fulfilment_method`); this only
// normalizes the raw value for display, it never changes it.
// -----------------------------------------------------------------------------
const TAKEAWAY_VALUES = ['pickup', 'takeaway', 'self_pickup', 'self-pickup', 'selfpickup', 'store_pickup']

export function isTakeawayOrder(order) {
  const raw = String(order?.fulfilmentMethod || order?.fulfilment_method || order?.deliveryMethod || '').toLowerCase().trim()
  return TAKEAWAY_VALUES.includes(raw)
}

export function getFulfilmentLabel(order) {
  return isTakeawayOrder(order) ? 'Takeaway' : 'Home Delivery'
}

// -----------------------------------------------------------------------------
// Delivery status - derived from method + fulfilment/pickup status + partner.
// This is NEVER an order status.
// -----------------------------------------------------------------------------
const DELIVERY_VARIANT = {
  not_planned: 'neutral',
  pending_assignment: 'warning',
  picking: 'warning',
  assigned: 'info',
  ready_for_pickup: 'warning',
  loaded: 'primary',
  in_transit: 'warning',
  delivered: 'success',
  picked_up: 'success',
  partially_delivered: 'warning',
}

export function getDeliveryStatus(order) {
  if (!order) return { key: 'not_planned', label: '—', variant: 'neutral' }
  const fs = order.fulfilmentStatus || 'not_started'
  const ps = order.pickupStatus || 'not_started'

  if (isTakeawayOrder(order)) {
    if (ps === 'collected') return { key: 'picked_up', label: 'Picked Up', variant: DELIVERY_VARIANT.picked_up }
    if (ps === 'ready') return { key: 'ready_for_pickup', label: 'Ready for Pickup', variant: DELIVERY_VARIANT.ready_for_pickup }
    if (ps === 'picking') return { key: 'picking', label: 'Picking', variant: DELIVERY_VARIANT.picking }
    // A takeaway order needs no delivery. Before the pickup is prepared show "Awaiting
    // Pickup" once the order is confirmed, and "—" while it is still a draft - never
    // "Not Planned" (there is no delivery to plan).
    if (isOrderEffectivelyConfirmed(order)) return { key: 'awaiting_pickup', label: 'Awaiting Pickup', variant: 'warning' }
    return { key: 'not_applicable', label: '—', variant: 'neutral' }
  }

  if (!order.fulfilmentMethod) return { key: 'not_planned', label: '—', variant: 'neutral' }

  if (fs === 'delivered') return { key: 'delivered', label: 'Delivered', variant: DELIVERY_VARIANT.delivered }
  if (fs === 'partially_delivered') return { key: 'partially_delivered', label: 'Partially Delivered', variant: DELIVERY_VARIANT.partially_delivered }
  if (fs === 'in_transit') return { key: 'in_transit', label: 'In Transit', variant: DELIVERY_VARIANT.in_transit }
  if (fs === 'loaded') return { key: 'loaded', label: 'Loaded', variant: DELIVERY_VARIANT.loaded }
  if (order.assignedDeliveryPartnerId) return { key: 'assigned', label: 'Assigned', variant: DELIVERY_VARIANT.assigned }
  // Delivery planned by the backend but no partner yet (e.g. home-delivery order created
  // without a delivery_partner_id) - assign it from the order via Plan Delivery.
  if (fs === 'planned') return { key: 'pending_assignment', label: 'Pending Assignment', variant: DELIVERY_VARIANT.pending_assignment }
  return { key: 'not_planned', label: 'Not Planned', variant: DELIVERY_VARIANT.not_planned }
}

// -----------------------------------------------------------------------------
// Fulfilment progress
// -----------------------------------------------------------------------------
const RESERVED_STATES = ['reserved', 'planned', 'loaded', 'in_transit', 'partially_delivered', 'delivered']

export function isStockReserved(order) {
  return RESERVED_STATES.includes(order?.fulfilmentStatus) || ['picking', 'ready', 'collected'].includes(order?.pickupStatus)
}

// Whether the order has, in practice, moved past confirmation - either its status says so
// OR downstream fulfilment / pickup progress exists (stock reserved, partner assigned,
// picking, loaded, ready, collected...). Backend `/orders/{id}/confirm` reserves stock AND
// flips status together, so any of those implies confirmation happened. The stepper and the
// Confirm action both use THIS (not `order.status` alone) so they can never disagree with
// the "Stock Reserved" node.
export function isOrderEffectivelyConfirmed(order) {
  if (!order) return false
  if (['confirmed', 'completed'].includes(order.status)) return true
  if (isStockReserved(order)) return true
  if (order.assignedDeliveryPartnerId) return true
  if (['picking', 'picked'].includes(order.deliveryPickingStatus)) return true
  return false
}

// Defensive: a genuine backend inconsistency - the order reads `draft` yet downstream
// fulfilment / pickup progress already exists (which only happens after confirm). This is NOT
// legacy-`placed` handling; it just refuses to drive the normal Draft flow (Confirm is
// withheld, a warning banner is shown) rather than hide a real inconsistency.
export function hasOrderStateMismatch(order) {
  return order?.status === 'draft' && isOrderEffectivelyConfirmed(order)
}

// Method-aware business progress stepper shown on Order Detail. First step is
// "Order Confirmed" (confirmation is required, so "Order Placed" is not an operational
// milestone). Home delivery milestones (approved 2026-09-03):
//   Order Confirmed -> Stock Reserved -> Delivery Assigned -> Picking -> Vehicle Loaded
//   -> In Transit -> Delivered
// (no "Accepted" here - that is a Delivery Detail operational step, not an order milestone).
// `order.deliveryPickingStatus` is an OPTIONAL hint ('picking' | 'picked') that lets a
// delivery snapshot pin the stepper precisely at Picking vs Vehicle Loaded; real orders
// without it fall back to deriving both from `fulfilmentStatus`.
export function getOrderProgress(order) {
  if (!order) return []
  // "Order Confirmed" is DONE whenever the order is effectively confirmed - either its status
  // says so or fulfilment has advanced. This guarantees monotonic progress: if "Stock
  // Reserved" is done, "Order Confirmed" is done too (never the reverse).
  const confirmed = isOrderEffectivelyConfirmed(order)
  const reserved = isStockReserved(order)
  const fs = order.fulfilmentStatus
  const ps = order.pickupStatus
  const dps = order.deliveryPickingStatus || null

  const node = (label, done, current) => ({ label, status: done ? 'done' : current ? 'current' : 'pending' })

  if (isTakeawayOrder(order)) {
    return [
      node('Order Confirmed', confirmed, !confirmed),
      node('Stock Reserved', reserved, confirmed && !reserved),
      node('Ready for Pickup', ['ready', 'collected'].includes(ps), ps === 'picking'),
      node('Picked Up', ps === 'collected', ps === 'ready'),
    ]
  }

  const loaded = ['loaded', 'in_transit', 'partially_delivered', 'delivered'].includes(fs)
  const inTransit = ['in_transit', 'partially_delivered', 'delivered'].includes(fs)
  // "Delivered" is DONE only on a full delivery. `partially_delivered` keeps the final step
  // visibly incomplete (it's shown as "current", not "done").
  const delivered = fs === 'delivered'
  const assigned = Boolean(order.assignedDeliveryPartnerId) || ['planned', ...RESERVED_STATES.slice(1)].includes(fs)
  const pickingDone = loaded || dps === 'picked'
  const pickingCurrent = assigned && !pickingDone && (dps ? dps === 'picking' : true)
  const loadedCurrent = assigned && !loaded && dps === 'picked'

  return [
    node('Order Confirmed', confirmed, !confirmed),
    node('Stock Reserved', reserved, confirmed && !reserved),
    node('Delivery Assigned', assigned, reserved && !assigned),
    node('Picking', pickingDone, pickingCurrent),
    node('Vehicle Loaded', loaded, loadedCurrent),
    node('In Transit', inTransit, loaded && !inTransit),
    node('Delivered', delivered, inTransit && !delivered),
  ]
}

// -----------------------------------------------------------------------------
// State-driven actions - the single source for Detail buttons + List row menu.
// `invoices` lets us pick createInvoice vs viewInvoice. Keys:
//   edit confirm cancel planDelivery viewDelivery
//   createInvoice viewInvoice pickupReady confirmPickup duplicate
// (no approve/reject - the finalized flow is Draft -> Confirm -> Confirmed;
//  delivery reassignment lives on the delivery page, not here.)
// -----------------------------------------------------------------------------
// How much of each order line no delivery has planned yet - the backend's own rule
// (app/services/delivery_service.py outstanding_for_order_item): a cancelled delivery counts for nothing; a delivery
// still in flight (planned / accepted / ready / loaded / in transit) holds its PLANNED quantity; a delivery that has
// finished (delivered, partially delivered, rejected, failed, returned) holds only what it actually DELIVERED, so the
// rest of a partial delivery is free to plan again. Returns { [orderItemId]: unplannedQty }.
const FINISHED_DELIVERY_STATUSES = ['delivered', 'partially_delivered', 'rejected', 'failed', 'returned']
export function computeUnplannedByItem(order, deliveries = []) {
  const consumed = {}
  deliveries.forEach((delivery) => {
    const status = String(delivery.internalStatus || delivery.status || '').toLowerCase()
    if (status === 'cancelled' || String(delivery.status || '').toLowerCase() === 'cancelled') return
    const finished = FINISHED_DELIVERY_STATUSES.includes(status) || FINISHED_DELIVERY_STATUSES.includes(String(delivery.status || '').toLowerCase())
    ;(delivery.items || []).forEach((line) => {
      if (!line.orderItemId) return
      consumed[line.orderItemId] = (consumed[line.orderItemId] || 0) + (Number(finished ? line.deliveredQuantity : line.plannedQuantity) || 0)
    })
  })
  return Object.fromEntries((order?.items || []).map((item) => [item.id, Math.max(Math.round(((Number(item.quantity) || 0) - (consumed[item.id] || 0)) * 1000) / 1000, 0)]))
}

// `unplannedQuantity` (total across the order's lines, from computeUnplannedByItem) is optional: when it is known,
// "Plan Delivery" is offered whenever some quantity is still unplanned - also after a first (partial) delivery
// exists. When it is not known (list rows, demo orders) the old rule applies (no partner assigned yet).
export function getOrderActions(order, { invoices = [], unplannedQuantity = null } = {}) {
  if (!order) return []
  const status = order.status
  const hasInvoice = invoices.length > 0
  const invoiceAction = hasInvoice ? 'viewInvoice' : 'createInvoice'
  const isPickup = isTakeawayOrder(order)
  const fs = order.fulfilmentStatus
  const loadedOrBeyond = ['loaded', 'in_transit', 'delivered', 'partially_delivered'].includes(fs)

  // Draft: the finalized flow is Draft -> Confirm -> Confirmed (no approve/reject step).
  // Confirm is withheld only in the defensive case where fulfilment has somehow already
  // advanced on a Draft record (OrderDetail shows a state-mismatch banner instead).
  if (status === 'draft') {
    return isOrderEffectivelyConfirmed(order) ? ['edit', 'cancel'] : ['edit', 'confirm', 'cancel']
  }

  if (status === 'cancelled') return ['duplicate']

  // Confirmed but stock never reserved (e.g. shortage at confirm time). There is no
  // "reserve stock" endpoint - the only sensible action left is to cancel.
  if (status === 'confirmed' && !isStockReserved(order)) return ['cancel']

  if (status === 'completed') {
    return [hasInvoice ? 'viewInvoice' : null, order.deliveryId ? 'viewDelivery' : null, 'duplicate'].filter(Boolean)
  }

  // confirmed
  if (isPickup) {
    const acts = []
    if (order.pickupStatus === 'picking') acts.push('pickupReady')
    else if (order.pickupStatus === 'ready') acts.push('confirmPickup')
    // Stock is reserved (checked above) but pickup prep has not begun - offer the first
    // step so a confirmed takeaway is never a dead end. Uses POST /orders/{id}/pickup/start.
    else if (order.pickupStatus === 'not_started' || !order.pickupStatus) acts.push('pickupStart')
    acts.push(invoiceAction)
    if (order.pickupStatus !== 'collected') acts.push('cancel')
    return acts
  }

  const planKnown = unplannedQuantity !== null && unplannedQuantity !== undefined
  let acts
  if (!order.assignedDeliveryPartnerId && !loadedOrBeyond) {
    acts = ['planDelivery', invoiceAction, 'cancel']
  } else if (loadedOrBeyond) {
    acts = ['viewDelivery', invoiceAction]
  } else {
    // partner assigned, not yet loaded - reassignment happens on the delivery page itself
    acts = ['viewDelivery', invoiceAction, 'cancel']
  }

  if (planKnown) {
    // The quantity left to plan decides, not whether a delivery already exists.
    acts = acts.filter((action) => action !== 'planDelivery')
    if (unplannedQuantity > 0) acts.unshift('planDelivery')
    else if (order.deliveryId && !acts.includes('viewDelivery')) acts.unshift('viewDelivery')
  }
  return acts
}

// -----------------------------------------------------------------------------
// Cancel reasons (spec §25)
// -----------------------------------------------------------------------------
export const CANCEL_REASONS = [
  { value: 'Customer Cancelled', label: 'Customer Cancelled' },
  { value: 'Stock Unavailable', label: 'Stock Unavailable' },
  { value: 'Duplicate Order', label: 'Duplicate Order' },
  { value: 'Pricing Issue', label: 'Pricing Issue' },
  { value: 'Delivery Issue', label: 'Delivery Issue' },
  { value: 'Other', label: 'Other' },
]

// -----------------------------------------------------------------------------
// Order source
// -----------------------------------------------------------------------------
export function orderSourceLabel(order) {
  if (order?.quotationId) {
    return { text: 'Created from Quotation', quotationId: order.quotationId, quotationNumber: order.quotationNumber || null, isQuotation: true }
  }
  return { text: 'Direct Order', quotationId: null, isQuotation: false }
}

// -----------------------------------------------------------------------------
// Compact activity timeline (derived - backend has no order-event feed)
// -----------------------------------------------------------------------------
export function buildOrderTimeline(order, { invoices = [] } = {}) {
  if (!order) return []
  const events = []
  const stamp = order.updatedAt || order.createdAt

  events.push({
    id: 'created',
    icon: ShoppingCart,
    iconClass: 'bg-primary-50 text-primary-700',
    title: order.quotationId ? `Created from Quotation ${order.quotationNumber || ''}`.trim() : 'Order created',
    subtitle: order.orderNumber,
    timestamp: order.createdAt,
  })

  const confirmed = ['confirmed', 'completed'].includes(order.status)
  if (confirmed) {
    events.push({ id: 'confirmed', icon: CheckCircle2, iconClass: 'bg-green-50 text-green-600', title: 'Order confirmed', subtitle: 'Ready for fulfilment', timestamp: order.approvedAt || stamp })
  }
  if (isStockReserved(order)) {
    events.push({ id: 'reserved', icon: PackageCheck, iconClass: 'bg-blue-50 text-blue-600', title: 'Stock reserved', subtitle: 'Inventory held for this order', timestamp: stamp })
  }
  if (!isTakeawayOrder(order)) {
    if (order.assignedDeliveryPartnerId) {
      events.push({ id: 'assigned', icon: Truck, iconClass: 'bg-indigo-50 text-indigo-600', title: `Delivery assigned${order.assignedDeliveryPartnerName ? ` to ${order.assignedDeliveryPartnerName}` : ''}`, subtitle: order.deliveryNumber || 'Delivery planned', timestamp: stamp })
    }
    if (['picking', 'picked'].includes(order.deliveryPickingStatus) || ['loaded', 'in_transit', 'partially_delivered', 'delivered'].includes(order.fulfilmentStatus)) {
      events.push({ id: 'picking', icon: PackageSearch, iconClass: 'bg-amber-50 text-amber-600', title: 'Picking started', subtitle: 'Items being picked for dispatch', timestamp: stamp })
    }
    if (['loaded', 'in_transit', 'partially_delivered', 'delivered'].includes(order.fulfilmentStatus)) {
      events.push({ id: 'loaded', icon: PackageCheck, iconClass: 'bg-amber-50 text-amber-600', title: 'Vehicle loaded', subtitle: 'Stock loaded for dispatch', timestamp: stamp })
    }
    if (['in_transit', 'partially_delivered', 'delivered'].includes(order.fulfilmentStatus)) {
      events.push({ id: 'transit', icon: Truck, iconClass: 'bg-amber-50 text-amber-600', title: 'In transit', subtitle: 'Out for delivery', timestamp: stamp })
    }
    if (['delivered', 'partially_delivered'].includes(order.fulfilmentStatus)) {
      events.push({ id: 'delivered', icon: CheckCircle2, iconClass: 'bg-green-50 text-green-600', title: order.fulfilmentStatus === 'partially_delivered' ? 'Partially delivered' : 'Delivered', subtitle: 'Goods reached the customer', timestamp: stamp })
    }
  } else if (order.pickupStatus === 'ready') {
    events.push({ id: 'ready', icon: PackageCheck, iconClass: 'bg-amber-50 text-amber-600', title: 'Ready for pickup', subtitle: 'Awaiting collection', timestamp: stamp })
  } else if (order.pickupStatus === 'collected') {
    events.push({ id: 'picked', icon: CheckCircle2, iconClass: 'bg-green-50 text-green-600', title: 'Picked up', subtitle: order.collectedBy ? `Collected by ${order.collectedBy}` : 'Order collected', timestamp: order.collectedAt || stamp })
  }

  if (invoices.length > 0) {
    const invoice = invoices[0]
    events.push({
      id: 'invoice',
      icon: FileText,
      iconClass: 'bg-green-50 text-green-600',
      title: 'Invoice created',
      subtitle: invoice.invoiceNumber || 'Receivable raised',
      // The invoice's own date when the backend provides one - never invented on the frontend.
      timestamp: invoice.invoiceDate || invoice.createdAt || stamp,
    })
  }
  if (order.status === 'completed') {
    events.push({ id: 'completed', icon: Sparkles, iconClass: 'bg-green-50 text-green-600', title: 'Order completed', subtitle: 'Fulfilment and billing done', timestamp: stamp })
  }
  if (order.status === 'cancelled') {
    events.push({
      id: 'cancelled',
      icon: XCircle,
      iconClass: 'bg-red-50 text-red-600',
      title: 'Order cancelled',
      subtitle: order.rejectReason || 'No reason recorded',
      timestamp: stamp,
    })
  }

  return events.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
}

export { Clock }
