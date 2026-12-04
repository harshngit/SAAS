import { apiClient, HEAVY_WRITE_TIMEOUT_MS } from './client'

// Order Invoice / payment Receipt: WhatsApp history + manual (re)send, and the authenticated PDFs.
// Automatic sends are done by the backend - nothing here triggers or repeats them.
//
//   GET  /orders/{id}/whatsapp                                { available, unavailable_reason, messages[] }
//   POST /orders/{id}/whatsapp/invoice                        optional { invoice_id }; no body = latest invoice
//   POST /orders/{id}/whatsapp/receipt                        { payment_id }
//   GET  /invoices/{invoiceId}/pdf                            the same PDF the invoice screens use
//   GET  /orders/{id}/payments/{paymentId}/receipt/pdf[?download=true]
//
// Message kinds: invoice (carries invoice_id), receipt (carries payment_id), and "bill" on old history rows only.
// A message with status "sent" means the provider ACCEPTED it - not delivered, not read.

function detailText(data) {
  if (!data) return ''
  if (typeof data === 'string') return data.trim().startsWith('<') ? '' : data.trim()
  const detail = data.detail ?? data.message ?? data.error
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((item) => item?.msg || (typeof item === 'string' ? item : '')).filter(Boolean).join(', ')
  if (detail && typeof detail === 'object') return detail.message || detail.msg || ''
  return ''
}

// Blob requests receive even a JSON error body as a Blob.
async function errorBody(error) {
  const data = error.response?.data
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    const text = await data.text()
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return data
}

export async function describeOrderWhatsAppError(error, fallback) {
  const status = error.response?.status
  if (!error.response) return 'Unable to reach the server. Please check your connection and try again.'
  const text = detailText(await errorBody(error))
  if (status === 401) return 'Your session has expired. Please sign in again.'
  if (status === 403) return text || 'This action is not available on your plan or for your role.'
  if (status === 503) return text || 'WhatsApp sending is not set up.'
  if (status >= 500) return fallback
  return text || fallback
}

function normalizeMessage(raw) {
  return {
    id: raw.id,
    paymentId: raw.payment_id || null,
    invoiceId: raw.invoice_id || null,
    kind: raw.kind || '',
    trigger: raw.trigger || '',
    status: String(raw.status || '').toLowerCase(),
    error: raw.error || '',
    toPhone: raw.to_phone || '',
    documentName: raw.document_name || '',
    createdAt: raw.created_at || null,
    sentAt: raw.sent_at || null,
  }
}

export async function getOrderWhatsApp(orderId) {
  try {
    const { data } = await apiClient.get(`/orders/${orderId}/whatsapp`)
    return {
      success: true,
      available: data?.available === true,
      unavailableReason: data?.unavailable_reason || '',
      messages: Array.isArray(data?.messages) ? data.messages.map(normalizeMessage) : [],
    }
  } catch (error) {
    return {
      success: false,
      error: await describeOrderWhatsAppError(error, 'Unable to load WhatsApp status. Please try again.'),
    }
  }
}

async function send(path, body, { fallback, notFound }) {
  try {
    const { data } = await apiClient.post(path, body, { timeout: HEAVY_WRITE_TIMEOUT_MS })
    return { success: true, message: normalizeMessage(data || {}) }
  } catch (error) {
    const status = error.response?.status
    return {
      success: false,
      status,
      error: status === 404 && notFound ? notFound : await describeOrderWhatsAppError(error, fallback),
    }
  }
}

// Without an invoiceId the backend picks the order's latest invoice.
export function sendOrderInvoice(orderId, invoiceId) {
  return send(`/orders/${orderId}/whatsapp/invoice`, invoiceId ? { invoice_id: invoiceId } : undefined, {
    fallback: 'Invoice could not be sent on WhatsApp.',
  })
}

// Legacy WhatsApp Bill UI — backend Bill endpoints removed when Invoice WhatsApp flow was introduced.
// export function sendOrderBill(orderId) {
//   return send(`/orders/${orderId}/whatsapp/bill`, undefined, { fallback: 'Bill could not be sent on WhatsApp.' })
// }

export function sendPaymentReceipt(orderId, paymentId) {
  return send(`/orders/${orderId}/whatsapp/receipt`, { payment_id: paymentId }, {
    fallback: 'Receipt could not be sent on WhatsApp.',
    notFound: 'The selected payment could not be found for this order.',
  })
}

async function fetchPdf(path, download, params) {
  const { data } = await apiClient.get(path, {
    responseType: 'blob',
    timeout: HEAVY_WRITE_TIMEOUT_MS,
    params: download ? { ...params, download: true } : params,
  })
  return data.type === 'application/pdf' ? data : new Blob([data], { type: 'application/pdf' })
}

function saveBlobUrl(url, filename) {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}

// View: the tab is opened synchronously inside the click (so it is not blocked as a popup) and pointed at the
// authenticated blob once it arrives. Protected URLs are never opened directly.
async function openPdf(path, { download, filename, params }) {
  const tab = download ? null : window.open('', '_blank')
  if (tab) {
    tab.opener = null
    tab.document.title = 'Loading PDF...'
  }
  try {
    const blob = await fetchPdf(path, download, params)
    const url = URL.createObjectURL(blob)
    if (tab && !tab.closed) tab.location.replace(url)
    else saveBlobUrl(url, filename)
    // Keep the object URL alive long enough for the new tab / download to read it.
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return { success: true, savedInstead: !download && !tab }
  } catch (error) {
    tab?.close()
    return {
      success: false,
      error: error.response?.status === 404
        ? 'This document could not be found for this order.'
        : await describeOrderWhatsAppError(error, 'Unable to load the PDF. Please try again.'),
    }
  }
}

const safeName = (value) => String(value || '').replace(/[^A-Za-z0-9._-]+/g, '-')

// Viewing only: downloads go through the existing downloadInvoicePdf (api/invoices.js).
export function viewInvoicePdf(invoice) {
  return openPdf(`/invoices/${invoice.id}/pdf`, {
    download: false,
    filename: `${safeName(invoice.invoiceNumber || invoice.id)}.pdf`,
    params: { format: 'detailed' },
  })
}

// Legacy WhatsApp Bill UI — backend Bill endpoints removed when Invoice WhatsApp flow was introduced.
// export function openOrderBill(order, { download = false } = {}) {
//   return openPdf(`/orders/${order.id}/bill/pdf`, {
//     download,
//     filename: `Bill-${safeName(order.orderNumber || order.id)}.pdf`,
//   })
// }

export function openPaymentReceipt(order, payment, { download = false } = {}) {
  return openPdf(`/orders/${order.id}/payments/${payment.id}/receipt/pdf`, {
    download,
    filename: `Receipt-${safeName(order.orderNumber || order.id)}-${safeName(payment.receiptNumber || payment.id)}.pdf`,
  })
}
