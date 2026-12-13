import NumericInput from '../../components/ui/NumericInput'
import WholeNumberInput from '../../components/ui/WholeNumberInput'
import { invalidWholeNumberMessage } from '../../components/ui/wholeNumberRegistry'
import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import ConfiguredField from '../../fieldSettings/ConfiguredField'
import { isStockTracked, itemKey, productVariants, selectedProductValues, validateVariantItems } from '../../utils/productVariants'
import { loadSummaryRows } from '../../utils/listSummary'
import { money, preTaxValue, productTaxInclusive, supplyTypeFromGstins, taxLines } from '../../utils/gstCalc'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CreditCard,
  Eye,
  FileCheck2,
  FileText,
  Info,
  Minus,
  Package,
  Plus,
  Smartphone,
  Store,
  Trash2,
  Truck,
  User,
  Wallet,
} from 'lucide-react'
import Button from '../../components/ui/Button'
import DatePicker from '../../components/ui/DatePicker'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import UnsavedChangesModal from '../../components/ui/UnsavedChangesModal'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { ROLES, roleHomePath } from '../../auth/roles'
import { listProducts } from '../../api/products'
import { pickableProducts } from '../../utils/activeProducts'
import { listCustomers } from '../../api/customers'
import { listWarehouses } from '../../api/warehouses'
import { listDeliveryPartners } from '../../api/deliveries'
import { createOrder, assignDeliveryPartner, getOrder, updateOrder } from '../../api/orders'
import { getQuotation } from '../../api/quotations'
import { getCurrentOrganizationState } from '../../api/organizations'
import { getFileUrl } from '../../api/files'
import { duplicateDemoOrder, getDemoOrder, isDemoOrder, patchDemoOrder } from './orderDemoData'
import { derivePaymentStatus, formatPaymentStatus } from './orderHelpers'
import { useAuthStore } from '../../store/authStore'
import { formatCurrency, formatCurrencyExact } from '../../utils/format'
import QuickAddCustomerModal from '../customers/QuickAddCustomerModal'
import { useToast } from '../../components/ui/toastContext'
import ProductPickerList from './ProductPickerList'
import { customerBasePathByRole } from '../customers/customerConstants'

const paymentOptions = [
  { value: 'upi', label: 'UPI', icon: Smartphone },
  { value: 'card', label: 'Card', icon: CreditCard },
  { value: 'cash', label: 'Cash', icon: Wallet },
  { value: 'cod', label: 'COD', icon: Wallet },
  { value: 'credit', label: 'Credit', icon: Banknote },
  // Added with the Excel picklist. They take the same path as UPI / Card (paid up front); "Credit Account" is
  // left out here on purpose because this form's credit handling (payment terms, pending status) only runs for 'credit'.
  { value: 'credit_card', label: 'Credit Card', icon: CreditCard },
  { value: 'debit_card', label: 'Debit Card', icon: CreditCard },
  { value: 'google_pay', label: 'Google Pay', icon: Smartphone },
  { value: 'phonepe', label: 'PhonePe', icon: Smartphone },
  { value: 'paytm', label: 'Paytm', icon: Smartphone },
  { value: 'neft/rtgs/imps', label: 'Bank Transfer (NEFT/RTGS/IMPS)', icon: Banknote },
]

const paymentTermsOptions = [
  { value: '7', label: 'Credit (7 Days)' },
  { value: '15', label: 'Credit (15 Days)' },
  { value: '30', label: 'Credit (30 Days)' },
  { value: '45', label: 'Credit (45 Days)' },
]

const deliveryOptions = [
  { value: 'pickup', label: 'Takeaway', description: 'Customer collects the order from our store.', icon: Store },
  { value: 'delivery_boy', label: 'Home Delivery', description: 'We deliver the order to the customer address.', icon: Truck },
]

const discountTypeOptions = [
  { value: 'percentage', label: 'Percentage (%)' },
  { value: 'amount', label: 'Amount (₹)' },
]

function formatGstPercent(value) {
  if (!value) return '0'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function SectionBadge({ number }) {
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-600 text-xs font-semibold text-white">
      {number}
    </span>
  )
}

// The customer's delivery address, tolerant of both the camelCase (single-customer GET) and
// snake_case (customer list) shapes - the list endpoint returns `delivery_address`.
const resolveCustomerAddress = (customer) =>
  [customer?.deliveryAddress, customer?.delivery_address,
    customer?.shippingAddress, customer?.shipping_address,
    customer?.address_information?.shipping_address,
    customer?.billingAddress, customer?.billing_address,
    customer?.address_information?.billing_address]
    .find((address) => typeof address === 'string' && address.trim())?.trim() || ''

