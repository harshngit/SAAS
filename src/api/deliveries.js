import { useAuthStore } from '../store/authStore'
import { apiClient, HEAVY_WRITE_TIMEOUT_MS, TIMEOUT_MESSAGE, isTimeoutError } from './client'

function formatApiError(errorData, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!errorData) {
    return fallbackMessage
  }

  if (typeof errorData === 'string') {
    return errorData
  }

  if (Array.isArray(errorData)) {
    return errorData.map((error) => formatApiError(error)).filter(Boolean).join(', ')
  }

  if (typeof errorData === 'object') {
    if (errorData.msg) {
      const field = Array.isArray(errorData.loc) ? errorData.loc.filter((part) => part !== 'body').join('.') : ''
      return field ? `${field}: ${errorData.msg}` : errorData.msg
    }

    if (errorData.message || errorData.error) {
      return formatApiError(errorData.message || errorData.error)
    }

    return Object.entries(errorData)
      .map(([field, value]) => `${field}: ${formatApiError(value)}`)
      .join(', ')
  }

  return String(errorData)
}

const DAY_END_CLOSED_MESSAGE = 'This day is Approved and Closed. The vehicle load can no longer be changed.'

// POST /deliveries/load-batch answers HTTP 200 and reports a per-delivery failure as results[].ok=false with `detail`.
// For a closed day that `detail` is today the Python repr of a dict, e.g. "{'code': 'DAY_END_CLOSED', 'message': '...'}".
// A structured object ({code, message}) is read directly; a stringified one has its code/message pulled out with a
// tolerant parse (single or double quotes). Never show the raw dict to the user.
// Returns { code, message } - `code` is '' when none could be found, `message` is always plain text.
export function readLoadFailure(detail, fallback = '') {
  if (detail && typeof detail === 'object') {
    const code = typeof detail.code === 'string' ? detail.code : ''
    const text = typeof detail.message === 'string' ? detail.message : ''
    if (code === 'DAY_END_CLOSED') return { code, message: text || DAY_END_CLOSED_MESSAGE }
    return { code, message: text || formatApiError(detail, fallback) }
  }
  const raw = typeof detail === 'string' ? detail.trim() : ''
  if (!raw) return { code: '', message: fallback }
  if (/DAY_END_CLOSED/.test(raw)) {
    const found = raw.match(/['"]message['"]\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/)
    const text = (found && (found[1] ?? found[2]) || '').replace(/\\(['"])/g, '$1').trim()
    return { code: 'DAY_END_CLOSED', message: text || DAY_END_CLOSED_MESSAGE }
  }
  if (/^[{[]/.test(raw)) {
    const found = raw.match(/['"]message['"]\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/)
    const text = (found && (found[1] ?? found[2]) || '').replace(/\\(['"])/g, '$1').trim()
    return { code: '', message: text || fallback }
  }
  return { code: '', message: raw }
}

function formatVehicleLoadError(error) {
  if (isTimeoutError(error)) {
    return { message: TIMEOUT_MESSAGE, status: null }
  }

  if (!error.response) {
    return { message: 'Server did not respond. Please retry or contact support.', status: null }
  }

  const status = error.response.status
  const detail = error.response.data?.detail
  // The backend closes a partner's day once the Day-End is approved: no more loading on that day.
  const parsed = readLoadFailure(detail)
  if (parsed.code === 'DAY_END_CLOSED') {
    return { message: parsed.message, status, code: 'DAY_END_CLOSED' }
  }
  const message = typeof detail === 'string'
    ? parsed.message
    : formatApiError(detail || error.response.data?.message || error.response.data?.error, '')

  return {
    message: message || `Vehicle loading failed (HTTP ${status}). Please try again.`,
    status,
  }
}

function authHeader() {
  const accessToken = useAuthStore.getState().authTokens?.access_token
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
}

// Raw status values GET /deliveries still accepts as a `?status=` query-param filter. NOT for
// display - the UI derives its 6-stage vocabulary in features/deliveries/deliveryStage.js from
// the collapsed public status the API returns (pending covers planned/rejected, accepted covers
// accepted/ready/loaded, returned covers failed).
export const DELIVERY_STATUS_OPTIONS = [
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'pending', label: 'Pending' },
  { value: 'planned', label: 'Planned' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'ready', label: 'Ready' },
  { value: 'loaded', label: 'Loaded' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'partially_delivered', label: 'Partially Delivered' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'returned', label: 'Returned' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
]

function normalizeDeliveryItem(item) {
  if (!item) return item

  return {
    id: item.id,
    orderItemId: item.order_item_id || '',
    productId: item.product_id,
    variantId: item.variant_id,
    productName: item.product_name || item.name || '',
    // Not in the current DeliveryLineOut schema - read defensively so it works if the backend
    // starts returning line pricing / SKU later. Anything still null is filled from the order
    // lookup in the UI (see deliveryLines.js); null means "unknown", never 0.
    sku: item.sku ?? item.product_sku ?? item.variant_sku ?? item.product?.sku ?? '',
    variantName: item.variant_name ?? item.variantName ?? '',
    unitPrice: item.unit_price ?? item.unitPrice ?? null,
    discountPercent: item.discount_percent ?? item.discountPercent ?? null,
    taxRate: item.tax_rate ?? item.taxRate ?? null,
    lineTotal: item.line_total ?? item.lineTotal ?? null,
    plannedQuantity: item.planned_quantity ?? item.quantity ?? 0,
    // `picked_quantity` is only on the newer DeliveryLineOut - absent on the legacy schema,
    // where the UI falls back to planned quantity for the picking step.
    pickedQuantity: item.picked_quantity ?? item.pickedQuantity ?? 0,
    loadedQuantity: item.loaded_quantity ?? 0,
    deliveredQuantity: item.delivered_quantity ?? 0,
    pendingQuantity: item.pending_quantity ?? Math.max((item.planned_quantity ?? item.quantity ?? 0) - (item.delivered_quantity ?? 0), 0),
    remainingQuantity: item.remaining_quantity ?? Math.max((item.planned_quantity ?? item.quantity ?? 0) - (item.delivered_quantity ?? 0), 0),
    remainingLoadQuantity:
      item.remaining_load_quantity
      ?? item.remaining_to_load
      ?? (item.picked_quantity !== undefined || item.pickedQuantity !== undefined
        ? Math.max((item.picked_quantity ?? item.pickedQuantity ?? 0) - (item.loaded_quantity ?? 0), 0)
        : Math.max((item.planned_quantity ?? item.quantity ?? 0) - (item.loaded_quantity ?? 0), 0)),
    uom: item.uom || '',
    warehouseAvailable: item.warehouse_available ?? item.warehouseAvailable ?? null,
    weightKg: item.weight_kg ?? item.weightKg ?? null,
    batchNumber: item.batch_number || '',
    expiryDate: item.expiry_date || null,
    serialNumbers: Array.isArray(item.serial_numbers) ? item.serial_numbers : [],
  }
}

function normalizeDelivery(delivery) {
  if (!delivery) return delivery

  return {
    id: delivery.id,
    deliveryNumber: delivery.delivery_number || delivery.deliveryNumber || delivery.id,
    orderId: delivery.order_id || '',
    orderNumber: delivery.order_number || delivery.order?.order_number || '',
    orderStatus: delivery.order_status || delivery.order?.status || '',
    orderTotal: delivery.order_total ?? delivery.order?.total ?? 0,
    fulfilmentStatus: delivery.fulfilment_status || delivery.order?.fulfilment_status || '',
    pickingStatus: delivery.picking_status || 'not_started',
    order: delivery.order
      ? {
          id: delivery.order.id,
          orderNumber: delivery.order.order_number || '',
          status: delivery.order.status || '',
          fulfilmentStatus: delivery.order.fulfilment_status || '',
          total: delivery.order.total ?? 0,
        }
      : null,
    customerId: delivery.customer_id || delivery.customer?.id || '',
    customerName: delivery.customer?.name || delivery.customer_name || '',
    customerBusinessName: delivery.customer?.business_name || '',
    customerPhone: delivery.customer?.phone || delivery.customer_phone || '',
    customerEmail: delivery.customer?.email || delivery.customer_email || '',
    customerDeliveryAddress: delivery.customer?.delivery_address || delivery.delivery_address || '',
    status: delivery.status || 'planned',
    // NEW contract only: the exact lifecycle stage (planned | accepted | picking | ready |
    // loaded | in_transit | ...). Empty string on the legacy schema -> deliveryStage.js
    // derives the stage from status + picking_status + dispatched_at instead.
    internalStatus: delivery.internal_status || delivery.internalStatus || '',
    // NEW contract only: server-authored event log from GET /deliveries/by-id/{id}. The list
    // endpoint and the legacy schema return nothing here - the UI shows no timeline rather
    // than fabricating one.
    timeline: Array.isArray(delivery.timeline) ? delivery.timeline : [],
    deliveryPartnerId: delivery.delivery_partner_id || delivery.delivery_partner?.id || '',
    deliveryPartnerName: delivery.delivery_partner?.name || '',
    deliveryPartnerPhone: delivery.delivery_partner?.phone || delivery.delivery_partner_phone || '',
    deliveryPartnerEmail: delivery.delivery_partner?.email || delivery.delivery_partner_email || '',
    deliveryPartnerEmployeeId: delivery.delivery_partner?.employee_id || delivery.delivery_partner_employee_id || '',
    vehicleId: delivery.vehicle_id || delivery.vehicle?.id || '',
    vehicleNumber: delivery.vehicle?.vehicle_number || '',
    vehicleType: delivery.vehicle?.vehicle_type || '',
    vehicleCapacityKg: delivery.vehicle?.capacity_kg ?? null,
    warehouseId: delivery.warehouse_id || delivery.warehouse?.id || '',
    warehouse: delivery.warehouse ? { id: delivery.warehouse.id, name: delivery.warehouse.name || '' } : null,
    warehouseName: delivery.warehouse?.name || '',
    scheduledDate: delivery.scheduled_date,
    deliveryAddress: delivery.delivery_address || '',
    dispatchedAt: delivery.dispatched_at || null,
    dispatchedById: delivery.dispatched_by_id || '',
    confirmedAt: delivery.confirmed_at || null,
    failureReason: delivery.failure_reason || '',
    receiverName: delivery.receiver_name || '',
    notes: delivery.notes || '',
    items: (delivery.items || []).map(normalizeDeliveryItem),
    plannedTotal: delivery.planned_total ?? 0,
    loadedTotal: delivery.loaded_total ?? 0,
    deliveredTotal: delivery.delivered_total ?? 0,
    amountDue: delivery.amount_due ?? 0,
    // Not sent by the backend today - read defensively; the UI derives the status from the amounts when empty.
    paymentStatus: delivery.payment_status ?? delivery.paymentStatus ?? '',
    previousPendingBalance: delivery.previous_pending_balance ?? delivery.customer?.previous_pending_balance ?? null,
    pod: delivery.pod || null,
    createdAt: delivery.created_at,
    updatedAt: delivery.updated_at,
  }
}

// Lightweight, non-admin-safe partner list for "assign delivery partner" dropdowns -
// GET /users is admin-only and 403s for other staff roles, which is why this exists
// instead of reusing listUsers() + a client-side role filter.
export async function listDeliveryPartners() {
  try {
    const { data } = await apiClient.get('/deliveries/partners', {
      headers: authHeader(),
    })

    return { success: true, partners: Array.isArray(data) ? data : [] }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load delivery partners. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function listDeliveries(params = {}) {
  try {
    const queryParams = { page_size: params.page_size || 100 }
    if (params.page !== undefined) queryParams.page = params.page
    if (params.status) queryParams.status = params.status
    if (params.search) queryParams.search = params.search
    if (params.order_id) queryParams.order_id = params.order_id
    if (params.delivery_partner_id) queryParams.delivery_partner_id = params.delivery_partner_id
    if (params.open_only !== undefined) queryParams.open_only = params.open_only
    if (params.picking_status) queryParams.picking_status = params.picking_status
    if (params.internal_status) queryParams.internal_status = params.internal_status

    const { data } = await apiClient.get('/deliveries', {
      headers: authHeader(),
      params: queryParams,
    })

    const rows = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
    return { success: true, deliveries: rows.map(normalizeDelivery), total: data?.total ?? rows.length }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load deliveries. Please try again.',
    )

    return { success: false, error: message }
  }
}

// GET /deliveries/summary - one org-wide (or filtered) status breakdown call, replacing the old
// pattern of N separate page_size=1 listDeliveries() calls just to read back each total.
export async function getDeliverySummary(params = {}) {
  try {
    const queryParams = {}
    if (params.delivery_partner_id) queryParams.delivery_partner_id = params.delivery_partner_id
    if (params.order_id) queryParams.order_id = params.order_id
    if (params.search) queryParams.search = params.search

    const { data } = await apiClient.get('/deliveries/summary', {
      headers: authHeader(),
      params: queryParams,
    })

    return {
      success: true,
      total: data?.total ?? 0,
      byStatus: data?.by_status || {},
      byInternalStatus: data?.by_internal_status || {},
    }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load delivery summary. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function getDelivery(deliveryId) {
  try {
    const { data } = await apiClient.get(`/deliveries/by-id/${deliveryId}`, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load delivery details. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function planDelivery(payload) {
  try {
    const requestBody = {
      order_id: payload.orderId || payload.order_id,
    }

    if (payload.deliveryPartnerId || payload.delivery_partner_id) requestBody.delivery_partner_id = payload.deliveryPartnerId || payload.delivery_partner_id
    if (payload.vehicleId || payload.vehicle_id) requestBody.vehicle_id = payload.vehicleId || payload.vehicle_id
    if (payload.warehouseId || payload.warehouse_id) requestBody.warehouse_id = payload.warehouseId || payload.warehouse_id
    if (payload.scheduledDate || payload.scheduled_date) requestBody.scheduled_date = payload.scheduledDate || payload.scheduled_date
    if (payload.deliveryAddress || payload.delivery_address) requestBody.delivery_address = payload.deliveryAddress || payload.delivery_address
    if (payload.notes) requestBody.notes = payload.notes

    const items = payload.items || []
    if (items.length) {
      requestBody.items = items.map((item) => ({
        order_item_id: item.orderItemId || item.order_item_id,
        planned_quantity: Number(item.plannedQuantity ?? item.planned_quantity) || 0,
      }))
    }

    const { data } = await apiClient.post('/deliveries', requestBody, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to plan delivery. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function updateDeliveryPlan(deliveryId, payload) {
  try {
    const requestBody = {}

    if (payload.deliveryPartnerId || payload.delivery_partner_id) requestBody.delivery_partner_id = payload.deliveryPartnerId || payload.delivery_partner_id
    if (payload.vehicleId || payload.vehicle_id) requestBody.vehicle_id = payload.vehicleId || payload.vehicle_id
    if (payload.scheduledDate || payload.scheduled_date) requestBody.scheduled_date = payload.scheduledDate || payload.scheduled_date
    if (payload.deliveryAddress || payload.delivery_address) requestBody.delivery_address = payload.deliveryAddress || payload.delivery_address
    if (payload.notes !== undefined) requestBody.notes = payload.notes
    if (payload.status) requestBody.status = payload.status

    const { data } = await apiClient.patch(`/deliveries/by-id/${deliveryId}`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to update delivery. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function dispatchDelivery(deliveryId) {
  return updateDeliveryPlan(deliveryId, { status: 'in_transit' })
}

export async function loadDeliveryOntoVehicle(deliveryId) {
  try {
    const { data } = await apiClient.post(`/deliveries/${deliveryId}/load`, {}, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const { message, status, code } = formatVehicleLoadError(error)

    return { success: false, error: message, status, code, deliveryId }
  }
}

export async function loadDeliveriesBatch(deliveryIds) {
  try {
    const { data } = await apiClient.post('/deliveries/load-batch', { delivery_ids: deliveryIds }, {
      headers: authHeader(),
      timeout: HEAVY_WRITE_TIMEOUT_MS,
    })

    return { success: true, data }
  } catch (error) {
    const { message, status, code } = formatVehicleLoadError(error)
    return { success: false, error: message, status, code, deliveryIds }
  }
}

export async function acceptDelivery(deliveryId) {
  try {
    const { data } = await apiClient.post(`/deliveries/${deliveryId}/accept`, {}, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to accept this delivery. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function rejectDelivery(deliveryId, reason) {
  try {
    const requestBody = {}
    if (reason && reason.trim()) requestBody.reason = reason.trim()

    const { data } = await apiClient.post(`/deliveries/${deliveryId}/reject`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to reject this delivery. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function pickDeliveryItems(deliveryId, items) {
  try {
    const requestBody = {
      items: (items || []).map((item) => ({
        delivery_item_id: item.deliveryItemId || item.delivery_item_id,
        picked_quantity: Number(item.pickedQuantity ?? item.picked_quantity) || 0,
      })),
    }

    const { data } = await apiClient.post(`/deliveries/${deliveryId}/pick`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to record picked items. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function markDeliveryReady(deliveryId) {
  try {
    const { data } = await apiClient.post(`/deliveries/${deliveryId}/ready`, {}, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const { message, status, code } = formatVehicleLoadError(error)

    return { success: false, error: message, status, code, deliveryId }
  }
}

export async function reassignDelivery(deliveryId, payload) {
  return updateDeliveryPlan(deliveryId, {
    deliveryPartnerId: payload.deliveryPartnerId,
    vehicleId: payload.vehicleId,
    scheduledDate: payload.scheduledDate,
    status: 'planned',
  })
}

export async function confirmDelivery(deliveryId, payload) {
  try {
    const requestBody = {
      failed: Boolean(payload.failed),
    }

    if (!payload.failed) {
      requestBody.items = (payload.items || []).map((item) => ({
        delivery_item_id: item.deliveryItemId || item.delivery_item_id,
        delivered_quantity: Number(item.deliveredQuantity ?? item.delivered_quantity) || 0,
      }))
    }

    if (payload.podPhotoFileIds?.length) requestBody.pod_photo_file_ids = payload.podPhotoFileIds
    if (payload.signatureFileId) requestBody.signature_file_id = payload.signatureFileId
    if (payload.notes) requestBody.notes = payload.notes
    const receiverName = payload.receiverName ?? payload.receiver_name
    if (!payload.failed && receiverName && String(receiverName).trim()) {
      requestBody.receiver_name = String(receiverName).trim()
    }
    if (payload.failed && payload.failureReason) requestBody.failure_reason = payload.failureReason

    const { data } = await apiClient.post(`/deliveries/${deliveryId}/confirm`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, delivery: normalizeDelivery(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to confirm delivery. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function downloadDeliveryChallan(deliveryId) {
  try {
    const response = await apiClient.get(`/deliveries/${deliveryId}/challan/pdf`, {
      headers: authHeader(),
      responseType: 'blob',
    })

    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = `delivery-challan-${deliveryId}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)

    return { success: true }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to download delivery challan. Please try again.',
    )

    return { success: false, error: message }
  }
}

// Order-shaped convenience list for a delivery partner's "what's on my plate today" view.
// GET /deliveries/assigned intentionally returns OrderOut[] (NOT DeliveryOut[]) - it is the
// driver's order-level worklist, kept distinct from the delivery lifecycle endpoints.
function normalizeAssignedOrder(order) {
  if (!order) return order

  return {
    id: order.id,
    orderNumber: order.order_number || order.id,
    customerName: order.customer?.name || order.customer_name || '',
    fulfilmentStatus: order.fulfilment_status || 'not_started',
    deliveryDate: order.delivery_date,
    total: order.total ?? 0,
  }
}

export async function getAssignedDeliveries() {
  try {
    const { data } = await apiClient.get('/deliveries/assigned', {
      headers: authHeader(),
      params: { page_size: 100 },
    })

    const rows = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
    return { success: true, orders: rows.map(normalizeAssignedOrder), total: data?.total ?? rows.length }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load your assigned deliveries. Please try again.',
    )

    return { success: false, error: message }
  }
}

// Legacy order-keyed status route - kept for the simplified "just mark it delivered" case.
export async function updateDeliveryStatusLegacy(orderId, status, reason) {
  try {
    const { data } = await apiClient.patch(`/deliveries/${orderId}/status`, { status, reason: reason || undefined }, {
      headers: authHeader(),
    })

    return { success: true, result: data }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to update delivery status. Please try again.',
    )

    return { success: false, error: message }
  }
}
