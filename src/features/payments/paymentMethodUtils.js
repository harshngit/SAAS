export const paymentMethodOptions = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'cod', label: 'Cash on Delivery' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
  // Added with the Excel picklist. The backend reports each of these under its group
  // (Google Pay / PhonePe / Paytm -> UPI, Credit / Debit Card -> Card, NEFT/RTGS/IMPS -> Bank Transfer,
  // Credit Account -> Credit), so none of them needs its own report filter entry or extra detail fields.
  // "neft/rtgs/imps" is a value the backend's own payment-method grouping recognises and that fits the
  // 20-character limit of an order's payment_type.
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'debit_card', label: 'Debit Card' },
  { value: 'google_pay', label: 'Google Pay' },
  { value: 'phonepe', label: 'PhonePe' },
  { value: 'paytm', label: 'Paytm' },
  { value: 'neft/rtgs/imps', label: 'Bank Transfer (NEFT/RTGS/IMPS)' },
  { value: 'credit_account', label: 'Credit Account' },
]

// Report / list filters stay at group level: the backend groups the methods above before filtering.
export const paymentMethodFilterOptions = paymentMethodOptions.slice(0, 6)

export function normalizePaymentMethod(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '_')
}

export function getPaymentMethodFlags(paymentMethod) {
  const method = normalizePaymentMethod(paymentMethod)

  return {
    method,
    showUpiFields: method === 'upi',
    showCardFields: method === 'card',
    showCashFields: method === 'cash',
    showCodFields: method === 'cod',
    showReferenceField: method === 'upi' || method === 'card' || method === 'bank_transfer' || method === 'cheque',
    requiresPendingStatus: method === 'cod',
  }
}

export function sanitizePaymentDetails(paymentMethod, details = {}) {
  const flags = getPaymentMethodFlags(paymentMethod)
  const cleaned = {}

  if (flags.showUpiFields && details.upiId) cleaned.upiId = details.upiId
  if (flags.showReferenceField && details.transactionReference) cleaned.transactionReference = details.transactionReference
  if (flags.showCardFields && details.cardType) cleaned.cardType = details.cardType
  if (flags.showCardFields && details.cardLastFour) cleaned.cardLastFour = details.cardLastFour
  if (flags.showCashFields && details.amountReceived !== undefined && details.amountReceived !== '') {
    cleaned.amountReceived = details.amountReceived
  }
  if (flags.showCodFields && details.collectionInstructions) cleaned.collectionInstructions = details.collectionInstructions
  if (flags.requiresPendingStatus) cleaned.paymentStatus = details.paymentStatus || 'pending'

  return cleaned
}