export default function CreateSalesOrder({ restrictToVehicleStock = false }) {
  const { visibleErrors } = useFormFieldSettings('sales_order')
  const navigate = useNavigate()
  const { showToast } = useToast()
  const currentUser = useAuthStore((state) => state.currentUser)
  const [searchParams] = useSearchParams()
  const { id: editOrderId } = useParams()
  const isEditMode = Boolean(editOrderId)
  const ordersBase = currentUser?.role === ROLES.ADMIN ? '/admin/orders' : '/sales/orders'
  const customerDetailBasePath = customerBasePathByRole[currentUser?.role] || '/sales/customers'
  // Pre-selected customer when arriving from the Customer Detail page ("Create Order" button).
  const preselectedCustomerId = searchParams.get('customerId') || searchParams.get('customer_id') || ''
  // Explicit source marker (set by CustomerDetail.jsx's "Create Order" button) - used only to
  // decide where a successful create/Back should return to. Never inferred from customerId
  // alone, since other entry points may one day also prefill a customer without meaning
  // "came from that customer's detail page".
  const cameFromCustomerDetail = searchParams.get('source') === 'customer-detail' && Boolean(preselectedCustomerId)
  // Order source: a quotation this order is being created from (read-only banner + createOrder link).
  const sourceQuotationId = searchParams.get('quotationId') || searchParams.get('quotation_id') || ''
  // Duplicate: prefill from an existing order but save a brand new draft.
  const duplicateFromId = searchParams.get('from') || ''

  const [sourceQuotation, setSourceQuotation] = useState(null)
  const [prefillNotice, setPrefillNotice] = useState('')

  const [availableProducts, setAvailableProducts] = useState([])
  // The product list failing to load is told to the person (with Retry) instead of an empty picker.
  const [productsError, setProductsError] = useState('')
  const [customerRecords, setCustomerRecords] = useState([])
  const [warehouses, setWarehouses] = useState([])
  const [isLoadingOptions, setIsLoadingOptions] = useState(true)

  // Customer / Company
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [showQuickAddCustomer, setShowQuickAddCustomer] = useState(false)

  // Order details
  const [orderDate] = useState(new Date().toISOString().slice(0, 10))
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10))
  const [warehouseId, setWarehouseId] = useState('')

  // Products
  const [orderItems, setOrderItems] = useState([])
  const [orderNotes, setOrderNotes] = useState('')
  const [internalNotes, setInternalNotes] = useState('')

  // Discount
  const [discountType, setDiscountType] = useState('percentage')
  const [discountValue, setDiscountValue] = useState(0)

  // Payment / delivery
  const [paymentMethod, setPaymentMethod] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('15')
  const [deliveryType, setDeliveryType] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  // Home Delivery: the Sales Officer picks the delivery partner at creation. Admin does not
  // (Admin's normal flow assigns it later from the order via Plan Delivery).
  const [deliveryPartnerId, setDeliveryPartnerId] = useState('')
  const [deliveryPartners, setDeliveryPartners] = useState([])
  // 'idle' (picker not needed) | 'loading' | 'success' (200, maybe an empty list) | 'error' (403/500/network).
  // A failed request must never look like an empty list, so the two are kept apart.
  const [partnersStatus, setPartnersStatus] = useState('idle')
  const [partnersReloadKey, setPartnersReloadKey] = useState(0)

  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [stockShortages, setStockShortages] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // One click = one request: flips synchronously, before the disabled button re-renders (a double click or Enter
  // can otherwise fire twice), and stays set until the request AND its recovery check have finished.
  const submitInFlight = useRef(false)

  // Takeaway / Self Pickup checkout: a frontend-only review step before the order is placed.
  // "preview" is never an order status - it is local UI state only.
  const [showPreview, setShowPreview] = useState(false)
  const [paidAmount, setPaidAmount] = useState('')

  const retryProducts = async () => {
    setProductsError('')
    setIsLoadingOptions(true)
    const result = await loadSummaryRows(listProducts, 'products', !editOrderId && !duplicateFromId && !sourceQuotationId ? { is_active: true } : {})
    if (result.success) setAvailableProducts(result.products)
    else setProductsError(result.error || 'Could not load products.')
    setIsLoadingOptions(false)
  }

  useEffect(() => {
    let isMounted = true

    async function loadOptions() {
      const [productsResult, customersResult, warehousesResult] = await Promise.all([
        // A NEW order only offers active products (GET /products?is_active=true). Editing / duplicating an order or
        // converting a quotation loads everything so lines with a since-deactivated product still resolve.
        loadSummaryRows(listProducts, 'products', !editOrderId && !duplicateFromId && !sourceQuotationId ? { is_active: true } : {}),
        listCustomers(),
        listWarehouses(),
      ])

      if (!isMounted) return

      if (productsResult.success) setAvailableProducts(productsResult.products)
      else setProductsError(productsResult.error || 'Could not load products.')
      if (customersResult.success) {
        setCustomerRecords(customersResult.customers)
        if (preselectedCustomerId && customersResult.customers.some((customer) => customer.id === preselectedCustomerId)) {
          setSelectedCustomerId(preselectedCustomerId)
        }
      }
      if (warehousesResult.success) {
        setWarehouses(warehousesResult.warehouses)
        const activeWarehouses = warehousesResult.warehouses.filter((warehouse) => warehouse.isActive !== false)
        const defaultWarehouse = activeWarehouses.find((warehouse) => warehouse.isDefault)
        setWarehouseId((current) => current || defaultWarehouse?.id || activeWarehouses[0]?.id || '')
      }

      setIsLoadingOptions(false)
    }

    loadOptions()
    return () => {
      isMounted = false
    }
  }, [preselectedCustomerId, isEditMode, restrictToVehicleStock])

  // Delivery Partner picker: GET /deliveries/partners (never GET /users, which is admin-only). Fetched only
  // while Home Delivery is selected on a NEW order - Takeaway / Self Pickup never calls it, so partner loading can
  // never block a pickup order. Only active delivery partners are shown.
  const needsPartnerPicker = !restrictToVehicleStock && !isEditMode && deliveryType === 'delivery_boy'
  useEffect(() => {
    if (!needsPartnerPicker) {
      setPartnersStatus('idle')
      return undefined
    }

    let isMounted = true
    setPartnersStatus('loading')
    listDeliveryPartners().then((result) => {
      if (!isMounted) return
      if (!result.success) {
        setDeliveryPartners([])
        setPartnersStatus('error')
        return
      }
      setDeliveryPartners(
        result.partners.filter((partner) => partner && partner.id && partner.is_active !== false && (!partner.role || partner.role === 'delivery_partner')),
      )
      setPartnersStatus('success')
    })

    return () => {
      isMounted = false
    }
  }, [needsPartnerPicker, partnersReloadKey])

  useEffect(() => {
    if (!restrictToVehicleStock || !currentUser?.id) return
    setDeliveryType('delivery_boy')
  }, [restrictToVehicleStock, currentUser?.id])

  // Prefill from an edit target, a duplicate source order, or a source quotation.
  // Runs once options are loaded so product / customer ids resolve.
  useEffect(() => {
    if (isLoadingOptions) return
    if (!editOrderId && !duplicateFromId && !sourceQuotationId) return

    let isMounted = true

    const applyItems = (items) =>
      items.map((item) => {
        const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)
        // A quotation line carries discountPercent (% off) and/or discountAmount (rupees off); an order line only discountPercent.
        const savedPercent = Number(item.discountPercent) || 0
        const savedAmount = Number(item.discountAmount) || 0
        const discountPercent =
          savedPercent > 0
            ? savedPercent
            : savedAmount > 0 && gross > 0
              ? Math.round((savedAmount / gross) * 1e8) / 1e6
              : item.discountPercent == null && gross > 0 && item.discount
                ? money((Number(item.discount) / gross) * 100)
                : 0
        return {
          productId: item.productId,
          variantId: item.variantId || '',
          unitPrice: Number(item.unitPrice) || 0,
          taxRate: Number(item.taxRate) || 0,
          quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
          discountPercent,
        }
      })

    const applyCommonPrefill = (src, { isDemo } = {}) => {
      // Demo orders carry synthetic product / customer / warehouse ids that aren't in the
      // real option lists - inject stand-ins so the real form renders the rows.
      if (isDemo) {
        setAvailableProducts((current) => {
          const have = new Set(current.map((p) => p.id))
          const extra = (src.items || [])
            .filter((it) => !have.has(it.productId))
            .map((it) => ({
              id: it.productId,
              name: it.productName,
              sku: 'DEMO',
              price: it.unitPrice,
              tax_rate: it.taxRate,
              sales_unit: it.uom,
              total_stock: it.availableStock ?? 999,
            }))
          return extra.length ? [...current, ...extra] : current
        })
        setCustomerRecords((current) =>
          current.some((c) => c.id === src.customerId)
            ? current
            : [{ id: src.customerId, name: src.customerName, billingAddress: src.billingAddress, shippingAddress: src.deliveryAddress }, ...current],
        )
        setWarehouses((current) =>
          current.some((w) => w.id === src.warehouseId)
            ? current
            : [...current, { id: src.warehouseId || 'demo-wh', name: src.warehouseName || 'Central Mumbai Warehouse' }],
        )
      }
      setSelectedCustomerId(src.customerId || '')
      setOrderItems(applyItems(src.items))
      if (src.warehouseId) setWarehouseId(src.warehouseId)
      if (src.deliveryDate) setDeliveryDate(src.deliveryDate.slice(0, 10))
      setDeliveryAddress(src.deliveryAddress || '')
      setDeliveryType(src.fulfilmentMethod === 'pickup' ? 'pickup' : 'delivery_boy')
      if (src.paymentType) setPaymentMethod(src.paymentType)
      if (src.paymentTermsDays) setPaymentTerms(String(src.paymentTermsDays))
      setOrderNotes(duplicateFromId ? '' : src.notes || '')
      if (src.discount) {
        setDiscountType('amount')
        setDiscountValue(String(money(src.discount)))
      }
    }

    async function prefill() {
      const targetId = editOrderId || duplicateFromId

      if (targetId && isDemoOrder(targetId)) {
        const src = getDemoOrder(targetId)
        if (!isMounted) return
        if (!src) {
          setPrefillNotice('Demo order not found.')
          return
        }
        if (editOrderId && src.status !== 'draft') {
          navigate(window.location.pathname.replace(/\/edit$/, ''), { replace: true })
          return
        }
        // Duplicating a demo order -> make the local copy now and jump to its detail page.
        if (duplicateFromId && !editOrderId) {
          const newId = duplicateDemoOrder(src)
          navigate(`${window.location.pathname.replace(/\/create$/, '')}/${newId}`, { replace: true })
          return
        }
        applyCommonPrefill(src, { isDemo: true })
        setPrefillNotice(
          editOrderId
            ? `Editing ${src.orderNumber} — this is a demo order, changes stay local.`
            : `Duplicating ${src.orderNumber}. This will be saved as a new draft order.`,
        )
        return
      }

      if (editOrderId || duplicateFromId) {
        const result = await getOrder(editOrderId || duplicateFromId)
        if (!isMounted) return
        if (!result.success) {
          setPrefillNotice(result.error)
          return
        }
        const src = result.order
        if (editOrderId && src.status !== 'draft') {
          navigate(`${window.location.pathname.replace(/\/edit$/, '')}`, { replace: true })
          return
        }
        applyCommonPrefill(src)
        setPrefillNotice(
          editOrderId
            ? `Editing ${src.orderNumber}. Only draft orders can be edited.`
            : `Duplicating ${src.orderNumber}. This will be saved as a new draft order.`,
        )
        return
      }

      const result = await getQuotation(sourceQuotationId)
      if (!isMounted) return
      if (!result.success) {
        setPrefillNotice(result.error)
        return
      }
      const q = result.quotation
      setSourceQuotation(q)
      setSelectedCustomerId(q.customerId || '')
      setOrderItems(applyItems(q.items))
      setDeliveryAddress(q.shippingAddress || q.billingAddress || '')
      setOrderNotes(q.notes || '')
    }

    prefill()
    return () => {
      isMounted = false
    }
  }, [isLoadingOptions, editOrderId, duplicateFromId, sourceQuotationId, navigate])


  const selectedCustomer = useMemo(
    () => customerRecords.find((customer) => customer.id === selectedCustomerId) || null,
    [customerRecords, selectedCustomerId],
  )
  const savedCustomerAddress = resolveCustomerAddress(selectedCustomer)

  // Intra-state (CGST + SGST) / inter-state (IGST) / unknown, from the seller's and the customer's GSTIN state
  // codes. Only decides whether the summary shows the split; the GST total never depends on it.
  // GET /organizations/me is Admin-only (403 for every other role), so only an Admin asks for it; for the rest the
  // split stays "unknown", exactly as it did when the request was refused.
  const canReadOrganization = currentUser?.role === ROLES.ADMIN
  const [sellerGstin, setSellerGstin] = useState('')
  useEffect(() => {
    if (!canReadOrganization) return undefined
    let isMounted = true
    getCurrentOrganizationState().then((result) => {
      if (isMounted && result.success) setSellerGstin(result.organization?.gst_number || result.organization?.gstin_pan || '')
    })
    return () => {
      isMounted = false
    }
  }, [canReadOrganization])
  const supplyType = supplyTypeFromGstins(sellerGstin, selectedCustomer?.gst_number || selectedCustomer?.gstNumber)

  // Customer profile photo — same file-id resolution chain the Customers list uses.
  const customerPhotoUrl = useMemo(
    () =>
      getFileUrl(
        selectedCustomer?.profileImage ||
          selectedCustomer?.profile_image_id ||
          selectedCustomer?.profile_image_url ||
          selectedCustomer?.profile_image ||
          selectedCustomer?.basic_information?.profile_image_id ||
          '',
      ),
    [selectedCustomer],
  )

  // Also hydrate the address when the customer arrives through prefill or async loading.
  // Customer selection fills it synchronously; preserve any existing order/manual address.
  useEffect(() => {
    if (!selectedCustomer) return
    setDeliveryAddress((current) => current || resolveCustomerAddress(selectedCustomer))
  }, [selectedCustomer])

  const customerOptions = useMemo(
    () =>
      customerRecords.map((customer) => ({
        value: customer.id,
        label: customer.name,
        // Lets the searchable Select match on phone / email / city too, not just the name.
        searchText: [customer.phone, customer.phone?.replace(/\D/g, ''), customer.email, customer.city]
          .filter(Boolean)
          .join(' '),
      })),
    [customerRecords],
  )

  const handleCustomerCreated = (createdCustomer) => {
    setCustomerRecords((current) => [createdCustomer, ...current])
    setSelectedCustomerId(createdCustomer.id)
    setDeliveryAddress(resolveCustomerAddress(createdCustomer))
    setShowQuickAddCustomer(false)
    setErrors((current) => ({ ...current, customer: '' }))
  }

  // The product picker sets a quantity directly (Amazon-style stepper). 0 removes the line;
  // a first non-zero value creates it carrying the product's price / tax defaults.
  const setPickerQuantity = (product, nextQuantity, variantId = '') => {
    const quantity = Math.max(0, Math.floor(Number(nextQuantity) || 0))
    const selection = selectedProductValues(product, variantId)
    const key = itemKey({ productId: product.id, variantId: variantId || selection?.variantId || '' })
    // Removing a saved line must still work if its variant has since been removed.
    if (quantity === 0) {
      setOrderItems((current) => current.filter((item) => itemKey(item) !== key))
      setErrors((current) => ({ ...current, items: '' }))
      return
    }
    if (!selection) { setErrors((current) => ({ ...current, items: 'Select a variant first.' })); return }
    if (selection.variantId && selection.stock != null && quantity > selection.stock) {
      setErrors((current) => ({ ...current, items: `${product.name}: only ${selection.stock} available for this variant.` })); return
    }
    setOrderItems((current) => {
      const existing = current.find((item) => itemKey(item) === key)
      if (existing) return current.map((item) => itemKey(item) === key ? { ...item, quantity } : item)
      const resolved = current.filter((item) => item.productId !== product.id || productVariants(product).some((variant) => variant.id === item.variantId))
      return [...resolved, { productId: product.id, variantId: selection.variantId, unitPrice: selection.unitPrice ?? '',
        taxRate: product.tax_rate || 0, quantity, discountPercent: 0 }]
    })
    setErrors((current) => ({ ...current, items: '' }))
  }

  // Quantity is a whole number; Unit Price and the order-level Discount / Paid amount keep up to 2
  // decimals (paise). There is no per-item discount field - only one order-level discount in the
  // summary; any item-level discount carried in from a quotation or a legacy order is kept in
  // state for the maths but is not editable. Rounding (to 2 decimals) is applied on blur, not on
  // every keystroke - a controlled <input type="number"> jumps its cursor to the end after any
  // programmatic value change, so rounding while a "10." is still being typed turns the next
  // keystroke into "1007" instead of "10" (the decimal point silently vanishes and later digits
  // land in the wrong place). Blur-time rounding still guarantees nothing finer than a paisa is
  // ever kept in state past the point the field is submitted.
  const roundMoneyOnBlur = (productId, field, { min = 0, max } = {}) => (event) => {
    if (String(event.target.value ?? '').trim() === '') return
    const rounded = money(event.target.value)
    const safe = Number.isFinite(rounded) ? rounded : min
    const clamped = max !== undefined ? Math.min(Math.max(safe, min), max) : Math.max(safe, min)
    updateOrderItem(productId, field, String(clamped))
  }

  const updateOrderItem = (productId, field, value) => {
    setOrderItems((current) =>
      current.map((item) => (itemKey(item) === productId ? { ...item, [field]: value } : item)),
    )
    setErrors((current) => ({ ...current, items: '' }))
  }

  // Same maths as the backend (utils/gstCalc.js <- app/services/gst_calc.py, crm_changes25): a tax-inclusive
  // product's price already contains GST, the order-level discount reduces the value BEFORE tax, and
  // each line's GST is charged on what is left. So the form total equals the saved total.
  const totals = useMemo(() => {
    const lines = orderItems.map((item) => {
      const product = availableProducts.find((p) => p.id === item.productId)
      const unitPrice = Number(item.unitPrice) || 0
      const quantity = Number(item.quantity) || 0
      const taxRate = Number(item.taxRate) || 0
      const discountPercent = Math.min(Math.max(Number(item.discountPercent) || 0, 0), 100)
      const inclusive = productTaxInclusive(product, item.variantId)
      const grossLineSubtotal = unitPrice * quantity
      const lineSubtotal = grossLineSubtotal - grossLineSubtotal * (discountPercent / 100)
      const { value, contained } = preTaxValue(lineSubtotal, taxRate, inclusive)
      return { product, unitPrice, quantity, taxRate, discountPercent, inclusive, lineSubtotal, value, containedTax: contained }
    })

    const subtotal = money(lines.reduce((sum, line) => sum + line.value, 0))
    const rawDiscount =
      discountType === 'percentage' ? subtotal * ((Number(discountValue) || 0) / 100) : Number(discountValue) || 0
    const requestedDiscount = money(Math.min(Math.max(rawDiscount, 0), subtotal))
    const result = taxLines(
      lines.map((line) => ({ value: line.value, rate: line.taxRate, containedTax: line.containedTax })),
      requestedDiscount,
    )
    const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0)

    return {
      subtotal: result.subtotal,
      discountAmount: result.discountAmount,
      gstAmount: result.gstAmount,
      cgstAmount: result.cgstAmount,
      sgstAmount: result.sgstAmount,
      effectiveGstPercent: result.effectiveGstPercent,
      total: result.total,
      totalQuantity,
    }
  }, [orderItems, availableProducts, discountType, discountValue])

  // Home Delivery needs a Delivery Partner picked on the form (a frontend rule only - the backend still allows
  // assigning later). Takeaway never needs one.
  const canCreateOrder = restrictToVehicleStock || Boolean(deliveryType)

  // Takeaway / Self Pickup on a fresh order goes through the Preview Sales Order modal first.
  // Home Delivery, edit mode, and the delivery-vehicle app place the order directly.
  const isTakeawayCheckout = !restrictToVehicleStock && !isEditMode && deliveryType === 'pickup'

  const validateForm = () => {
    const nextErrors = {}

    if (!selectedCustomer) nextErrors.customer = 'Select an existing customer or quick add a new one.'
    if (!warehouseId) nextErrors.warehouseId = 'Select a warehouse.'
    if (!deliveryDate) nextErrors.deliveryDate = 'Delivery date is required.'
    if (orderItems.length === 0) nextErrors.items = 'Add at least one product to the order.'
    if (orderItems.some((item) => !Number(item.quantity) || Number(item.quantity) < 1)) {
      nextErrors.items = 'Keep every product quantity at least 1.'
    } else if (orderItems.some((item) => !Number.isInteger(Number(item.quantity)))) {
      nextErrors.items = 'Quantity must be a whole number.'
    }
    const variantError = validateVariantItems(orderItems, availableProducts, { enforceStock: true })
    if (variantError) nextErrors.items = variantError
    if (orderItems.some((item) => item.unitPrice === '' || item.unitPrice == null || !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0)) {
      nextErrors.items = 'Every product needs a valid unit price.'
    }
    if (!paymentMethod) nextErrors.paymentMethod = 'Select a payment type.'

    if (!restrictToVehicleStock) {
      if (!deliveryType) {
        nextErrors.deliveryType = 'Select a delivery method.'
      } else if (deliveryType === 'delivery_boy') {
        // Home Delivery: address and (on a new order) a Delivery Partner are required.
        if (!deliveryAddress.trim()) {
          nextErrors.deliveryAddress = 'Delivery address is required for home delivery.'
        }
        if (!isEditMode && !deliveryPartnerId) {
          nextErrors.deliveryPartnerId = partnersStatus === 'error'
            ? 'Could not load delivery partners. Retry to select one.'
            : 'Select a delivery partner for home delivery.'
        }
      }
    }

    for (const key of Object.keys(nextErrors)) { if (!visibleErrors(nextErrors)[key]) delete nextErrors[key] }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const quantityError = invalidWholeNumberMessage()
    if (quantityError) {
      setSubmitError(quantityError)
      return
    }
    if (!validateForm()) return

    // Takeaway: open the frontend review modal instead of placing the order right away.
    if (isTakeawayCheckout && !showPreview) {
      setSubmitError('')
      setStockShortages(null)
      setShowPreview(true)
      return
    }

    submitOrder()
  }

  const submitOrder = async () => {
    const quantityError = invalidWholeNumberMessage()
    if (quantityError) {
      setSubmitError(quantityError)
      return
    }
    if (submitInFlight.current) return
    submitInFlight.current = true
    try {
      await runSubmitOrder()
    } finally {
      submitInFlight.current = false
    }
  }

  const runSubmitOrder = async () => {
    if (!validateForm()) return
    setIsSubmitting(true)
    setSubmitError('')
    setStockShortages(null)

    const combinedNotes =
      orderNotes.trim() || internalNotes.trim()
        ? `${orderNotes.trim()}${internalNotes.trim() ? `\n[Internal] ${internalNotes.trim()}` : ''}`
        : undefined
    const itemsPayload = orderItems.map((item) => ({
      productId: item.productId,
      variantId: item.variantId || undefined,
      quantity: Number(item.quantity) || 0,
      unitPrice: Number(item.unitPrice) || 0,
      taxRate: Number(item.taxRate) || 0,
      discountPercent: Number(item.discountPercent) || 0,
    }))

    // Demo edit: patch local demo state only, never touch the backend.
    if (isEditMode && isDemoOrder(editOrderId)) {
      const items = orderItems.map((item, index) => {
        const product = availableProducts.find((p) => p.id === item.productId)
        const qty = Number(item.quantity) || 0
        const price = Number(item.unitPrice) || 0
        const discPct = Number(item.discountPercent) || 0
        const taxRate = Number(item.taxRate) || 0
        const net = qty * price * (1 - discPct / 100)
        return {
          id: `i${index + 1}`,
          productId: item.productId,
          variantId: item.variantId || '',
          productName: product?.name || 'Item',
          quantity: qty,
          orderedQuantity: qty,
          unitPrice: price,
          discount: 0,
          discountPercent: discPct,
          costPrice: null,
          uom: product?.sales_unit || 'unit',
          taxRate,
          reservedQuantity: qty,
          deliveredQuantity: 0,
          remainingQuantity: qty,
          availableStock: isStockTracked(product) ? product?.total_stock ?? null : null,
          lineTotal: net + net * (taxRate / 100),
        }
      })
      const subtotal = items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0)
      const total = items.reduce((sum, it) => sum + it.lineTotal, 0)
      patchDemoOrder(editOrderId, {
        customerId: selectedCustomer?.id || '',
        customerName: selectedCustomer?.name || '',
        warehouseId,
        warehouseName: warehouses.find((w) => w.id === warehouseId)?.name || '',
        deliveryDate,
        deliveryAddress: deliveryType === 'pickup' ? '' : deliveryAddress,
        fulfilmentMethod: deliveryType === 'pickup' ? 'pickup' : 'delivery',
        paymentType: paymentMethod,
        paymentTermsDays: paymentMethod === 'credit' ? Number(paymentTerms) : 0,
        notes: combinedNotes || '',
        discount: totals.discountAmount,
        items,
        subtotal,
        tax: total - subtotal > 0 ? total - subtotal : 0,
        total,
        updatedAt: new Date().toISOString(),
      })
      showToast({ title: 'Demo order updated', message: 'Your changes have been saved locally.' })
      setIsSubmitting(false)
      navigate(`${currentUser?.role === ROLES.ADMIN ? '/admin' : '/sales'}/orders/${editOrderId}`)
      return
    }

    if (isEditMode) {
      const updateResult = await updateOrder(editOrderId, {
        customerId: selectedCustomer.id,
        warehouseId,
        deliveryAddress: deliveryType === 'pickup' ? '' : deliveryAddress,
        discount: totals.discountAmount,
        notes: combinedNotes,
        items: itemsPayload,
      })

      if (!updateResult.success) {
        setSubmitError(updateResult.error)
        setStockShortages(updateResult.shortages || null)
        setIsSubmitting(false)
        return
      }

      showToast({ title: 'Order updated', message: `${updateResult.order.orderNumber} has been updated.` })
      setIsSubmitting(false)
      navigate(`${currentUser?.role === ROLES.ADMIN ? '/admin' : '/sales'}/orders/${editOrderId}`)
      return
    }

    const isHomeDelivery = restrictToVehicleStock || deliveryType === 'delivery_boy'

    // A delivery partner chosen at creation:
    //  - the delivery-vehicle app self-assigns the current partner
    //  - Home Delivery: whoever the user picked (optional for every role).
    // It is sent in POST /orders; the backend creates the assignment itself (contract §2/§8).
    const partnerToAssign = restrictToVehicleStock
      ? currentUser?.id
      : deliveryType === 'delivery_boy' && deliveryPartnerId
        ? deliveryPartnerId
        : null

    // Upfront payment (backend contract §11). Takeaway captures a paid amount in the preview
    // step; Home Delivery has no amount field, so only "Credit / Pay Later" reports a status.
    const orderTotalRounded = money(totals.total)
    let paymentStatusForApi
    let paidAmountForApi
    if (isTakeawayCheckout) {
      paidAmountForApi = Math.min(Math.max(0, money(paidAmountValue)), orderTotalRounded)
      paymentStatusForApi = derivePaymentStatus(orderTotalRounded, paidAmountForApi)
    } else if (paymentMethod === 'credit') {
      paymentStatusForApi = 'pending'
      paidAmountForApi = 0
    }

    const result = await createOrder({
      customerId: selectedCustomer.id,
      warehouseId,
      deliveryDate,
      quotationId: sourceQuotationId || undefined,
      fulfilmentMethod: isHomeDelivery ? 'delivery' : 'pickup',
      deliveryMethod: isHomeDelivery ? 'home_delivery' : 'takeaway',
      deliveryAddress: isHomeDelivery ? deliveryAddress.trim() : undefined,
      deliveryPartnerId: partnerToAssign || undefined,
      paymentType: paymentMethod,
      paymentMethod,
      paymentStatus: paymentStatusForApi,
      paidAmount: paidAmountForApi,
      paymentTermsDays: paymentMethod === 'credit' ? Number(paymentTerms) : 0,
      discount: totals.discountAmount,
      source: restrictToVehicleStock ? 'delivery_vehicle' : sourceQuotationId ? 'quotation' : 'office',
      notes: combinedNotes,
      items: itemsPayload,
    })

    if (!result.success) {
      setSubmitError(result.error)
      setStockShortages(result.shortages || null)
      setIsSubmitting(false)
      return
    }

    // Fallback for an older backend that ignores delivery_partner_id in POST: assign
    // explicitly only when the created order came back without a partner.
    if (partnerToAssign && !result.order?.assignedDeliveryPartnerId) {
      await assignDeliveryPartner(result.order.id, partnerToAssign)
    }

    showToast({
      title: 'Order created',
      message: `${result.order.orderNumber} has been placed.`,
    })
    setIsSubmitting(false)
    // The delivery-vehicle app returns to its own home; everyone else lands on the new Draft
    // Order detail so they can review and Confirm (fulfilment / delivery planning is
    // unavailable until confirmation succeeds).
    if (restrictToVehicleStock) {
      navigate(roleHomePath[currentUser?.role] || '/')
      return
    }
    // Arrived from a specific customer's Create Order shortcut -> return there, preserving
    // customer context, instead of the generic order destination.
    if (cameFromCustomerDetail) {
      navigate(`${customerDetailBasePath}/${preselectedCustomerId}`)
      return
    }
    navigate(result.order?.id ? `${ordersBase}/${result.order.id}` : ordersBase)
  }

  const assignedDeliveryBoyName = restrictToVehicleStock ? currentUser?.name : null
  const selectedDeliveryPartnerName = deliveryPartners.find((partner) => partner.id === deliveryPartnerId)?.name || ''
  const outstandingBalance = Number(
    selectedCustomer?.outstandingBalance ?? selectedCustomer?.outstanding_balance ?? 0,
  )

  // Preview (Takeaway) checkout maths - all frontend. Previous balance comes from the
  // customer's existing outstanding balance if the API already returned it, else ₹0.
  const previousBalance = outstandingBalance > 0 ? outstandingBalance : 0
  const grandPayable = totals.total + previousBalance
  const paidAmountValue = Math.max(0, Number(paidAmount) || 0)
  const remainingBalance = grandPayable - paidAmountValue
  // The payment_status that will be sent to the backend: derived from the order total vs the
  // amount applied to THIS order (payment beyond the order total goes to previous balance and
  // is not part of paid_amount, which the backend caps at the order total - contract §11).
  const previewOrderPaid = Math.min(paidAmountValue, money(totals.total))
  const previewPaymentStatus = derivePaymentStatus(totals.total, previewOrderPaid)
  const warehouseName = warehouses.find((warehouse) => warehouse.id === warehouseId)?.name || '—'
  const paymentTypeLabel = paymentOptions.find((option) => option.value === paymentMethod)?.label || 'Not selected'

  // Dirty-tracking is scoped to the Create flow for now (an edit always starts pre-filled from
  // the existing order, so "any field has a value" isn't a meaningful signal there).
  const isFormDirty =
    !isEditMode &&
    (orderItems.length > 0 ||
      orderNotes.trim() !== '' ||
      internalNotes.trim() !== '' ||
      deliveryAddress.trim() !== '' ||
      Boolean(paymentMethod) ||
      Boolean(deliveryType) ||
      (Boolean(selectedCustomerId) && selectedCustomerId !== preselectedCustomerId))
  const { isLeaveModalOpen, guardLeave, confirmLeave, cancelLeave } = useUnsavedChangesGuard({
    isDirty: isFormDirty,
    isSaving: isSubmitting,
  })
  const backDestination = cameFromCustomerDetail
    ? `${customerDetailBasePath}/${preselectedCustomerId}`
    : isEditMode
      ? `${ordersBase}/${editOrderId}`
      : ordersBase
  const handleBack = () => guardLeave(() => navigate(backDestination))

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={handleBack}
        disabled={isSubmitting}
        className="flex items-center gap-1.5 text-sm text-neutral-500 transition-colors hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {cameFromCustomerDetail ? 'Back to Customer' : isEditMode ? 'Back to Order' : 'Back to Orders'}
      </button>

      <div>
        <h1 className="text-2xl font-bold text-neutral-900">{isEditMode ? 'Edit Order' : 'Create Order'}</h1>
        <p className="text-sm text-neutral-500">
          {isEditMode ? 'Update this draft order and save your changes.' : 'Add order details and confirm to create a new order.'}
        </p>
      </div>

      {prefillNotice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-primary-100 bg-primary-50/60 px-4 py-3 text-sm text-primary-800">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          {prefillNotice}
        </div>
      )}

      {sourceQuotation && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-primary-100 bg-primary-50/60 px-4 py-3 text-sm text-primary-800">
          <FileText className="size-4 shrink-0" aria-hidden="true" />
          Source: Quotation · {sourceQuotation.quotationNumber} — customer and items have been prefilled.
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="space-y-5">
          {submitError && (
            <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p>{stockShortages ? 'Not enough stock to place this order:' : submitError}</p>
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

          {/* Customer + Order Details */}
          <div className="grid grid-cols-1 divide-y divide-neutral-100 rounded-2xl border border-neutral-100 bg-surface shadow-(--shadow-card) lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-2.5">
                <SectionBadge number={1} />
                <h3 className="text-base font-semibold text-neutral-900">Customer</h3>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-neutral-800">
                  <input
                    type="radio"
                    name="customerMode"
                    checked={!showQuickAddCustomer}
                    onChange={() => setShowQuickAddCustomer(false)}
                    className="size-4 text-primary-600 focus:ring-primary-500"
                  />
                  Select Existing Customer
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-neutral-800">
                  <input
                    type="radio"
                    name="customerMode"
                    checked={showQuickAddCustomer}
                    onChange={() => setShowQuickAddCustomer(true)}
                    className="size-4 text-primary-600 focus:ring-primary-500"
                  />
                  Quick Add Customer
                </label>
              </div>

              <ConfiguredField module="sales_order" name="selectedCustomerId"><div className="space-y-2">
                <Select
                  searchable
                  options={customerOptions}
                  value={selectedCustomerId}
                  onChange={(event) => {
                    const customerId = event.target.value
                    if (customerId === selectedCustomerId) return
                    setSelectedCustomerId(customerId)
                    setDeliveryAddress(resolveCustomerAddress(customerRecords.find((customer) => customer.id === customerId)))
                    setErrors((current) => ({ ...current, customer: '', deliveryAddress: '' }))
                  }}
                  placeholder={
                    isLoadingOptions
                      ? 'Loading customers...'
                      : customerOptions.length
                        ? 'Search or select a customer by name, phone or email...'
                        : 'No customers yet'
                  }
                  disabled={isLoadingOptions}
                />
                {errors.customer && <p className="text-sm text-red-600">{errors.customer}</p>}

                {selectedCustomer && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-100 bg-neutral-50/60 p-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-neutral-900">{selectedCustomer.name}</p>
                      <p className="truncate text-xs text-neutral-500">
                        {selectedCustomer.phone} {selectedCustomer.city ? `• ${selectedCustomer.city}` : ''}
                      </p>
                    </div>
                    <a href={`/admin/customers/${selectedCustomer.id}`} className="shrink-0 text-sm font-medium text-primary-700 hover:underline">
                      View Details
                    </a>
                  </div>
                )}

                {selectedCustomer && outstandingBalance > 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>Outstanding balance: {formatCurrency(outstandingBalance)}. This is for your information only and does not block the order.</span>
                  </div>
                )}
              </div></ConfiguredField>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-2.5">
                <SectionBadge number={2} />
                <h3 className="text-base font-semibold text-neutral-900">Order Details</h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ConfiguredField module="sales_order" name="orderDate"><div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-fg">Order Date</label>
                  <div className="flex h-11 items-center rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-sm text-neutral-600">
                    {new Date(orderDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                </div></ConfiguredField>
                <ConfiguredField module="sales_order" name="deliveryDate"><div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-fg">
                    {deliveryType === 'pickup' ? 'Pickup Date' : 'Delivery Date'}
                    {deliveryType !== 'pickup' && <span className="text-red-500"> *</span>}
                  </label>
                  <DatePicker value={deliveryDate} onChange={setDeliveryDate} error={errors.deliveryDate} />
                </div></ConfiguredField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ConfiguredField module="sales_order" name="warehouseId"><Select
                  label="Warehouse"
                  required
                  options={warehouses
                    // Only active warehouses are selectable for a new order; an already-chosen
                    // inactive one (edit / prefill) stays visible so historical data is intact.
                    .filter((warehouse) => warehouse.isActive !== false || warehouse.id === warehouseId)
                    .map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
                  value={warehouseId}
                  onChange={(event) => { setWarehouseId(event.target.value); setErrors((current) => ({ ...current, warehouseId: '' })) }}
                  placeholder={isLoadingOptions ? 'Loading...' : 'Select warehouse'}
                  disabled={isLoadingOptions}
                  error={errors.warehouseId}
                /></ConfiguredField>

                <ConfiguredField module="sales_order" name="paymentMethod"><div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-fg">
                    Payment Type<span className="text-red-500"> *</span>
                  </label>
                  <Select
                    options={paymentOptions.map(({ value, label }) => ({ value, label }))}
                    value={paymentMethod}
                    onChange={(event) => {
                      setPaymentMethod(event.target.value)
                      setErrors((current) => ({ ...current, paymentMethod: '' }))
                    }}
                    placeholder="Select payment type"
                    error={errors.paymentMethod}
                  />
                </div></ConfiguredField>
              </div>

              {paymentMethod === 'credit' && (
                <ConfiguredField module="sales_order" name="paymentTerms"><Select label="Payment Terms" required options={paymentTermsOptions} value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} /></ConfiguredField>
              )}
            </div>
          </div>

          {/* Products */}
          <div className="rounded-2xl border border-neutral-100 bg-surface shadow-(--shadow-card)">
            <div className="flex items-center gap-2.5 border-b border-neutral-100 p-5">
              <SectionBadge number={3} />
              <div>
                <h3 className="text-base font-semibold text-neutral-900">Products / Order Items</h3>
                <p className="mt-0.5 text-sm text-neutral-500">Search a product below, then set its quantity.</p>
              </div>
            </div>

            {/* Inline product picker - always visible, ~5 rows then scroll (deliberately not a full marketplace grid) */}
            <div className="border-b border-neutral-100 p-4">
              <ProductPickerList
                products={pickableProducts(availableProducts, orderItems.map((item) => item.productId))}
                orderItems={orderItems}
                isLoading={isLoadingOptions}
                loadError={productsError}
                onRetry={retryProducts}
                onSetQuantity={setPickerQuantity}
                onUpdateItem={updateOrderItem}
                onRoundBlur={roundMoneyOnBlur}
              />
            </div>

            {errors.items && <p className="px-5 pt-4 text-sm text-red-600">{errors.items}</p>}

            {orderItems.length > 0 && (
              <div className="border-t border-neutral-100 px-5 py-4">
                <div className="flex flex-col gap-x-6 gap-y-3 rounded-xl border border-neutral-100 bg-neutral-50/70 px-4 py-3 text-sm sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="flex items-center justify-between gap-2 sm:justify-start">
                    <span className="text-xs text-neutral-500">Subtotal</span>
                    <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.subtotal)}</span>
                  </div>

                  <ConfiguredField module="sales_order" name="discountValue"><div className="flex items-center gap-2">
                    <span className="text-xs text-neutral-500">Discount</span>
                    <ConfiguredField module="sales_order" name="discountType"><Select
                      options={discountTypeOptions}
                      value={discountType}
                      onChange={(event) => setDiscountType(event.target.value)}
                      className="w-40"
                    /></ConfiguredField>
                    <NumericInput
                      type="number"
                      min="0"
                      step="any"
                      value={discountValue}
                      onChange={(event) => setDiscountValue(event.target.value)}
                      onBlur={(event) => {
                        const rounded = money(event.target.value)
                        setDiscountValue(String(Math.max(rounded, 0)))
                      }}
                      aria-label="Discount value"
                      className="h-10 w-24 rounded-lg border border-neutral-200 bg-surface px-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500/25"
                    />
                    <span className="text-xs font-medium text-neutral-500">{discountType === 'percentage' ? '%' : '₹'}</span>
                  </div></ConfiguredField>

                  <div className="flex items-center justify-between gap-2 sm:justify-start">
                    <span className="text-xs text-neutral-500">Discount Amount</span>
                    <span className={`font-semibold ${totals.discountAmount > 0 ? 'text-red-600' : 'text-neutral-900'}`}>
                      {totals.discountAmount > 0 ? `-${formatCurrencyExact(totals.discountAmount)}` : formatCurrency(0)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-start">
                    <span className="text-xs text-neutral-500">GST ({formatGstPercent(totals.effectiveGstPercent)}%)</span>
                    <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                  </div>

                  {supplyType === 'intra_state' && (
                    <>
                      <div className="flex items-center justify-between gap-2 sm:justify-start">
                        <span className="text-xs text-neutral-500">CGST</span>
                        <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.cgstAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:justify-start">
                        <span className="text-xs text-neutral-500">SGST</span>
                        <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.sgstAmount)}</span>
                      </div>
                    </>
                  )}
                  {supplyType === 'inter_state' && (
                    <div className="flex items-center justify-between gap-2 sm:justify-start">
                      <span className="text-xs text-neutral-500">IGST</span>
                      <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 sm:ml-auto sm:justify-start">
                    <span className="text-xs text-neutral-500">Final Amount</span>
                    <span className="font-bold text-primary-700">{formatCurrencyExact(totals.total)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Delivery Method */}
          <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
            <div className="flex items-center gap-2.5">
              <SectionBadge number={4} />
              <h3 className="text-base font-semibold text-neutral-900">Delivery Method</h3>
            </div>

            {restrictToVehicleStock ? (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-primary-100 bg-primary-50/60 px-4 py-3">
                <Truck className="size-5 text-primary-700" aria-hidden="true" />
                <span className="text-sm font-medium text-neutral-800">
                  Delivered by you ({currentUser?.name || 'this vehicle'}) — no separate assignment needed.
                </span>
              </div>
            ) : (
              <>
                <ConfiguredField module="sales_order" name="deliveryType"><div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {deliveryOptions.map((option) => {
                    const Icon = option.icon
                    const isSelected = deliveryType === option.value

                    return (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                          isSelected ? 'border-primary-500 bg-primary-50' : 'border-neutral-200 bg-surface hover:border-primary-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="deliveryMethod"
                          value={option.value}
                          checked={isSelected}
                          onChange={() => {
                            setDeliveryType(option.value)
                            if (option.value !== 'delivery_boy') setDeliveryPartnerId('')
                            setShowPreview(false)
                            setErrors((current) => ({ ...current, deliveryType: '', deliveryAddress: '', deliveryPartnerId: '' }))
                          }}
                          className="mt-0.5 size-4 shrink-0 text-primary-600 focus:ring-primary-500"
                        />
                        <Icon className="mt-0.5 size-5 shrink-0 text-primary-700" aria-hidden="true" />
                        <span>
                          <span className="block text-sm font-semibold text-neutral-900">{option.label}</span>
                          <span className="mt-0.5 block text-xs text-neutral-500">{option.description}</span>
                        </span>
                      </label>
                    )
                  })}
                </div></ConfiguredField>
                {errors.deliveryType && <p className="mt-3 text-sm text-red-600">{errors.deliveryType}</p>}

                {deliveryType === 'pickup' && (
                  <div className="mt-4 flex items-center gap-3 rounded-xl border border-primary-100 bg-primary-50/60 px-4 py-3 text-sm text-neutral-700">
                    <Store className="size-5 shrink-0 text-primary-700" aria-hidden="true" />
                    Customer collects from {warehouses.find((w) => w.id === warehouseId)?.name || 'the selected warehouse'}. No delivery address or partner needed — set the pickup date in Order Details.
                  </div>
                )}

                {deliveryType === 'delivery_boy' && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
                    <ConfiguredField module="sales_order" name="deliveryAddress"><div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="order-delivery-address" className="text-sm font-medium text-fg">
                          Delivery Address <span className="text-red-500">*</span>
                        </label>
                        {savedCustomerAddress && deliveryAddress.trim() !== savedCustomerAddress && (
                          <button type="button" className="text-xs font-medium text-primary-600 hover:underline"
                            onClick={() => {
                              setDeliveryAddress(savedCustomerAddress)
                              setErrors((current) => ({ ...current, deliveryAddress: '' }))
                            }}>
                            Use saved customer address
                          </button>
                        )}
                      </div>
                      <textarea
                        id="order-delivery-address"
                        value={deliveryAddress}
                        onChange={(event) => {
                          setDeliveryAddress(event.target.value)
                          setErrors((current) => ({ ...current, deliveryAddress: '' }))
                        }}
                        placeholder="Enter delivery address"
                        disabled={!selectedCustomer}
                        maxLength={500}
                        className={`h-24 resize-none rounded-xl border bg-neutral-50 p-3 text-sm text-neutral-900 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12 disabled:opacity-60 ${
                          errors.deliveryAddress ? 'border-red-300 focus:border-red-400' : 'border-neutral-200 focus:border-primary-400'
                        }`}
                      />
                      {errors.deliveryAddress ? (
                        <p className="text-xs text-red-600">{errors.deliveryAddress}</p>
                      ) : (
                        <p className="text-xs text-neutral-400">{savedCustomerAddress
                          ? 'Your customer’s saved address is filled by default. You can edit it for this order.'
                          : 'No saved customer address. Enter the delivery address for this order.'}</p>
                      )}
                    </div></ConfiguredField>

                    {!isEditMode ? (
                      <ConfiguredField module="sales_order" name="deliveryPartnerId"><div className="flex flex-col gap-1.5">
                        <Select
                          label="Delivery Partner"
                          required
                          options={deliveryPartners.map((partner) => ({ value: partner.id, label: partner.name }))}
                          value={deliveryPartnerId}
                          onChange={(event) => {
                            setDeliveryPartnerId(event.target.value)
                            setErrors((current) => ({ ...current, deliveryPartnerId: '' }))
                          }}
                          placeholder={
                            partnersStatus === 'loading'
                              ? 'Loading delivery partners…'
                              : partnersStatus === 'error'
                                ? 'Could not load delivery partners'
                                : deliveryPartners.length
                                  ? 'Select a delivery partner'
                                  : 'No delivery partners available'
                          }
                          error={errors.deliveryPartnerId}
                          disabled={partnersStatus !== 'success' || !deliveryPartners.length}
                        />
                        {partnersStatus === 'error' ? (
                          <p className="text-xs text-red-600">
                            Could not load delivery partners.{' '}
                            <button type="button" className="font-medium underline" onClick={() => setPartnersReloadKey((key) => key + 1)}>
                              Retry
                            </button>
                          </p>
                        ) : partnersStatus === 'success' && !deliveryPartners.length ? (
                          <p className="text-xs text-neutral-400">Add an active delivery partner in Staff, then reopen this list.</p>
                        ) : null}
                      </div></ConfiguredField>
                    ) : (
                      <p className="rounded-xl bg-neutral-50 px-4 py-3 text-xs text-neutral-500 sm:self-center">
                        Manage the delivery partner from the order page via{' '}
                        <span className="font-medium text-neutral-700">Plan Delivery</span>.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Notes */}
          <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
            <div className="flex items-center gap-2.5">
              <SectionBadge number={5} />
              <h3 className="text-base font-semibold text-neutral-900">Notes</h3>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ConfiguredField module="sales_order" name="orderNotes"><div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-fg">Order Notes</label>
                <textarea
                  value={orderNotes}
                  maxLength={250}
                  onChange={(event) => setOrderNotes(event.target.value)}
                  className="h-24 resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-900 focus:border-primary-400 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                />
                <p className="text-right text-xs text-neutral-400">{orderNotes.length} / 250</p>
              </div></ConfiguredField>
              <ConfiguredField module="sales_order" name="orderNotes"><div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-fg">Internal Notes</label>
                <textarea
                  value={internalNotes}
                  maxLength={250}
                  onChange={(event) => setInternalNotes(event.target.value)}
                  className="h-24 resize-none rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-900 focus:border-primary-400 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                />
                <p className="text-right text-xs text-neutral-400">{internalNotes.length} / 250</p>
              </div></ConfiguredField>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-2xl border border-primary-100 bg-primary-50/60 px-5 py-3.5">
            <Info className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
            <p className="text-sm font-medium text-primary-800">Please review all details before creating the order.</p>
          </div>
        </div>

        {/* Order Summary */}
        <div className="xl:sticky xl:top-5 xl:self-start">
          <div className="rounded-2xl border border-neutral-100 bg-surface p-5 shadow-(--shadow-card)">
            <h3 className="text-lg font-semibold text-neutral-900">Order Summary</h3>

            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-sm text-neutral-600">Customer</span>
                  <span className="min-w-0 text-right text-sm font-medium text-neutral-900">{selectedCustomer?.name || 'Not selected'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">Products</span>
                  <span className="text-sm font-medium text-neutral-900">{orderItems.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">Total Quantity</span>
                  <span className="text-sm font-medium text-neutral-900">{totals.totalQuantity} Items</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-neutral-100 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">Subtotal</span>
                  <span className="text-sm font-medium text-neutral-900">{formatCurrencyExact(totals.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">Discount</span>
                  <span className={`text-sm font-medium ${totals.discountAmount > 0 ? 'text-red-600' : 'text-neutral-900'}`}>
                    {totals.discountAmount > 0 ? `-${formatCurrencyExact(totals.discountAmount)}` : formatCurrency(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">GST ({formatGstPercent(totals.effectiveGstPercent)}%)</span>
                  <span className="text-sm font-medium text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                </div>
                {supplyType === 'intra_state' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-neutral-600">CGST</span>
                      <span className="text-sm font-medium text-neutral-900">{formatCurrencyExact(totals.cgstAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-neutral-600">SGST</span>
                      <span className="text-sm font-medium text-neutral-900">{formatCurrencyExact(totals.sgstAmount)}</span>
                    </div>
                  </>
                )}
                {supplyType === 'inter_state' && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-neutral-600">IGST</span>
                    <span className="text-sm font-medium text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-neutral-100 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-sm text-neutral-600">Delivery Method</span>
                  <span className="text-right text-sm font-medium text-neutral-900">
                    {restrictToVehicleStock
                      ? `Delivered by ${assignedDeliveryBoyName || 'you'}`
                      : deliveryType === 'pickup'
                        ? 'Takeaway'
                        : deliveryType === 'delivery_boy'
                          ? selectedDeliveryPartnerName
                            ? `Home Delivery · ${selectedDeliveryPartnerName}`
                            : isEditMode
                              ? 'Home Delivery (partner assigned later)'
                              : 'Home Delivery · partner not selected'
                          : 'Not selected'}
                  </span>
                </div>
                {!restrictToVehicleStock && deliveryType === 'delivery_boy' && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="shrink-0 text-sm text-neutral-600">Address</span>
                    <span
                      className="line-clamp-2 min-w-0 text-right text-sm font-medium text-neutral-900"
                      title={deliveryAddress.trim()}
                    >
                      {deliveryAddress.trim() || '—'}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">{deliveryType === 'pickup' ? 'Pickup Date' : 'Delivery Date'}</span>
                  <span className="text-sm font-medium text-neutral-900">
                    {deliveryDate ? new Date(deliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-600">Payment Type</span>
                  <span className="text-sm font-medium text-neutral-900">
                    {paymentOptions.find((option) => option.value === paymentMethod)?.label || 'Not selected'}
                  </span>
                </div>
                {paymentMethod === 'credit' && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-neutral-600">Payment Terms</span>
                    <span className="text-sm font-medium text-neutral-900">
                      {paymentTermsOptions.find((option) => option.value === paymentTerms)?.label}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-neutral-100 pt-4">
                <span className="text-base font-semibold text-neutral-900">
                  Final Amount
                  <span className="block text-xs font-normal text-neutral-400">(All Inclusive)</span>
                </span>
                <span className="text-2xl font-bold text-primary-700">{formatCurrencyExact(totals.total)}</span>
              </div>
            </div>

            <Button type="submit" className="mt-5 w-full" disabled={!canCreateOrder} loading={isSubmitting && !showPreview}>
              {isTakeawayCheckout ? <Eye className="size-4" aria-hidden="true" /> : <FileCheck2 className="size-4" aria-hidden="true" />}
              {isEditMode ? 'Save Changes' : isTakeawayCheckout ? 'Preview Sales Order' : 'Create Sales Order'}
            </Button>
            <p className="mt-3 text-center text-xs text-neutral-400">
              {isEditMode
                ? 'Changes apply to this draft order immediately.'
                : isTakeawayCheckout
                  ? 'Review the order and record any payment before placing it.'
                  : 'The order is placed and sent for processing — track it on the order page.'}
            </p>
          </div>
        </div>
      </form>

      <QuickAddCustomerModal
        isOpen={showQuickAddCustomer}
        onClose={() => setShowQuickAddCustomer(false)}
        onCreated={handleCustomerCreated}
      />

      <Modal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        title="Preview Sales Order"
        centerTitle
        className="max-w-6xl"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setShowPreview(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={submitOrder}
              loading={isSubmitting}
              disabled={orderItems.length === 0}
            >
              <FileCheck2 className="size-4" aria-hidden="true" />
              Place Order
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {submitError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p>{stockShortages ? 'Not enough stock to place this order:' : submitError}</p>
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

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          {/* LEFT: customer + order items (read-only review) */}
          <div className="min-w-0 space-y-6">

          {/* Customer */}
          <div className="rounded-2xl border border-neutral-100 bg-neutral-50/50 p-3.5">
            <h3 className="text-sm font-semibold text-neutral-900">Customer</h3>
            <div className="mt-2.5 flex items-center gap-3">
              {customerPhotoUrl ? (
                <img
                  src={customerPhotoUrl}
                  alt={selectedCustomer?.name || ''}
                  className="size-10 shrink-0 rounded-full border border-neutral-200 object-cover"
                />
              ) : (
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold text-primary-600">
                  {selectedCustomer?.name?.trim()?.[0]?.toUpperCase() || <User className="size-4" aria-hidden="true" />}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[0.8rem] font-semibold text-neutral-900">{selectedCustomer?.name || '—'}</p>
                {deliveryAddress.trim() && (
                  <p className="mt-0.5 text-[0.72rem] text-neutral-500">{deliveryAddress.trim()}</p>
                )}
              </div>
            </div>
          </div>

          {/* Order Items - quantity editable, unit price + discount read-only here */}
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Order Items</h3>
            <p className="mt-0.5 text-[0.72rem] text-neutral-500">Review the selected items in this order. Quantity can be adjusted here only.</p>
            {/* Scrolls vertically once there are more than ~5 items. */}
            <div className="mt-2.5 max-h-80 overflow-auto rounded-2xl border border-neutral-100">
              <table className="w-full min-w-md text-left text-[0.8rem]">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-neutral-100 bg-neutral-50 text-[0.66rem] font-semibold text-neutral-400 [&>th]:bg-neutral-50">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-center">Qty</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="w-10 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-50">
                  {orderItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[0.8rem] text-neutral-400">
                        No products on this order. Close this preview to add items.
                      </td>
                    </tr>
                  ) : (
                    orderItems.map((item) => {
                      const product = availableProducts.find((p) => p.id === item.productId)
                      if (!product) return null
                      const selection = selectedProductValues(product, item.variantId)
                      const quantity = Number(item.quantity) || 0
                      const unitPrice = Number(item.unitPrice) || 0
                      const discountPercent = Math.min(Math.max(Number(item.discountPercent) || 0, 0), 100)
                      const isInclusiveLine = productTaxInclusive(product, item.variantId)
                      // line amount = value BEFORE tax (for a tax-inclusive product that is price / (1 + rate), not price x qty)
                      const lineTotal = preTaxValue(unitPrice * quantity * (1 - discountPercent / 100), item.taxRate, isInclusiveLine).value
                      const unit = product.sales_unit || product.uom || 'unit'
                      const productImage = getFileUrl(
                        product.cover_image_url ||
                          product.cover_image ||
                          product.coverImage ||
                          product.image_url ||
                          product.image ||
                          (Array.isArray(product.images) ? product.images[0]?.url || product.images[0] : '') ||
                          '',
                      )
                      return (
                        <tr key={itemKey(item)}>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              {productImage ? (
                                <img src={productImage} alt="" className="size-9 shrink-0 rounded-lg border border-neutral-100 object-cover" />
                              ) : (
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-50 text-neutral-300 ring-1 ring-neutral-100">
                                  <Package className="size-4" aria-hidden="true" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-medium text-neutral-900">{product.name}</p>
                                {selection?.variantName && <p className="text-xs text-neutral-500">{selection.variantName}{selection.variantCode ? ` / ${selection.variantCode}` : ''}</p>}
                                <p className="truncate text-[0.7rem] text-neutral-400">SKU: {selection?.sku || '—'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-neutral-900">
                            {formatCurrency(unitPrice)}
                            <span className="ml-1 text-[0.62rem] font-normal text-neutral-400">/ {unit}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="mx-auto flex w-fit items-center rounded-lg border border-neutral-200 p-0.5 text-neutral-500">
                              <button
                                type="button"
                                onClick={() => setPickerQuantity(product, quantity - 1, item.variantId)}
                                disabled={quantity <= 1}
                                className="flex size-6 items-center justify-center rounded-md transition-colors hover:bg-neutral-50 disabled:opacity-30"
                                aria-label={`Reduce ${product.name}`}
                              >
                                <Minus className="size-3.5" aria-hidden="true" />
                              </button>
                              <WholeNumberInput
                                value={quantity}
                                onChange={(event) => setPickerQuantity(product, event.target.value, item.variantId)}
                                className="w-9 min-w-0 bg-transparent text-center text-xs font-semibold text-neutral-900 focus:outline-none"
                                aria-label={`${product.name} quantity`}
                              />
                              <button
                                type="button"
                                onClick={() => setPickerQuantity(product, quantity + 1, item.variantId)}
                                className="flex size-6 items-center justify-center rounded-md transition-colors hover:bg-neutral-50"
                                aria-label={`Add ${product.name}`}
                              >
                                <Plus className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                          <td data-line-amount className="px-3 py-2.5 text-right font-semibold text-neutral-900">
                            {isInclusiveLine ? formatCurrencyExact(lineTotal) : formatCurrency(lineTotal)}
                            {isInclusiveLine && <span className="block text-[0.62rem] font-normal text-neutral-400">before tax · price incl. GST</span>}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setPickerQuantity(product, 0, item.variantId)}
                              className="rounded-lg p-1.5 text-red-600 transition-colors hover:bg-red-50"
                              aria-label={`Remove ${product.name}`}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>

          {/* RIGHT: totals / payment / order-details cards (compact type) */}
          <div className="space-y-3 text-xs lg:self-start">
            {/* Order Totals */}
            <div className="rounded-2xl border border-neutral-100 p-3.5">
              <h3 className="text-[0.7rem] font-semibold uppercase tracking-wide text-neutral-400">Order Totals</h3>
              <div className="mt-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Subtotal</span>
                  <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Discount</span>
                  <span className={`font-medium ${totals.discountAmount > 0 ? 'text-red-600' : 'text-neutral-900'}`}>
                    {totals.discountAmount > 0 ? `-${formatCurrencyExact(totals.discountAmount)}` : formatCurrency(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Tax / GST</span>
                  <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                </div>
                {supplyType === 'intra_state' && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500">CGST</span>
                      <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.cgstAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500">SGST</span>
                      <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.sgstAmount)}</span>
                    </div>
                  </>
                )}
                {supplyType === 'inter_state' && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-500">IGST</span>
                    <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.gstAmount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-neutral-100 pt-1.5">
                  <span className="font-semibold text-neutral-900">Current Order Total</span>
                  <span className="font-semibold text-neutral-900">{formatCurrencyExact(totals.total)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Previous Balance</span>
                  <span className="font-medium text-neutral-900">{formatCurrency(previousBalance)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-neutral-100 pt-1.5">
                  <span className="font-semibold text-neutral-900">Grand Payable</span>
                  <span className="text-sm font-bold text-primary-700">{formatCurrency(grandPayable)}</span>
                </div>
              </div>
            </div>

            {/* Payment Summary */}
            <div className="rounded-2xl border border-neutral-100 p-3.5">
              <h3 className="text-[0.7rem] font-semibold uppercase tracking-wide text-neutral-400">Payment Summary</h3>
              <div className="mt-2.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Order Amount</span>
                  <span className="font-medium text-neutral-900">{formatCurrencyExact(totals.total)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500">Paid Amount</span>
                  <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-surface pl-2 pr-1">
                    <span className="text-[0.7rem] text-neutral-400">₹</span>
                    <NumericInput
                      type="number"
                      min="0"
                      step="any"
                      value={paidAmount}
                      onChange={(event) => setPaidAmount(event.target.value)}
                      onBlur={(event) => {
                        const next = Math.max(0, money(event.target.value))
                        setPaidAmount(next ? String(next) : '')
                      }}
                      aria-label="Paid amount"
                      className="h-7 w-28 bg-transparent text-right text-xs font-semibold text-neutral-900 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-neutral-100 pt-2">
                  <span className="font-semibold text-neutral-900">Remaining Balance</span>
                  <span className={`text-sm font-bold ${remainingBalance > 0 ? 'text-red-600' : 'text-primary-700'}`}>
                    {formatCurrency(Math.max(remainingBalance, 0))}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Payment Status</span>
                  <span className="font-semibold text-neutral-900">{formatPaymentStatus(previewPaymentStatus)}</span>
                </div>
                <p className="text-[0.68rem] text-neutral-400">
                  Payment is recorded against the order after it is placed.
                </p>
              </div>
            </div>

            {/* Order Details */}
            <div className="rounded-2xl border border-neutral-100 p-3.5">
              <h3 className="text-[0.7rem] font-semibold uppercase tracking-wide text-neutral-400">Order Details</h3>
              <div className="mt-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500">Delivery Date</span>
                  <span className="text-right font-medium text-neutral-900">
                    {deliveryDate ? new Date(deliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500">Warehouse</span>
                  <span className="text-right font-medium text-neutral-900">{warehouseName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500">Payment Type</span>
                  <span className="text-right font-medium text-neutral-900">{paymentTypeLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500">Delivery Method</span>
                  <span className="text-right font-medium text-neutral-900">Takeaway / Self Pickup</span>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </Modal>

      <UnsavedChangesModal isOpen={isLeaveModalOpen} onStay={cancelLeave} onLeave={confirmLeave} />
    </div>
  )
}
