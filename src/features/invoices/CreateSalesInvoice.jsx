import NumericInput from '../../components/ui/NumericInput'
import WholeNumberInput from '../../components/ui/WholeNumberInput'
import { invalidWholeNumberMessage } from '../../components/ui/wholeNumberRegistry'
import { money, preTaxValue, productTaxInclusive, taxLines } from '../../utils/gstCalc'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, FileCheck2, Plus, Trash2, Upload } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import { useToast } from '../../components/ui/toastContext'
import { createInvoice, invoiceOrder, listInvoices } from '../../api/invoices'
import { INVOICE_DEMO_ENABLED } from './invoiceDemoData'
import { listCustomers } from '../../api/customers'
import { getDelivery, listDeliveries } from '../../api/deliveries'
import { listOrders, getOrder } from '../../api/orders'
import { ORDER_STATUS_VARIANT, formatOrderStatus, getDeliveryStatus } from '../orders/orderHelpers'
import { listProducts } from '../../api/products'
import { loadSummaryRows } from '../../utils/listSummary'
import LoadErrorNotice from '../../components/ui/LoadErrorNotice'
import { productVariants, selectedProductValues, validateVariantItems } from '../../utils/productVariants'
import { listWarehouses } from '../../api/warehouses'
import { formatCurrency, formatCurrencyExact } from '../../utils/format'
import { getPaymentMethodFlags, sanitizePaymentDetails } from '../payments/paymentMethodUtils'

function formatOrderDate(value) {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy')
  } catch {
    return value
  }
}

const paymentTypeOptions = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'cod', label: 'Cash on Delivery' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'credit', label: 'Credit' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'debit_card', label: 'Debit Card' },
  { value: 'google_pay', label: 'Google Pay' },
  { value: 'phonepe', label: 'PhonePe' },
  { value: 'paytm', label: 'Paytm' },
  { value: 'neft/rtgs/imps', label: 'Bank Transfer (NEFT/RTGS/IMPS)' },
  { value: 'credit_account', label: 'Credit Account' },
]

