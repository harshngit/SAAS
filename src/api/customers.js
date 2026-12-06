import { useAuthStore } from '../store/authStore'
import { toDateOnly } from '../utils/dateOnly'
import { getPagedData } from './paging'
import { apiClient } from './client'
import { getFileUrl } from './files'
import { resolveCustomerGst } from '../utils/customer'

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

function authHeader() {
  const accessToken = useAuthStore.getState().authTokens?.access_token
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
}

// Customer Since / Date of Birth / Anniversary are calendar dates, not moments in time. They are sent and read as
// "YYYY-MM-DD" with no timezone maths, so the day the person picked is the day that is stored and shown, on every
// save. (The old local-midnight -> UTC conversion moved the date one day back each time it was saved.)
// Records already saved by that version (e.g. "...T18:30:00Z") are read back as the day that was picked.
function toDateOnlyPayload(value) {
  return toDateOnly(value) || undefined
}

export function parseMapsCoordinates(value) {
  if (!value) return null

  const text = String(value).trim()

  const plainMatch = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (plainMatch) {
    return { lat: Number(plainMatch[1]), lng: Number(plainMatch[2]) }
  }

  const urlMatch = text.match(/[@=](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
  if (urlMatch) {
    return { lat: Number(urlMatch[1]), lng: Number(urlMatch[2]) }
  }

  return null
}

function toStringArray(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  if (!value) return []

  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function isFileUrl(value) {
  return /^https?:\/\//i.test(String(value || '').trim())
}

function isFileId(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '').trim())
}

function toFileUrl(value) {
  return isFileUrl(value) || isFileId(value) ? getFileUrl(value) : ''
}

function toFileUrlArray(value) {
  const values = Array.isArray(value) ? value : toStringArray(value)
  return values.map(toFileUrl).filter(Boolean)
}

// Writing documents in the sectioned profile body only accepts a raw file_id (per
// CustomerProfileIn.documents) - never a URL. isFileId() naturally rejects a plain filename
// string (what an already-attached, untouched document looks like in formData), so only a
// genuinely staged new upload ever makes it through here. Live-verified the backend silently
// ignores `null`/`[]` in this section (ie. it cannot detach a slot) - clearing an attached
// document has to go through DELETE /customers/{id}/documents/{document_id} instead.
function toFileIdField(value) {
  return isFileId(value) ? String(value).trim() : undefined
}

// An untouched "other documents" field is a display string ("2 file(s)"); only a real array -
// staged new ids, or `[]` to explicitly clear everything - should be sent.
function toFileIdArrayField(value) {
  if (!Array.isArray(value)) return undefined
  return value.map((item) => (isFileId(item) ? String(item).trim() : null)).filter((item) => item !== null)
}

function normalizeUploadedDocument(document) {
  if (!document) return document

  return {
    ...document,
    url: getFileUrl(document),
  }
}

// The API takes a "sectioned" body (basic_information, contact_information, address_information, ...).
// CustomerForm keeps working with a flat camelCase shape, so this is the only place that knows the split.
// The customer profile image lives at basic_information.profile_image_id (a raw file_id from
// POST /files/upload). A freshly uploaded id is sent; an explicit '' clears it; an untouched
// value (a display URL after normalize) is left alone so a plain edit never wipes the image.
function toProfileImageField(payload) {
  const raw = payload.profileImage ?? payload.profile_image_id ?? payload.profile_image
  if (isFileId(raw)) return String(raw).trim()
  if (raw === '') return ''
  return undefined
}

function buildCustomerRequestBody(payload) {
  const customerName = (payload.customerName || payload.name || '').trim()
  const coordinates = parseMapsCoordinates(payload.googleMapsLocation || payload.google_maps_location)
  const profileImageId = toProfileImageField(payload)
  // Documents are attached the same way whether the customer is brand-new or already exists:
  // upload with POST /files/upload, then send the returned file_id here (per the backend's
  // DocumentsSection contract). A field is included only when there's something to write - a
  // new id, an explicit `null` to clear a slot, or `[]` to clear other_document_ids - so an
  // untouched field (still holding its display filename/string) never overwrites what's on file.
  const documentsRaw = {
    gst_certificate_id: toFileIdField(payload.gstCertificate),
    pan_card_id: toFileIdField(payload.panCard),
    business_registration_certificate_id: toFileIdField(payload.businessRegistrationCertificate),
    address_proof_id: toFileIdField(payload.addressProof),
    purchase_agreement_id: toFileIdField(payload.purchaseAgreement),
    other_document_ids: toFileIdArrayField(payload.otherDocuments),
  }
  const documents = Object.fromEntries(
    Object.entries(documentsRaw).filter(([, value]) => value !== undefined),
  )

  const requestBody = {
    basic_information: {
      // customer_type (Individual/Business/...), industry, and customer_category are three
      // genuinely separate backend fields (all sent below) - customer_type must NEVER fall back
      // to payload.category, which is customer_category's own value under another name and
      // would silently save the wrong field.
      customer_type: payload.customerType || payload.type || '',
      customer_name: customerName,
      legal_business_name: (payload.legalBusinessName || payload.businessName || customerName || '').trim(),
      display_name: (payload.displayName || '').trim(),
      industry: payload.industry || '',
      customer_category: payload.customerCategory || '',
      customer_since: toDateOnlyPayload(payload.customerSince || payload.customer_since),
      status: payload.status || 'active',
      ...(profileImageId !== undefined ? { profile_image_id: profileImageId } : {}),
    },
    contact_information: {
      primary_contact_person: (payload.primaryContactPerson || payload.primary_contact_person || '').trim(),
      designation: payload.designation || '',
      mobile_number: (payload.mobileNumber || payload.phone || '').trim(),
      alternate_mobile_number: payload.alternateMobileNumber || '',
      email_address: payload.email?.trim().toLowerCase() || '',
      website: payload.website || '',
    },
    address_information: {
      billing_address: payload.billingAddress?.trim() || '',
      shipping_address: payload.shippingAddress?.trim() || payload.deliveryAddress?.trim() || payload.billingAddress?.trim() || '',
      city: payload.city || '',
      state: payload.state || '',
      country: payload.country || '',
      pin_zip_code: payload.pinZipCode || '',
      ...(coordinates
        ? { google_maps_location: { latitude: coordinates.lat, longitude: coordinates.lng } }
        : {}),
    },
    business_tax_information: {
      gstin_tax_id: (payload.gstNumber || payload.gst_number || '').trim().toUpperCase(),
      pan_business_registration_no: payload.panBusinessRegistrationNo || '',
      tax_exempt: Boolean(payload.taxExempt),
      tax_category: payload.taxCategory || '',
      currency: payload.currency || '',
    },
    payment_information: {
      payment_terms: payload.paymentTerms || '',
      credit_limit: Number(payload.creditLimit) || 0,
      opening_balance: Number(payload.openingBalance) || 0,
      preferred_payment_method: payload.preferredPaymentMethod || '',
      upi_id: payload.upiId || '',
      bank_name: payload.bankName || '',
      account_number: payload.accountNumber || '',
      ifsc_swift_code: payload.ifscSwiftCode || '',
    },
    sales_crm_information: {
      // Live-verified: the backend looks this up as a real user id even when the value is an
      // empty string, and rejects it ("not a user in your firm") - unlike other optional fields,
      // it has to be omitted entirely (undefined drops out of JSON.stringify) rather than sent as ''.
      sales_representative_id: payload.assignedSalesOfficerId || payload.assigned_sales_officer_id || undefined,
      lead_source: payload.leadSource || '',
      territory: payload.territory || '',
      customer_priority: payload.customerPriority || '',
      preferred_communication: toStringArray(payload.preferredCommunication),
      customer_tags: toStringArray(payload.customerTags),
    },
    social_media_online_presence: {
      facebook_url: payload.facebook || '',
      instagram_url: payload.instagram || '',
      linkedin_url: payload.linkedin || '',
      x_twitter_url: payload.twitter || '',
      youtube_url: payload.youtube || '',
    },
    additional_information: {
      date_of_birth: toDateOnlyPayload(payload.dateOfBirth),
      anniversary_date: toDateOnlyPayload(payload.anniversaryDate),
      referral_customer_id: payload.referralCustomer || '',
      loyalty_number: payload.loyaltyNumber || '',
      notes: payload.notes?.trim() || '',
    },
  }

  if (Object.keys(documents).length > 0) {
    requestBody.documents = documents
  }

  return requestBody
}

// GET/POST/PATCH all return the same "sectioned" customer profile — flatten it back to the
// camelCase shape CustomerForm/CustomerDetail/CustomerEdit already know how to read.
function normalizeSectionedCustomer(data) {
  if (!data) return data

  const basic = data.basic_information || {}
  const contact = data.contact_information || {}
  const address = data.address_information || {}
  const businessTax = data.business_tax_information || {}
  const paymentInfo = data.payment_information || {}
  const salesCrm = data.sales_crm_information || {}
  const social = data.social_media_online_presence || {}
  const documents = data.documents || {}
  const additional = data.additional_information || {}
  const financial = data.financial_summary || {}
  const salesSummary = data.sales_summary || {}
  const mapsLocation = address.google_maps_location || {}
  const hasCoordinates = typeof mapsLocation.latitude === 'number' && typeof mapsLocation.longitude === 'number'

  return {
    id: data.id,
    customerId: data.customer_id,
    organizationId: data.organization_id,

    customerType: basic.customer_type || '',
    customerName: basic.customer_name || '',
    name: basic.customer_name || '',
    legalBusinessName: basic.legal_business_name || '',
    businessName: basic.legal_business_name || basic.customer_name || '',
    displayName: basic.display_name || '',
    industry: basic.industry || '',
    customerCategory: basic.customer_category || '',
    category: basic.customer_category || '',
    customerSince: toDateOnly(basic.customer_since),
    status: basic.status || (data.is_active === false ? 'inactive' : 'active'),
    profileImageId: basic.profile_image_id || '',
    profileImage: getFileUrl(basic.profile_image_id),

    primaryContactPerson: contact.primary_contact_person || '',
    designation: contact.designation || '',
    mobileNumber: contact.mobile_number || '',
    phone: contact.mobile_number || '',
    alternateMobileNumber: contact.alternate_mobile_number || '',
    email: contact.email_address || '',
    website: contact.website || '',

    billingAddress: address.billing_address || '',
    shippingAddress: address.shipping_address || '',
    deliveryAddress: address.shipping_address || '',
    city: address.city || '',
    state: address.state || '',
    country: address.country || '',
    pinZipCode: address.pin_zip_code || '',
    googleMapsLocation: hasCoordinates ? `${mapsLocation.latitude}, ${mapsLocation.longitude}` : '',
    mapsLatitude: mapsLocation.latitude,
    mapsLongitude: mapsLocation.longitude,

    gstNumber: resolveCustomerGst(businessTax.gstin_tax_id),
    panBusinessRegistrationNo: businessTax.pan_business_registration_no || '',
    taxExempt: Boolean(businessTax.tax_exempt),
    taxCategory: businessTax.tax_category || '',
    currency: businessTax.currency || '',

    paymentTerms: paymentInfo.payment_terms || '',
    creditLimit: paymentInfo.credit_limit ?? 0,
    openingBalance: paymentInfo.opening_balance ?? 0,
    preferredPaymentMethod: paymentInfo.preferred_payment_method || '',
    upiId: paymentInfo.upi_id || '',
    bankName: paymentInfo.bank_name || '',
    accountNumber: paymentInfo.account_number || '',
    ifscSwiftCode: paymentInfo.ifsc_swift_code || '',

    assignedSalesOfficerId: salesCrm.sales_representative_id || '',
    assignedSalesOfficer: salesCrm.sales_representative || null,
    leadSource: salesCrm.lead_source || '',
    territory: salesCrm.territory || '',
    customerPriority: salesCrm.customer_priority || '',
    preferredCommunication: (salesCrm.preferred_communication || []).join(', '),
    customerTags: (salesCrm.customer_tags || []).join(', '),

    facebook: social.facebook_url || '',
    instagram: social.instagram_url || '',
    linkedin: social.linkedin_url || '',
    twitter: social.x_twitter_url || '',
    youtube: social.youtube_url || '',

    gstCertificate: getFileUrl(documents.gst_certificate_id || documents.gst_certificate_url),
    panCard: getFileUrl(documents.pan_card_id || documents.pan_card_url),
    businessRegistrationCertificate: getFileUrl(documents.business_registration_certificate_id || documents.business_registration_certificate_url),
    addressProof: getFileUrl(documents.address_proof_id || documents.address_proof_url),
    purchaseAgreement: getFileUrl(documents.purchase_agreement_id || documents.purchase_agreement_url),
    otherDocuments: toFileUrlArray(documents.other_document_ids || documents.other_document_urls),
    documentIds: documents,

    dateOfBirth: toDateOnly(additional.date_of_birth),
    anniversaryDate: toDateOnly(additional.anniversary_date),
    referralCustomer: additional.referral_customer_id || '',
    loyaltyNumber: additional.loyalty_number || '',
    notes: additional.notes || '',

    outstandingBalance: financial.outstanding_balance ?? 0,
    totalBilled: financial.total_billed ?? 0,
    totalReceived: financial.total_received ?? 0,
    availableCredit: financial.available_credit ?? 0,

    totalOrders: salesSummary.total_orders ?? 0,
    totalPurchases: salesSummary.total_purchases ?? 0,
    lastPurchaseDate: salesSummary.last_purchase_date,
    customerLifetimeValue: salesSummary.customer_lifetime_value ?? 0,

    isActive: data.is_active,
    is_active: data.is_active,
    createdAt: data.created_at,
    created_at: data.created_at,
    updatedAt: data.updated_at,
    updated_at: data.updated_at,
  }
}

export async function createCustomer(payload) {
  try {
    const requestBody = buildCustomerRequestBody(payload)

    const { data } = await apiClient.post('/customers', requestBody, {
      headers: authHeader(),
    })

    return { success: true, customer: normalizeSectionedCustomer(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to create customer. Please try again.',
    )

    return { success: false, error: message, status: error.response?.status }
  }
}

export async function updateCustomer(customerId, payload) {
  try {
    const { data } = await apiClient.patch(`/customers/${customerId}`, buildCustomerRequestBody(payload), {
      headers: authHeader(),
    })

    // Documents the person removed in the form are deleted only now - after the update itself went through. A document
    // that is already gone (404) counts as removed. If one cannot be deleted the customer IS saved, but the form stays
    // open with that message so the person can try again. No status is returned on purpose: a refused status would make
    // the form delete the new uploads that this update already attached.
    const removedIds = Array.isArray(payload?.removedDocumentIds) ? payload.removedDocumentIds.filter(Boolean) : []
    if (removedIds.length > 0) {
      const outcomes = await Promise.all(removedIds.map((documentId) => deleteCustomerDocument(customerId, documentId)))
      const failed = outcomes.find((outcome) => !outcome.success && outcome.status !== 404)
      if (failed) {
        return { success: false, error: `Customer saved, but a document could not be removed: ${failed.error}` }
      }
    }

    return { success: true, customer: normalizeSectionedCustomer(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to update customer. Please try again.',
    )

    return { success: false, error: message, status: error.response?.status }
  }
}

export async function listCustomers(params = {}) {
  try {
    // page_size defaults to the backend's own documented max (100) unless the caller explicitly
    // paginates - CustomerList.jsx does its own client-side search/filter/pagination over the
    // full result set (same model it used before this endpoint started paginating), so this
    // keeps that working rather than silently truncating to the backend's own default of 10.
    const queryParams = { page_size: params.page_size || 100 }
    if (params.page !== undefined) queryParams.page = params.page

    if (params.search) queryParams.search = params.search
    if (params.category) queryParams.category = params.category
    if (params.is_active !== undefined && params.is_active !== null) queryParams.is_active = params.is_active
    if (params.assigned_sales_officer_id) queryParams.assigned_sales_officer_id = params.assigned_sales_officer_id
    // Only customers who currently owe money (used by the "Collect Payment" flow).
    if (params.has_outstanding !== undefined && params.has_outstanding !== null) {
      queryParams.has_outstanding = params.has_outstanding
    }
    if (params.sort_by) queryParams.sort_by = params.sort_by
    if (params.sort_order) queryParams.sort_order = params.sort_order

    const data = await getPagedData(apiClient, '/customers', { headers: authHeader(), params: queryParams }, params.page === undefined && params.page_size === undefined)

    // GET /customers now returns a paginated { items, total, page, page_size, total_pages }
    // wrapper instead of a bare array - read `items`, falling back to a bare array for safety.
    const customers = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
    return { success: true, customers, total: data?.total ?? customers.length }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load customers. Please try again.',
    )

    return { success: false, error: message }
  }
}

// The most that can still be collected from a customer: outstanding balance less the collections that are still awaiting
// admin approval. The API names it `collectable_amount` (on the customer list rows); the single-customer response
// carries the two figures it is made of (financial_summary), so the same number is read from there when the field is absent.
export async function getCustomerCollectable(customerId) {
  try {
    const { data } = await apiClient.get(`/customers/${customerId}`, {
      headers: authHeader(),
    })
    const financial = data?.financial_summary || {}
    const outstanding = Number(financial.outstanding_balance ?? data?.outstanding_balance) || 0
    const awaitingApproval = Number(financial.unreconciled_collection_amount ?? data?.unreconciled_collection_amount) || 0
    const explicit = data?.collectable_amount ?? financial.collectable_amount
    const collectable = explicit !== undefined && explicit !== null
      ? Number(explicit) || 0
      : Math.max(0, Math.round((outstanding - awaitingApproval) * 100) / 100)

    return { success: true, collectable, outstanding, awaitingApproval }
  } catch {
    return { success: false }
  }
}

export async function getCustomer(customerId) {
  try {
    const { data } = await apiClient.get(`/customers/${customerId}`, {
      headers: authHeader(),
    })

    return { success: true, customer: normalizeSectionedCustomer(data) }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load customer details. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function deleteCustomer(customerId) {
  try {
    await apiClient.delete(`/customers/${customerId}`, {
      headers: authHeader(),
    })

    return { success: true }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to delete customer. Please try again.',
    )

    return { success: false, error: message }
  }
}

// Read-only: resolves the customer's document id fields (gst_certificate_id, etc.) into full
// {id, document_type, name, content_type, size, url, uploaded_at} records. Writing documents no
// longer goes through a dedicated endpoint - upload with POST /files/upload (api/files.js
// uploadFile/uploadFiles) and attach the returned file_id via updateCustomer's `documents` section.
export async function listCustomerDocuments(customerId, documentType) {
  try {
    const { data } = await apiClient.get(`/customers/${customerId}/documents`, {
      headers: authHeader(),
      params: documentType ? { document_type: documentType } : undefined,
    })

    return { success: true, documents: Array.isArray(data) ? data.map(normalizeUploadedDocument) : [] }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load customer documents. Please try again.',
    )

    return { success: false, error: message }
  }
}

// Attaching a document via PATCH /customers/{id} (documents.{field}_id = a new file_id or full
// /files/upload URL) works fine and is what CustomerForm uses. Detaching one is the one case that
// doesn't: PATCHing that same field to `null`/`[]` to clear it is silently ignored by the backend
// (re-verified live) - the value stays whatever it was. So removal still goes through this
// dedicated endpoint, purely because there's no working PATCH-based way to clear the slot.
export async function deleteCustomerDocument(customerId, documentId) {
  try {
    await apiClient.delete(`/customers/${customerId}/documents/${documentId}`, {
      headers: authHeader(),
    })

    return { success: true }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to delete this document. Please try again.',
    )

    return { success: false, error: message, status: error.response?.status }
  }
}

export async function recordCustomerPayment(customerId, payload) {
  try {
    const requestBody = {
      amount: Number(payload.amount),
      payment_mode: payload.paymentMode || payload.payment_mode || 'cash',
      reference: payload.reference || '',
      note: payload.note || '',
      order_id: payload.orderId || payload.order_id || '',
      invoice_id: payload.invoiceId || payload.invoice_id || '',
      received_on: payload.receivedOn || payload.received_on || new Date().toISOString(),
    }

    if (payload.upiId || payload.upi_id) requestBody.upi_id = payload.upiId || payload.upi_id
    if (payload.transactionReference || payload.transaction_reference) {
      requestBody.transaction_reference = payload.transactionReference || payload.transaction_reference
    }
    if (payload.cardType || payload.card_type) requestBody.card_type = payload.cardType || payload.card_type
    if (payload.cardLastFour || payload.card_last_four) {
      requestBody.card_last_four = payload.cardLastFour || payload.card_last_four
    }
    if (payload.collectionInstructions || payload.collection_instructions) {
      requestBody.collection_instructions = payload.collectionInstructions || payload.collection_instructions
    }
    if (payload.paymentStatus || payload.payment_status) {
      requestBody.payment_status = payload.paymentStatus || payload.payment_status
    }

    const { data } = await apiClient.post(`/customers/${customerId}/payments`, requestBody, {
      headers: authHeader(),
    })

    return { success: true, customer: data }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to record customer payment. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function getCustomerPayments(customerId) {
  try {
    const { data } = await apiClient.get(`/customers/${customerId}/payments`, {
      headers: authHeader(),
    })

    return { success: true, payments: Array.isArray(data) ? data : data?.payments || [] }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load customer payments. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function getCustomerAccountStatement(customerId, params = {}) {
  try {
    const queryParams = {}
    if (params.dateFrom || params.date_from) queryParams.date_from = params.dateFrom || params.date_from
    if (params.dateTo || params.date_to) queryParams.date_to = params.dateTo || params.date_to

    const { data } = await apiClient.get(`/customers/${customerId}/account-statement`, {
      headers: authHeader(),
      params: queryParams,
    })

    const summary = data?.summary || {}
    const ageing = data?.ageing || {}

    return {
      success: true,
      ledger: {
        summary: {
          totalBilled: summary.total_billed ?? 0,
          totalReceived: summary.total_received ?? 0,
          openingBalance: summary.opening_balance ?? 0,
          outstanding: summary.outstanding ?? 0,
          creditLimit: summary.credit_limit ?? 0,
          availableCredit: summary.available_credit ?? 0,
          overdueAmount: summary.overdue_amount ?? summary.overdue ?? 0,
        },
        ageing: {
          '0-30': ageing['0_30'] ?? 0,
          '31-60': ageing['31_60'] ?? 0,
          '61-90': ageing['61_90'] ?? 0,
          '90+': ageing['90_plus'] ?? 0,
        },
        transactions: (Array.isArray(data?.transactions) ? data.transactions : []).map((entry) => ({
          type: entry.type,
          date: entry.date,
          description: entry.description || '',
          referenceNumber: entry.reference_number || '',
          debit: entry.debit ?? 0,
          credit: entry.credit ?? 0,
          balance: entry.balance_after ?? entry.balance ?? 0,
          dueDate: entry.due_date || null,
          status: entry.status || '',
        })),
      },
    }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to load customer account statement. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function getCustomerPaymentReceipt(customerId, paymentId) {
  try {
    const { data } = await apiClient.get(`/customers/${customerId}/payments/receipt/${paymentId}`, {
      headers: authHeader(),
    })

    return { success: true, receipt: data?.url || data?.receipt_url || data }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to download customer payment receipt. Please try again.',
    )

    return { success: false, error: message }
  }
}

export async function voidCustomerPayment(customerId, paymentId) {
  try {
    const { data } = await apiClient.delete(`/customers/${customerId}/payments/${paymentId}`, {
      headers: authHeader(),
    })

    return { success: true, customer: data }
  } catch (error) {
    const errorData = error.response?.data
    const message = formatApiError(
      errorData?.detail || errorData?.message || errorData?.error || errorData,
      'Unable to void customer payment. Please try again.',
    )

    return { success: false, error: message }
  }
}