function emptyItem() {
  return { productId: '', variantId: '', quantity: 1, unitPrice: '', discount: 0, taxRate: 0, batchNumber: '', serialNumbers: [] }
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

// Order-based invoicing bills what the order already has (rates/discounts/tax snapshotted
// server-side) - no manual item entry, just a summary + confirm. Invoice quantity is always
// the actual delivered quantity, never the ordered quantity.
const billableDeliveryStatuses = ['delivered', 'partially_delivered']

// From Sales Order card: say why an order can't be invoiced yet instead of a bare "Not Available".
function ineligibleOrderReason(order) {
  if (order.fulfilmentMethod === 'pickup') return 'Awaiting Pickup'
  if (!billableDeliveryStatuses.includes(order.fulfilmentStatus)) return 'Not Delivered'
  return 'No Delivered Quantity'
}

const invoiceErrorHints = [
  { match: 'no delivered quantity', hint: 'This order has no delivered quantity to invoice yet.' },
  { match: 'pending delivery quantity', hint: 'Complete the pending delivery before creating the final invoice.' },
  { match: 'bills per delivery', hint: 'Select a delivery to invoice, then try again.' },
]

function friendlyInvoiceError(message) {
  const lower = (message || '').toLowerCase()
  // The backend's 409 ("already invoiced as a whole ... would bill the same goods twice") is shown exactly as sent.
  if (lower.includes('already invoiced as a whole')) return message
  const hint = invoiceErrorHints.find((entry) => lower.includes(entry.match))
  return hint ? hint.hint : message
}

function OrderInvoicePanel({ orderId }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [order, setOrder] = useState(null)
  const [allDeliveries, setAllDeliveries] = useState([])
  const [invoices, setInvoices] = useState([])
  const [wholeOrderInvoice, setWholeOrderInvoice] = useState(null)
  const [selectedDeliveryId, setSelectedDeliveryId] = useState('')
  const [previewDelivery, setPreviewDelivery] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [duplicateInvoice, setDuplicateInvoice] = useState(null)

  const loadData = () => {
    setIsLoading(true)

    return Promise.all([
      getOrder(orderId),
      listDeliveries({ order_id: orderId }),
      listInvoices({ order_id: orderId }),
    ]).then(([orderResult, deliveriesResult, invoicesResult]) => {
      if (!orderResult.success) {
        setLoadError(orderResult.error)
        setIsLoading(false)
        return
      }

      setOrder(orderResult.order)

      const invoiceList = invoicesResult.success ? invoicesResult.invoices : []
      setInvoices(invoiceList)
      const wholeOrder = invoiceList.find((invoice) => !invoice.deliveryId) || null
      setWholeOrderInvoice(wholeOrder)

      const invoicedDeliveryIds = new Set(invoiceList.map((invoice) => invoice.deliveryId).filter(Boolean))
      const deliveries = deliveriesResult.success ? deliveriesResult.deliveries : []
      setAllDeliveries(deliveries)

      // Per-delivery invoicing is always available now (fixed ERP behavior, not an org setting) -
      // pre-select the one billable delivery when there's exactly one, same as before.
      const billable = deliveries.filter(
        (delivery) => billableDeliveryStatuses.includes(delivery.status) && !invoicedDeliveryIds.has(delivery.id),
      )
      if (billable.length === 1) setSelectedDeliveryId(billable[0].id)

      setIsLoading(false)
    })
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId])

  useEffect(() => {
    if (!selectedDeliveryId) {
      setPreviewDelivery(null)
      return
    }

    let isMounted = true

    getDelivery(selectedDeliveryId).then((result) => {
      if (!isMounted) return
      setPreviewDelivery(result.success ? result.delivery : null)
    })

    return () => {
      isMounted = false
    }
  }, [selectedDeliveryId])

  // Preview must reflect what actually gets invoiced - the delivered quantity on the selected
  // delivery, or across the whole order when no delivery is selected (whole-order invoicing) -
  // never the ordered quantity. Rate/tax still come from the order line since delivery lines
  // don't carry pricing.
  // The order lines are saved before tax (line_total = value before tax, also for tax-inclusive products),
  // so the value of what is being invoiced is (line_total / ordered qty) x delivered qty. The backend
  // bills each delivery its share of the order-level discount (before tax) and charges GST on what is
  // left - mirrored here (utils/gstCalc.js) so the preview is the amount the invoice will carry.
  const previewItems = useMemo(() => {
    if (!order) return []
    const unitValueOf = (orderItem) => (Number(orderItem.lineTotal) || 0) / (Number(orderItem.orderedQuantity) || Number(orderItem.quantity) || 1)
    if (!previewDelivery) {
      return order.items
        .filter((item) => (item.deliveredQuantity || 0) > 0)
        .map((item) => ({ ...item, deliveredQuantity: item.deliveredQuantity || 0, unitValue: unitValueOf(item) }))
    }

    return previewDelivery.items
      .filter((deliveryItem) => (deliveryItem.deliveredQuantity || 0) > 0)
      .map((deliveryItem) => {
        const orderItem = order.items.find((item) => item.id === deliveryItem.orderItemId) || {}
        return {
          id: deliveryItem.id,
          productName: deliveryItem.productName || orderItem.productName,
          deliveredQuantity: deliveryItem.deliveredQuantity || 0,
          unitPrice: orderItem.unitPrice || 0,
          discount: orderItem.discount || 0,
          taxRate: orderItem.taxRate || 0,
          unitValue: unitValueOf(orderItem),
        }
      })
  }, [order, previewDelivery])

  const previewValues = previewItems.map((item) => money((item.unitValue || 0) * (item.deliveredQuantity || 0)))
  const orderValueBase = (order?.items || []).reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0)
  const previewValueSum = previewValues.reduce((sum, value) => sum + value, 0)
  const previewDiscount = orderValueBase > 0 ? money(((Number(order?.discount) || 0) * previewValueSum) / orderValueBase) : 0
  const previewResult = taxLines(
    previewItems.map((item, index) => ({ value: previewValues[index], rate: item.taxRate })),
    previewDiscount,
  )
  const previewLineAmounts = previewResult.rows.map((row) => ({ subtotal: row.value, tax: row.tax, total: row.taxable + row.tax }))
  const previewTotal = previewResult.total

  const invoicedByDeliveryId = useMemo(() => {
    const map = {}
    invoices.forEach((invoice) => {
      if (invoice.deliveryId) map[invoice.deliveryId] = invoice
    })
    return map
  }, [invoices])

  const billableUninvoicedDeliveries = allDeliveries.filter(
    (delivery) => billableDeliveryStatuses.includes(delivery.status) && !invoicedByDeliveryId[delivery.id],
  )

  const isPickupOrder = order?.fulfilmentMethod === 'pickup'

  const handleIssue = async () => {
    setIsSubmitting(true)
    setSubmitError('')
    setDuplicateInvoice(null)

    // A picked delivery bills that delivery's quantities; no selection bills the whole
    // remaining order (only reachable once it's fully delivered - see canInvoiceWholeOrder).
    const result = await invoiceOrder(orderId, !isPickupOrder ? selectedDeliveryId || undefined : undefined)

    if (!result.success) {
      if (result.duplicateRef) {
        let invoiceId = result.duplicateRef.id
        let invoiceNumber = result.duplicateRef.invoiceNumber

        if (!invoiceId) {
          const lookup = await listInvoices({ order_id: orderId })
          const match = lookup.success
            ? lookup.invoices.find((invoice) => invoice.invoiceNumber === invoiceNumber || invoice.id === invoiceId)
            : null
          invoiceId = match?.id
          invoiceNumber = match?.invoiceNumber || invoiceNumber
        }

        if (invoiceId) setDuplicateInvoice({ id: invoiceId, invoiceNumber })
      }

      setSubmitError(friendlyInvoiceError(result.error))
      setIsSubmitting(false)
      return
    }

    showToast({ title: 'Invoice created successfully', message: `${result.invoice.invoiceNumber} created from ${order?.orderNumber}.` })
    navigate(`/admin/invoices/${result.invoice.id}`)
  }

  if (isLoading) {
    return <LoadingSpinner variant="form" sidebar fields={4} sections={2} label="Loading order..." />
  }

  if (loadError || !order) {
    return <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError || 'Order not found.'}</div>
  }

  // Pickup orders never go through the delivery pipeline at all - no delivery records ever
  // exist for them, so the delivery-selection logic below must not apply. They always bill the
  // whole order directly, gated only on whether the pickup has actually been collected (which is
  // when delivered_quantity gets set on the order items).
  const hasDeliveredQuantity = order.items.some((item) => (item.deliveredQuantity || 0) > 0)
  const orderFullyDelivered = order.fulfilmentStatus === 'delivered'
  // Both invoicing shapes are always available now (Fixed Backend Behavior: a delivery_id bills
  // that delivery, no delivery_id bills the whole remaining order once fully delivered) - not a
  // single org-wide mode, so both can be offered together whenever they're each eligible.
  const canInvoiceWholeOrder = !isPickupOrder && orderFullyDelivered && !wholeOrderInvoice
  const needsDeliveryChoice = !isPickupOrder && billableUninvoicedDeliveries.length > 1 && !canInvoiceWholeOrder
  const noBillableDelivery = !isPickupOrder && billableUninvoicedDeliveries.length === 0 && !canInvoiceWholeOrder && !wholeOrderInvoice
  const pickupNotCollected = isPickupOrder && !hasDeliveredQuantity && !wholeOrderInvoice

  // Already-invoiced states short-circuit the whole panel - never let the user attempt a duplicate.
  if (wholeOrderInvoice) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-primary-100 bg-primary-50/60 px-4 py-3 text-sm text-primary-800">
          Invoice already exists for this order.
        </div>
        <Button type="button" className="w-full" onClick={() => navigate(`/admin/invoices/${wholeOrderInvoice.id}`)}>
          <FileCheck2 className="size-4" aria-hidden="true" />
          View Invoice {wholeOrderInvoice.invoiceNumber}
        </Button>
      </div>
    )
  }

  if (pickupNotCollected) {
    return (
      <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
        This order has not been collected yet. Complete the pickup before creating an invoice.
      </div>
    )
  }

  if (noBillableDelivery) {
    return (
      <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
        This order has no delivered quantity to invoice yet.
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
        <p className="text-sm font-semibold text-neutral-900">Invoicing Order {order.orderNumber}</p>
        <p className="mt-1 text-sm text-neutral-500">Customer: {order.customerName}</p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-neutral-100">
          <table className="w-full min-w-2xl text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                <th className="px-3.5 py-2.5">Product</th>
                <th className="px-3.5 py-2.5 text-right">{isPickupOrder ? 'Collected Qty' : 'Delivered Qty'}</th>
                <th className="px-3.5 py-2.5 text-right">Rate</th>
                <th className="px-3.5 py-2.5 text-right" title="Value before tax (for tax-inclusive items: price excluding GST)">Value before tax</th>
                <th className="px-3.5 py-2.5 text-right">GST</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-50">
              {previewItems.map((item, index) => (
                <tr key={item.id || item.productId}>
                  <td className="px-3.5 py-2.5 text-neutral-800">{item.productName}</td>
                  <td className="px-3.5 py-2.5 text-right text-neutral-600">{item.deliveredQuantity}</td>
                  <td className="px-3.5 py-2.5 text-right text-neutral-600">{formatCurrency(item.unitPrice)}</td>
                  <td className="px-3.5 py-2.5 text-right text-neutral-600">{formatCurrencyExact(previewLineAmounts[index]?.subtotal)}</td>
                  <td className="px-3.5 py-2.5 text-right font-medium text-neutral-900">{formatCurrencyExact(previewLineAmounts[index]?.tax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {previewResult.discountAmount > 0 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-neutral-500">Order discount (this invoice&apos;s share, before tax)</span>
            <span className="font-medium text-red-500">- {formatCurrencyExact(previewResult.discountAmount)}</span>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-4">
          <span className="text-sm font-semibold text-neutral-900">Total</span>
          <span className="text-lg font-semibold text-primary-700">{formatCurrencyExact(previewTotal)}</span>
        </div>
      </div>

      {canInvoiceWholeOrder && (
        <div className={`rounded-2xl border p-5 shadow-(--shadow-card) ${!selectedDeliveryId ? 'border-primary-300 bg-primary-50/40' : 'border-neutral-100 bg-surface'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-neutral-900">Invoice Whole Order</p>
              <p className="mt-1 text-xs text-neutral-400">This order is fully delivered - bill everything remaining in one invoice instead of per delivery.</p>
            </div>
            <Button type="button" size="sm" variant={!selectedDeliveryId ? 'primary' : 'outline'} onClick={() => setSelectedDeliveryId('')}>
              {!selectedDeliveryId ? 'Selected' : 'Select Whole Order'}
            </Button>
          </div>
        </div>
      )}

      {allDeliveries.length > 0 && (
        <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
          <p className="text-sm font-semibold text-neutral-900">Deliveries</p>
          <p className="mt-1 text-xs text-neutral-400">Select a delivery to invoice just that delivery's quantities.</p>
          <div className="mt-3 space-y-2">
            {allDeliveries.map((delivery) => {
              const deliveryInvoice = invoicedByDeliveryId[delivery.id]
              const deliveredQty = delivery.items.reduce((sum, item) => sum + (item.deliveredQuantity || 0), 0)
              const isBillable = billableDeliveryStatuses.includes(delivery.status) && !deliveryInvoice
              const isSelected = selectedDeliveryId === delivery.id

              return (
                <div
                  key={delivery.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    isSelected ? 'border-primary-300 bg-primary-50/40' : 'border-neutral-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-neutral-900">{delivery.deliveryNumber}</p>
                      <Badge variant={delivery.status === 'delivered' ? 'success' : 'warning'}>{delivery.status.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-400">Delivered: {deliveredQty}</p>
                  </div>
                  <div className="shrink-0">
                    {deliveryInvoice ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => navigate(`/admin/invoices/${deliveryInvoice.id}`)}>
                        View Invoice {deliveryInvoice.invoiceNumber}
                      </Button>
                    ) : isBillable ? (
                      <Button type="button" size="sm" variant={isSelected ? 'primary' : 'outline'} onClick={() => setSelectedDeliveryId(delivery.id)}>
                        {isSelected ? 'Selected' : 'Create Invoice'}
                      </Button>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                        Not delivered yet
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {submitError && (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <p>{submitError}</p>
          {duplicateInvoice && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => navigate(`/admin/invoices/${duplicateInvoice.id}`)}
            >
              View Invoice {duplicateInvoice.invoiceNumber}
            </Button>
          )}
        </div>
      )}

      <Button
        type="button"
        className="w-full"
        loading={isSubmitting}
        disabled={needsDeliveryChoice && !selectedDeliveryId}
        onClick={handleIssue}
      >
        <FileCheck2 className="size-4" aria-hidden="true" />
        Issue Invoice
      </Button>
    </div>
  )
}

// Select a customer, then show every order they have (invoiceable or not) so nothing is
// hidden - each order's action reflects its real state: not yet delivered, ready to invoice,
// or already invoiced (possibly more than once, for per-delivery billing). Invoice state is
// checked per-order via order_id (the confirmed-supported filter), never a bulk customer_id
// invoice fetch, so a mismatch there can't silently hide a bad state.
function FromOrderFlow({ onBack }) {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState([])
  const [customerId, setCustomerId] = useState('')
  const [orders, setOrders] = useState([])
  const [invoicesByOrder, setInvoicesByOrder] = useState({})
  const [moreToInvoiceByOrder, setMoreToInvoiceByOrder] = useState({})
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true)
  const [isLoadingOrders, setIsLoadingOrders] = useState(false)

  useEffect(() => {
    listCustomers().then((customersResult) => {
      if (customersResult.success) setCustomers(customersResult.customers)
      setIsLoadingCustomers(false)
    })
  }, [])

  useEffect(() => {
    if (!customerId) {
      setOrders([])
      setInvoicesByOrder({})
      setMoreToInvoiceByOrder({})
      return
    }

    let isMounted = true
    setIsLoadingOrders(true)

    async function load() {
      const ordersResult = await listOrders({ customer_id: customerId })
      if (!isMounted) return
      const customerOrders = ordersResult.success ? ordersResult.orders : []
      setOrders(customerOrders)

      const invoiceResults = await Promise.all(customerOrders.map((order) => listInvoices({ order_id: order.id })))
      if (!isMounted) return

      const invoiceMap = {}
      customerOrders.forEach((order, index) => {
        const result = invoiceResults[index]
        invoiceMap[order.id] = result.success ? result.invoices : []
      })
      setInvoicesByOrder(invoiceMap)

      // Per-delivery invoicing is always available now (fixed ERP behavior) - an order can have
      // more to invoice even after one invoice exists, so only check deliveries for orders that
      // already have an invoice but no whole-order one.
      const ordersNeedingCheck = customerOrders.filter((order) => {
        const orderInvoices = invoiceMap[order.id] || []
        return orderInvoices.length > 0 && !orderInvoices.some((invoice) => !invoice.deliveryId)
      })

      if (ordersNeedingCheck.length > 0) {
        const deliveryResults = await Promise.all(ordersNeedingCheck.map((order) => listDeliveries({ order_id: order.id })))
        if (!isMounted) return

        const moreMap = {}
        ordersNeedingCheck.forEach((order, index) => {
          const result = deliveryResults[index]
          const deliveries = result.success ? result.deliveries : []
          const invoicedDeliveryIds = new Set((invoiceMap[order.id] || []).map((invoice) => invoice.deliveryId).filter(Boolean))
          moreMap[order.id] = deliveries.some(
            (delivery) => billableDeliveryStatuses.includes(delivery.status) && !invoicedDeliveryIds.has(delivery.id),
          )
        })
        setMoreToInvoiceByOrder(moreMap)
      } else {
        setMoreToInvoiceByOrder({})
      }

      setIsLoadingOrders(false)
    }

    load()

    return () => {
      isMounted = false
    }
  }, [customerId])

  const customerOptions = useMemo(() => customers.map((customer) => ({ value: customer.id, label: customer.name })), [customers])
  const selectedCustomer = customers.find((customer) => customer.id === customerId)

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-800">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back
      </button>

      <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
        <Select
          label="Select Customer"
          searchable
          options={customerOptions}
          value={customerId}
          onChange={(event) => setCustomerId(event.target.value)}
          placeholder={isLoadingCustomers ? 'Loading...' : 'Search customer...'}
          disabled={isLoadingCustomers}
        />
      </div>

      {customerId && (
        isLoadingOrders ? (
          <LoadingSpinner variant="list" rows={3} label="Loading orders..." />
        ) : orders.length === 0 ? (
          <div className="rounded-xl border border-neutral-100 bg-neutral-50 px-4 py-6 text-center text-sm text-neutral-500">
            {selectedCustomer?.name || 'This customer'} has no orders yet.
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const orderInvoices = invoicesByOrder[order.id] || []
              const wholeOrderInvoice = orderInvoices.find((invoice) => !invoice.deliveryId)
              const deliveredQty = order.items.reduce((sum, item) => sum + (item.deliveredQuantity || 0), 0)
              const hasDelivered = deliveredQty > 0
              const canCreateNext = !wholeOrderInvoice && moreToInvoiceByOrder[order.id]

              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-neutral-100 bg-surface p-4 shadow-(--shadow-card) sm:flex sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-neutral-900">{order.orderNumber}</p>
                      <Badge variant={ORDER_STATUS_VARIANT[order.status] || 'neutral'}>{formatOrderStatus(order.status)}</Badge>
                      <Badge variant={getDeliveryStatus(order).variant}>{getDeliveryStatus(order).label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-neutral-400">
                      {formatOrderDate(order.orderDate)} · Total {formatCurrency(order.total)} · Delivered {deliveredQty}
                    </p>
                  </div>
                  <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2 sm:mt-0">
                    {orderInvoices.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/invoices/${orderInvoices[0].id}`)}
                      >
                        {orderInvoices.length > 1 ? `View Invoices (${orderInvoices.length})` : `View Invoice ${orderInvoices[0].invoiceNumber}`}
                      </Button>
                    )}
                    {orderInvoices.length === 0 && hasDelivered && (
                      <Button type="button" size="sm" onClick={() => navigate(`/admin/invoices/new?orderId=${order.id}`)}>
                        Create Invoice
                      </Button>
                    )}
                    {canCreateNext && (
                      <Button type="button" size="sm" onClick={() => navigate(`/admin/invoices/new?orderId=${order.id}`)}>
                        Create Next Invoice
                      </Button>
                    )}
                    {orderInvoices.length === 0 && !hasDelivered && (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                        {ineligibleOrderReason(order)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}
    </div>
  )
}

// Demo mode has a fixed, coherent set of sample invoices; creating new ones is not simulated
// (it needs live customers / products / orders). Recording payments against the seeded
// invoices IS fully interactive - see Sales Invoices / Receivables.
function DemoCreateNotice() {
  const navigate = useNavigate()
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/invoices')}
          aria-label="Back to invoices"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:bg-neutral-50"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">New Invoice</h1>
          <p className="mt-1 text-sm text-neutral-500">Demo data mode</p>
        </div>
      </div>
      <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5 text-sm text-amber-800">
        <p className="font-semibold">Invoice creation is simulated in demo mode.</p>
        <p className="mt-2">
          The demo carries a fixed set of coherent sample invoices — unpaid, partially paid, overdue and paid.
          Recording payments against them is fully interactive: open{' '}
          <button type="button" className="font-medium underline" onClick={() => navigate('/admin/invoices')}>Sales Invoices</button>{' '}
          or{' '}
          <button type="button" className="font-medium underline" onClick={() => navigate('/admin/receivables')}>Receivables</button>{' '}
          and use <span className="font-medium">Record Payment</span>.
        </p>
        <p className="mt-2">New invoices are created against the live backend when demo data is turned off.</p>
      </div>
    </div>
  )
}

export default function CreateSalesInvoice() {
  if (INVOICE_DEMO_ENABLED) return <DemoCreateNotice />
  return <CreateSalesInvoiceForm />
}

function CreateSalesInvoiceForm() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const orderId = searchParams.get('orderId')
  // The list's "New Invoice" button opens a small choice modal and lands here with ?mode=,
  // so the full-page choice step only shows on a bare /admin/invoices/new visit.
  const modeParam = searchParams.get('mode')
  const [createMode, setCreateMode] = useState(
    modeParam === 'from-order' || modeParam === 'direct' ? modeParam : 'choice',
  )

  const [customers, setCustomers] = useState([])
  const [products, setProducts] = useState([])
  const [productsError, setProductsError] = useState('')
  const retryProducts = async () => {
    setProductsError('')
    const result = await loadSummaryRows(listProducts, 'products', { is_active: true })
    if (result.success) setProducts(result.products)
    else setProductsError(result.error || 'Could not load products.')
  }
  const [warehouses, setWarehouses] = useState([])
  const [isLoadingOptions, setIsLoadingOptions] = useState(true)

  const [customerType, setCustomerType] = useState('existing')
  const [customerId, setCustomerId] = useState('')
  const [walkInName, setWalkInName] = useState('')
  const [walkInPhone, setWalkInPhone] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(todayIso())
  const [warehouseId, setWarehouseId] = useState('')
  const [paymentType, setPaymentType] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [paymentDetails, setPaymentDetails] = useState({
    reference: '',
    upiId: '',
    cardType: '',
    cardLastFour: '',
    collectionInstructions: '',
    paymentStatus: 'pending',
  })
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState([emptyItem()])
  const [additionalCharges, setAdditionalCharges] = useState('0')
  const [discount, setDiscount] = useState('0')

  const [submitError, setSubmitError] = useState('')
  const [stockShortages, setStockShortages] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (createMode !== 'direct') return

    let isMounted = true

    Promise.all([listCustomers(), loadSummaryRows(listProducts, 'products', { is_active: true }), listWarehouses()]).then(([customersResult, productsResult, warehousesResult]) => {
      if (!isMounted) return
      if (customersResult.success) setCustomers(customersResult.customers)
      if (productsResult.success) setProducts(productsResult.products)
      else setProductsError(productsResult.error || 'Could not load products.')
      if (warehousesResult.success) {
        setWarehouses(warehousesResult.warehouses)
        const defaultWarehouse = warehousesResult.warehouses.find((warehouse) => warehouse.isDefault)
        setWarehouseId(defaultWarehouse?.id || warehousesResult.warehouses[0]?.id || '')
      }
      setIsLoadingOptions(false)
    })

    return () => {
      isMounted = false
    }
  }, [createMode])

  useEffect(() => {
    setPaymentDetails({
      reference: '',
      upiId: '',
      cardType: '',
      cardLastFour: '',
      collectionInstructions: '',
      paymentStatus: paymentType === 'cod' ? 'pending' : '',
    })
  }, [paymentType])

  const customerOptions = useMemo(() => customers.map((customer) => ({ value: customer.id, label: customer.name })), [customers])
  const productOptions = useMemo(() => products.map((product) => ({ value: product.id, label: product.name, product })), [products])

  // Quick bill maths = the backend's (utils/gstCalc.js <- gst_calc.py): a tax-inclusive product's price
  // already contains GST; the Extra Discount is a discount BEFORE tax (split across the lines) and each
  // line's GST is charged on what is left. `discountAmount` stays in price terms - it is what the API gets.
  const baseLineItems = useMemo(
    () =>
      items
        .map((item, rowIndex) => ({ item, rowIndex }))
        .filter(({ item }) => item.productId)
        .map(({ item, rowIndex }) => {
          const product = products.find((p) => p.id === item.productId)
          const quantity = Number(item.quantity) || 0
          const unitPrice = Number(item.unitPrice) || 0
          const taxRate = Number(item.taxRate) || 0
          const inclusive = productTaxInclusive(product, item.variantId)
          const lineSubtotal = unitPrice * quantity
          const discountAmount = (lineSubtotal * (Number(item.discount) || 0)) / 100
          const before = preTaxValue(lineSubtotal, taxRate, inclusive)
          const after = preTaxValue(lineSubtotal - discountAmount, taxRate, inclusive)
          return {
            ...item,
            rowIndex,
            product,
            quantity,
            unitPrice,
            discountAmount,
            inclusive,
            grossValue: before.value,
            discountValue: money(before.value - after.value),
            value: after.value,
            containedTax: after.contained,
          }
        }),
    [items, products],
  )

  const orderLevelDiscount = Number(discount) || 0
  const billResult = taxLines(
    baseLineItems.map((item) => ({ value: item.value, rate: item.taxRate, containedTax: item.containedTax })),
    orderLevelDiscount,
  )
  const lineItems = baseLineItems.map((item, index) => ({ ...item, taxAmount: billResult.rows[index].tax, amount: billResult.rows[index].taxable + billResult.rows[index].tax }))
  const subtotal = lineItems.reduce((sum, item) => sum + item.grossValue, 0)
  const discountTotal = lineItems.reduce((sum, item) => sum + item.discountValue, 0)
  const extraDiscountApplied = billResult.discountAmount
  const taxTotal = billResult.gstAmount
  const chargesTotal = Number(additionalCharges) || 0
  const grandTotal = billResult.total + chargesTotal
  const paidAmount = Number(amountPaid) || 0
  const dueAmount = Math.max(0, grandTotal - paidAmount)
  const paymentFlags = getPaymentMethodFlags(paymentType)

  // Rounds/clamps on blur, not on every keystroke - a controlled number input jumps its cursor
  // to the end after any programmatic value change mid-typing, so rounding while "10." is still
  // being typed turns the next digit into the wrong place (e.g. "100" instead of "10").
  // `decimals: 2` keeps paise / fractional % (discount); the default is a whole number (quantity).
  const roundItemFieldOnBlur = (index, field, { min = 0, max, decimals = 0 } = {}) => (event) => {
    const rounded = decimals ? money(event.target.value) : Math.round(Number(event.target.value))
    const safe = Number.isFinite(rounded) ? rounded : min
    const clamped = max !== undefined ? Math.min(Math.max(safe, min), max) : Math.max(safe, min)
    updateItem(index, field, String(clamped))
  }

  const updateItem = (index, field, value) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item
        const nextItem = { ...item, [field]: value }

        if (field === 'productId') {
          const product = products.find((p) => p.id === value)
          // A variant product is priced per variant: pick the only one, otherwise wait for the choice.
          const variants = product ? productVariants(product) : []
          nextItem.variantId = variants.length === 1 ? variants[0].id : ''
          if (product) {
            nextItem.unitPrice = variants.length ? selectedProductValues(product, nextItem.variantId)?.unitPrice ?? '' : product.price ?? ''
            nextItem.taxRate = product.tax_rate ?? 0
          }
          nextItem.batchNumber = ''
          nextItem.serialNumbers = []
        }
        if (field === 'variantId') {
          nextItem.unitPrice = selectedProductValues(products.find((p) => p.id === item.productId), value)?.unitPrice ?? ''
        }

        return nextItem
      }),
    )
  }

  const addSerialNumber = (index) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, serialNumbers: [...(item.serialNumbers || []), ''] } : item,
      ),
    )
  }

  const updateSerialNumber = (index, serialIndex, value) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item
        const serialNumbers = [...(item.serialNumbers || [])]
        serialNumbers[serialIndex] = value
        return { ...item, serialNumbers }
      }),
    )
  }

  const removeSerialNumber = (index, serialIndex) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, serialNumbers: (item.serialNumbers || []).filter((_, i) => i !== serialIndex) }
          : item,
      ),
    )
  }

  const removeItem = (index) => setItems((current) => (current.length === 1 ? current : current.filter((_, i) => i !== index)))
  const addItem = () => setItems((current) => [...current, emptyItem()])

  const handleIssueInvoice = async (event) => {
    event.preventDefault()
    const quantityError = invalidWholeNumberMessage()
    if (quantityError) {
      setSubmitError(quantityError)
      return
    }

    if (lineItems.length === 0) {
      setSubmitError('Add at least one invoice item before issuing.')
      return
    }
    if (customerType === 'existing' && !customerId) {
      setSubmitError('Select a customer.')
      return
    }
    if (customerType === 'walk-in' && !walkInName.trim()) {
      setSubmitError('Enter a walk-in customer name.')
      return
    }
    if (paymentFlags.showUpiFields && !paymentDetails.upiId.trim()) {
      setSubmitError('Enter a UPI ID.')
      return
    }
    if (paymentFlags.showCardFields) {
      if (!paymentDetails.cardType.trim()) {
        setSubmitError('Enter the card type.')
        return
      }
      if (!/^\d{4}$/.test(paymentDetails.cardLastFour.trim())) {
        setSubmitError('Enter the last 4 digits of the card.')
        return
      }
    }
    if (paymentFlags.showReferenceField && !paymentDetails.reference.trim()) {
      setSubmitError('Enter a transaction/reference ID.')
      return
    }
    if (paymentFlags.showCodFields && !paymentDetails.collectionInstructions.trim()) {
      setSubmitError('Add collection or delivery instructions.')
      return
    }

    const variantError = validateVariantItems(lineItems, products)
    if (variantError) {
      setSubmitError(variantError)
      return
    }

    setIsSubmitting(true)
    setSubmitError('')
    setStockShortages(null)

    const paymentPayload = paymentType
      ? {
          amount: paymentType === 'cod' ? Number(amountPaid) || 0 : paidAmount,
          paymentMethod: paymentType,
          ...sanitizePaymentDetails(paymentType, {
            upiId: paymentDetails.upiId.trim(),
            transactionReference: paymentDetails.reference.trim(),
            cardType: paymentDetails.cardType.trim(),
            cardLastFour: paymentDetails.cardLastFour.trim(),
            collectionInstructions: paymentDetails.collectionInstructions.trim(),
            paymentStatus: paymentDetails.paymentStatus,
          }),
        }
      : undefined

    const result = await createInvoice({
      customerId: customerType === 'existing' ? customerId : undefined,
      walkInName: customerType === 'walk-in' ? walkInName.trim() : undefined,
      walkInPhone: customerType === 'walk-in' ? walkInPhone.trim() : undefined,
      warehouseId,
      invoiceDate,
      discount: orderLevelDiscount,
      additionalCharges: chargesTotal,
      notes: notes.trim() || undefined,
      items: lineItems.map((item) => ({
        productId: item.productId,
        variantId: item.variantId || undefined,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        // The UI accepts a percent; InvoiceItemIn.discount is a rupee amount (to the paisa).
        discount: money(item.discountAmount),
        taxRate: Number(item.taxRate) || 0,
        batchNumber: item.product?.batch_tracking && item.batchNumber ? item.batchNumber : undefined,
        serialNumbers: item.product?.serial_number_tracking
          ? (item.serialNumbers || []).filter(Boolean)
          : undefined,
      })),
      payment: paymentPayload,
    })

    if (!result.success) {
      setSubmitError(result.error)
      setStockShortages(result.shortages || null)
      setIsSubmitting(false)
      return
    }

    showToast({ title: 'Invoice issued', message: `${result.invoice.invoiceNumber} issued.` })
    navigate(`/admin/invoices/${result.invoice.id}`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/invoices')}
            aria-label="Back to invoices"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:bg-neutral-50"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">
              {orderId ? 'Invoice Order' : createMode === 'from-order' ? 'From Sales Order' : createMode === 'direct' ? 'Direct / Walk-in Invoice' : 'Create Invoice'}
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              {orderId
                ? 'Bill the selected sales order.'
                : createMode === 'from-order'
                  ? 'Generate from an existing customer’s delivered sales order.'
                  : createMode === 'direct'
                    ? 'Create a quick/manual invoice without a sales order.'
                    : 'How would you like to create this invoice?'}
            </p>
          </div>
        </div>
      </div>

      {orderId ? (
        <OrderInvoicePanel orderId={orderId} />
      ) : createMode === 'choice' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setCreateMode('from-order')}
            className="rounded-2xl border border-neutral-100 bg-surface p-6 text-left shadow-(--shadow-card) transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-(--shadow-card-hover)"
          >
            <FileCheck2 className="size-6 text-primary-700" aria-hidden="true" />
            <p className="mt-3 text-base font-semibold text-neutral-900">From Sales Order</p>
            <p className="mt-1 text-sm text-neutral-500">Generate from an existing customer's delivered Sales Order.</p>
          </button>
          <button
            type="button"
            onClick={() => setCreateMode('direct')}
            className="rounded-2xl border border-neutral-100 bg-surface p-6 text-left shadow-(--shadow-card) transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-(--shadow-card-hover)"
          >
            <Upload className="size-6 text-primary-700" aria-hidden="true" />
            <p className="mt-3 text-base font-semibold text-neutral-900">Direct / Walk-in Invoice</p>
            <p className="mt-1 text-sm text-neutral-500">Create a quick/manual invoice without a Sales Order.</p>
          </button>
        </div>
      ) : createMode === 'from-order' ? (
        <FromOrderFlow onBack={() => (modeParam ? navigate('/admin/invoices') : setCreateMode('choice'))} />
      ) : (
        <>
        <button
          type="button"
          onClick={() => (modeParam ? navigate('/admin/invoices') : setCreateMode('choice'))}
          className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-800"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </button>
        <form onSubmit={handleIssueInvoice} className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {submitError && (
              <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                <p>{stockShortages ? 'Not enough stock to issue this invoice:' : submitError}</p>
                {stockShortages && (
                  <ul className="mt-2 space-y-1">
                    {stockShortages.map((shortage, index) => (
                      <li key={`${shortage.productId}-${index}`} className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium">{shortage.productName}</span>
                        <span>requested {shortage.requested}, available {shortage.available}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-neutral-700">
                  Customer<span className="text-red-500"> *</span>
                </p>
                <div className="inline-flex rounded-full bg-neutral-100 p-1">
                  {[{ value: 'existing', label: 'Existing Customer' }, { value: 'walk-in', label: 'Walk-in Customer' }].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setCustomerType(option.value)}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                        customerType === option.value ? 'bg-surface text-primary-700 shadow-(--shadow-xs)' : 'text-neutral-500'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-4">
                {customerType === 'existing' ? (
                  <Select
                    options={customerOptions}
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                    placeholder={isLoadingOptions ? 'Loading...' : 'Select customer'}
                    disabled={isLoadingOptions}
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input label="Walk-in Name" value={walkInName} onChange={(event) => setWalkInName(event.target.value)} required />
                    <Input label="Mobile Number" value={walkInPhone} onChange={(event) => setWalkInPhone(event.target.value)} />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card) sm:grid-cols-2">
              <Input label="Invoice Date" type="date" required value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} />
              <Select
                label="Warehouse"
                options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
                placeholder={isLoadingOptions ? 'Loading...' : 'Select warehouse'}
                disabled={isLoadingOptions}
              />
            </div>

            <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
              <p className="text-sm font-semibold text-neutral-900">Invoice Items</p>
              {productsError && products.length === 0 && <LoadErrorNotice className="mt-3" message={productsError} onRetry={retryProducts} />}
              <div className="mt-4 overflow-x-auto rounded-xl border border-neutral-100">
                <table className="w-full min-w-3xl text-left text-sm">
                  <thead>
                    <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                      <th className="px-3 py-2.5">Item</th>
                      <th className="px-3 py-2.5">Qty</th>
                      <th className="px-3 py-2.5">Rate</th>
                      <th className="px-3 py-2.5">Discount %</th>
                      <th className="px-3 py-2.5">Tax %</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="w-9 px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-50">
                    {/* Every row of the form is drawn, also a blank one - the product picker is inside the row, so a row with no
                        product yet must be visible or no item could ever be added. Priced rows carry their computed amount. */}
                    {items.map((rawItem, index) => {
                      const item = lineItems.find((line) => line.rowIndex === index) || { ...rawItem, amount: 0 }
                      return (
                      <Fragment key={index}>
                      <tr>
                        <td className="px-3 py-2.5">
                          <Select
                            options={productOptions}
                            value={item.productId}
                            onChange={(event) => updateItem(index, 'productId', event.target.value)}
                            placeholder={isLoadingOptions ? 'Loading...' : 'Select item'}
                            triggerClassName="min-w-48"
                            disabled={isLoadingOptions}
                          />
                          {item.productId && productVariants(products.find((p) => p.id === item.productId)).length > 0 && (
                            <Select
                              aria-label="Variant"
                              options={productVariants(products.find((p) => p.id === item.productId)).map((variant) => ({ value: variant.id, label: variant.size || variant.sku || 'Variant' }))}
                              value={item.variantId || ''}
                              onChange={(event) => updateItem(index, 'variantId', event.target.value)}
                              placeholder="Select variant"
                              className="mt-1.5"
                              triggerClassName="min-w-48"
                            />
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <WholeNumberInput
                            value={item.quantity}
                            onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                            onBlur={roundItemFieldOnBlur(index, 'quantity', { min: 1 })}
                            className="w-16 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <NumericInput
                            type="number"
                            min="0"
                            step="any"
                            value={item.unitPrice}
                            onChange={(event) => updateItem(index, 'unitPrice', event.target.value)}
                            className="w-24 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <NumericInput
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            value={item.discount}
                            onChange={(event) => updateItem(index, 'discount', event.target.value)}
                            onBlur={roundItemFieldOnBlur(index, 'discount', { min: 0, max: 100, decimals: 2 })}
                            className="w-24 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <NumericInput
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            value={item.taxRate}
                            onChange={(event) => updateItem(index, 'taxRate', event.target.value)}
                            className="w-24 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                          />
                        </td>
                        <td data-line-amount className="px-3 py-2.5 text-right font-medium text-neutral-900">{formatCurrency(item.amount)}</td>
                        <td className="px-3 py-2.5">
                          <button type="button" onClick={() => removeItem(index)} aria-label="Remove item" className="rounded-lg p-1.5 text-red-500 hover:bg-red-50">
                            <Trash2 className="size-4" />
                          </button>
                        </td>
                      </tr>
                      {item.product?.batch_tracking && (
                        <tr>
                          <td colSpan={7} className="bg-neutral-50/60 px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="shrink-0 text-xs font-medium text-neutral-500">Batch Number</span>
                              <input
                                type="text"
                                value={item.batchNumber || ''}
                                onChange={(event) => updateItem(index, 'batchNumber', event.target.value)}
                                placeholder="Enter batch number"
                                className="w-48 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                      {item.product?.serial_number_tracking && (
                        <tr>
                          <td colSpan={7} className="bg-neutral-50/60 px-3 py-2.5">
                            <div className="space-y-2">
                              <span className="text-xs font-medium text-neutral-500">Serial Numbers</span>
                              {(item.serialNumbers || []).map((serial, serialIndex) => (
                                <div key={serialIndex} className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={serial}
                                    onChange={(event) => updateSerialNumber(index, serialIndex, event.target.value)}
                                    placeholder={`Serial #${serialIndex + 1}`}
                                    className="w-48 rounded-lg border border-neutral-200 bg-surface px-2.5 py-1.5 text-sm"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeSerialNumber(index, serialIndex)}
                                    aria-label="Remove serial number"
                                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                                  >
                                    <Trash2 className="size-4" />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() => addSerialNumber(index)}
                                className="flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:underline"
                              >
                                <Plus className="size-3.5" /> Add Serial Number
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                      </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <button type="button" onClick={addItem} className="mt-3 flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline">
                <Plus className="size-4" /> Add Item
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Additional Charges (₹)" type="number" min="0" step="any" value={additionalCharges} onChange={(event) => setAdditionalCharges(event.target.value)} />
              <Input label="Extra Discount (₹)" type="number" min="0" step="any" value={discount} onChange={(event) => setDiscount(event.target.value)} />
            </div>

            <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
              <p className="text-sm font-semibold text-neutral-900">Notes</p>
              <textarea
                value={notes}
                maxLength={200}
                onChange={(event) => setNotes(event.target.value)}
                className="mt-3 h-24 w-full resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700 focus:border-primary-400 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12"
              />
              <p className="mt-1 text-right text-xs text-neutral-400">{notes.length}/200</p>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
              <p className="text-sm font-semibold text-neutral-900">Payment</p>
              <Select
                className="mt-3"
                options={paymentTypeOptions}
                value={paymentType}
                onChange={(event) => setPaymentType(event.target.value)}
                placeholder="Select payment method"
              />

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {paymentFlags.showUpiFields && (
                  <>
                    <Input
                      label="UPI ID"
                      value={paymentDetails.upiId}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, upiId: event.target.value }))}
                      required
                    />
                    <Input
                      label="Transaction / Reference ID"
                      value={paymentDetails.reference}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, reference: event.target.value }))}
                      required
                    />
                  </>
                )}

                {paymentFlags.showCardFields && (
                  <>
                    <Input
                      label="Card Type"
                      value={paymentDetails.cardType}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, cardType: event.target.value }))}
                      placeholder="Debit / Credit / RuPay"
                      required
                    />
                    <Input
                      label="Last 4 Digits"
                      value={paymentDetails.cardLastFour}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, cardLastFour: event.target.value }))}
                      inputClassName="tracking-[0.25em]"
                      maxLength={4}
                      required
                    />
                    <Input
                      label="Transaction / Reference ID"
                      value={paymentDetails.reference}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, reference: event.target.value }))}
                      required
                    />
                  </>
                )}

                {paymentFlags.showReferenceField && !paymentFlags.showUpiFields && !paymentFlags.showCardFields && (
                  <Input
                    label="Transaction / Reference ID"
                    value={paymentDetails.reference}
                    onChange={(event) => setPaymentDetails((current) => ({ ...current, reference: event.target.value }))}
                    required
                  />
                )}

                {paymentFlags.showCodFields && (
                  <div className="md:col-span-2 flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-neutral-700">Collection / Delivery Instructions</label>
                    <textarea
                      value={paymentDetails.collectionInstructions}
                      onChange={(event) => setPaymentDetails((current) => ({ ...current, collectionInstructions: event.target.value }))}
                      className="h-24 resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700 focus:border-primary-400 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                    />
                    <p className="text-xs text-amber-700">Payment status stays pending until the cash is collected.</p>
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-2.5 border-t border-neutral-100 pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Subtotal</span>
                  <span className="font-medium text-neutral-800">{formatCurrencyExact(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Item Discount</span>
                  <span className="font-medium text-red-500">- {formatCurrencyExact(discountTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Extra Discount</span>
                  <span className="font-medium text-red-500">- {formatCurrencyExact(extraDiscountApplied)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Tax</span>
                  <span className="font-medium text-neutral-800">{formatCurrencyExact(taxTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Additional Charges</span>
                  <span className="font-medium text-neutral-800">{formatCurrency(chargesTotal)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-neutral-100 pt-2.5 text-base">
                  <span className="font-semibold text-neutral-900">Grand Total</span>
                  <span className="font-semibold text-primary-700">{formatCurrencyExact(grandTotal)}</span>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                <Input
                  label={paymentType === 'cod' ? 'Amount Collected Now (Optional)' : 'Amount Paid Now (Optional)'}
                  type="number"
                  min="0"
                  step="any"
                  value={amountPaid}
                  onChange={(event) => setAmountPaid(event.target.value)}
                />
                <div className="rounded-xl bg-amber-50 px-3.5 py-2.5">
                  <p className="text-xs text-amber-700">{paymentType === 'cod' ? 'Pending until collected' : 'Due Amount'}</p>
                  <p className="text-lg font-semibold text-amber-700">{formatCurrency(dueAmount)}</p>
                </div>
              </div>
            </div>

            <Button type="submit" className="w-full" loading={isSubmitting}>
              <Upload className="size-4" />
              Issue Invoice
            </Button>
          </div>
        </form>
        </>
      )}
    </div>
  )
}
