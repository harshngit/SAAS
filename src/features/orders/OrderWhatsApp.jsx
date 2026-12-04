import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Eye, MessageCircle, RotateCw, Send } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import { useToast } from '../../components/ui/toastContext'
import {
  getOrderWhatsApp,
  openOrderBill,
  openPaymentReceipt,
  sendOrderBill,
  sendPaymentReceipt,
} from '../../api/orderWhatsapp'
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format'
import { formatPaymentMode } from '../collections/collectionHelpers'

// "sent" = accepted by the provider. There is no delivery / read tracking, so those words are never used.
const STATUS_META = {
  sent: { label: 'Sent', variant: 'info' },
  failed: { label: 'Failed', variant: 'danger' },
  skipped: { label: 'Skipped', variant: 'warning' },
  queued: { label: 'Queued', variant: 'neutral' },
}
const KIND_LABEL = { bill: 'Bill', receipt: 'Receipt' }
const TRIGGER_LABEL = { auto: 'Automatic', manual: 'Manual' }
const BILL_BLOCKED_STATUSES = ['draft', 'cancelled', 'awaiting_approval']
const VOID_PAYMENT_STATUSES = ['void', 'voided', 'cancelled', 'failed', 'rejected']
// The backend sends automatically on a background thread: look once more shortly after an action (no polling).
const FOLLOW_UP_DELAY_MS = 6000

const NOTICE_CLASS = {
  success: 'border-primary-100 bg-primary-50 text-primary-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-100 bg-red-50 text-red-700',
}

// A payment date picked without a time is stored as midnight UTC: that is a calendar date, so no time is shown
// (converting it would print the viewer's UTC offset, e.g. "5:30 AM"). Real timestamps show local date and time.
const DATE_AT_MIDNIGHT = /^(\d{4}-\d{2}-\d{2})(?:T00:00(?::00(?:\.0+)?)?(?:Z|\+00:00)?)?$/
const paymentDate = (value) => {
  const dateOnly = String(value || '').match(DATE_AT_MIDNIGHT)
  return dateOnly ? formatDate(dateOnly[1]) : formatDateTime(value)
}
const sentence = (text) => (text && !/[.!?]$/.test(text) ? `${text}.` : text)

// What to tell the person after a manual send returned a message row.
function outcomeNotice(kind, message) {
  const name = KIND_LABEL[kind]
  const reason = sentence(message.error)
  if (message.status === 'sent') return { tone: 'success', text: `${name} sent on WhatsApp.` }
  if (message.status === 'queued') return { tone: 'success', text: `${name} queued for WhatsApp.` }
  if (message.status === 'skipped') return { tone: 'warning', text: `${name} was not sent. ${reason || 'No reason was given.'}` }
  return { tone: 'error', text: `${name} could not be sent on WhatsApp.${reason ? ` ${reason}` : ''}` }
}

function ActionButton({ icon: Icon, busy, children, ...props }) {
  return (
    <button type="button" className="od-button" {...props}>
      {busy ? <RotateCw size={12} className="animate-spin" aria-hidden="true" /> : <Icon size={12} aria-hidden="true" />}
      {children}
    </button>
  )
}

export default function OrderWhatsApp({ order, canSend, refreshSignal = 0 }) {
  const { showToast } = useToast()
  const [state, setState] = useState({ loading: true, data: null, error: '' })
  const [busy, setBusy] = useState({})
  const [notice, setNotice] = useState(null)
  const inFlight = useRef(new Set())
  const latestRequest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latestRequest.current
    const result = await getOrderWhatsApp(order.id)
    if (request !== latestRequest.current) return
    setState((current) => (result.success
      ? { loading: false, data: result, error: '' }
      : { loading: false, data: current.data, error: result.error }))
  }, [order.id])

  useEffect(() => {
    load()
    if (!refreshSignal) return undefined
    const timer = setTimeout(load, FOLLOW_UP_DELAY_MS)
    return () => clearTimeout(timer)
  }, [load, refreshSignal])

  useEffect(() => () => { latestRequest.current += 1 }, [])

  // One request per button at a time; the ref closes the double-click gap before React re-renders.
  const run = async (key, task) => {
    if (inFlight.current.has(key)) return
    inFlight.current.add(key)
    setBusy((current) => ({ ...current, [key]: true }))
    try {
      await task()
    } finally {
      inFlight.current.delete(key)
      setBusy((current) => ({ ...current, [key]: false }))
    }
  }

  const handleSend = (key, kind, request) => run(key, async () => {
    setNotice(null)
    const result = await request()
    const next = result.success ? outcomeNotice(kind, result.message) : { tone: 'error', text: sentence(result.error) }
    setNotice(next)
    if (next.tone !== 'warning') {
      showToast({ title: 'WhatsApp', message: next.text, variant: next.tone === 'error' ? 'error' : 'success' })
    }
    await load()
  })

  const handlePdf = (key, open) => run(key, async () => {
    const result = await open()
    if (!result.success) {
      setNotice({ tone: 'error', text: sentence(result.error) })
      showToast({ title: 'PDF', message: result.error, variant: 'error' })
    } else if (result.savedInstead) {
      showToast({ title: 'PDF downloaded', message: 'Your browser blocked the new tab, so the PDF was downloaded instead.' })
    }
  })

  const data = state.data
  const available = data?.available === true
  const showSend = available && canSend
  const billBlocked = BILL_BLOCKED_STATUSES.includes(order.status)
  // Only payments recorded against this order have a receipt (the server answers 404 for any other).
  const payments = (order.payments || []).filter((payment) => payment.orderId === order.id)

  return (
    <section className="od-card" aria-label="WhatsApp">
      <div className="od-card-head">
        <h2><MessageCircle size={16} aria-hidden="true" />WhatsApp</h2>
        <button type="button" className="od-view-all" onClick={load}><RotateCw size={12} aria-hidden="true" />Refresh</button>
      </div>

      {state.loading && !data ? (
        <div role="status" aria-label="Loading WhatsApp status" className="mb-3 space-y-2">
          <div className="h-3 w-2/3 animate-pulse rounded bg-neutral-100" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-neutral-100" />
        </div>
      ) : state.error ? (
        <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${NOTICE_CLASS.error}`}>
          <span>{state.error}</span>
          <button type="button" className="od-button" onClick={load}>Retry</button>
        </div>
      ) : !available ? (
        <p className={`mb-3 rounded-lg border px-3 py-2 text-xs ${NOTICE_CLASS.warning}`}>
          {sentence(data?.unavailableReason || 'WhatsApp messages are not available')}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs font-semibold text-neutral-700">Order Bill</span>
        {showSend && (
          <ActionButton
            icon={Send}
            busy={busy.bill}
            disabled={busy.bill || billBlocked}
            title={billBlocked ? 'A bill cannot be sent for a draft, cancelled or unapproved order' : undefined}
            onClick={() => handleSend('bill', 'bill', () => sendOrderBill(order.id))}
          >
            Send Bill
          </ActionButton>
        )}
        <ActionButton icon={Eye} busy={busy.viewBill} disabled={busy.viewBill} onClick={() => handlePdf('viewBill', () => openOrderBill(order))}>
          View Bill
        </ActionButton>
        <ActionButton icon={Download} busy={busy.downloadBill} disabled={busy.downloadBill} onClick={() => handlePdf('downloadBill', () => openOrderBill(order, { download: true }))}>
          Download Bill
        </ActionButton>
      </div>
      {showSend && billBlocked && (
        <p className="mt-1 text-right text-[11px] text-neutral-400">Bill sending is available once the order is confirmed.</p>
      )}

      {notice && (
        <p role="status" className={`mt-3 rounded-lg border px-3 py-2 text-xs ${NOTICE_CLASS[notice.tone]}`}>{notice.text}</p>
      )}

      <h3 className="mt-4 text-xs font-semibold text-neutral-700">Payment Receipts</h3>
      {payments.length === 0 ? (
        <p className="mt-1 text-[11px] text-neutral-400">No payments recorded against this order yet.</p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {payments.map((payment) => {
            const sendKey = `send-${payment.id}`
            const voided = VOID_PAYMENT_STATUSES.includes(String(payment.status || '').toLowerCase())
            return (
              <li key={payment.id} data-payment-id={payment.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="mr-auto min-w-0 text-[11px]">
                  <strong className="block text-xs">{formatCurrency(payment.amount)}{payment.receiptNumber ? ` · ${payment.receiptNumber}` : ''}</strong>
                  <span className="text-neutral-400">{paymentDate(payment.receivedOn)} · {formatPaymentMode(payment.paymentMode)}{voided ? ' · Voided' : ''}</span>
                </div>
                {!voided && (
                  <>
                    {showSend && (
                      <ActionButton icon={Send} busy={busy[sendKey]} disabled={busy[sendKey]} onClick={() => handleSend(sendKey, 'receipt', () => sendPaymentReceipt(order.id, payment.id))}>
                        Send Receipt
                      </ActionButton>
                    )}
                    <ActionButton icon={Eye} busy={busy[`view-${payment.id}`]} disabled={busy[`view-${payment.id}`]} onClick={() => handlePdf(`view-${payment.id}`, () => openPaymentReceipt(order, payment))}>
                      View Receipt
                    </ActionButton>
                    <ActionButton icon={Download} busy={busy[`download-${payment.id}`]} disabled={busy[`download-${payment.id}`]} onClick={() => handlePdf(`download-${payment.id}`, () => openPaymentReceipt(order, payment, { download: true }))}>
                      Download Receipt
                    </ActionButton>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {data && (
        <>
          <h3 className="mt-4 text-xs font-semibold text-neutral-700">Message History</h3>
          {data.messages.length === 0 ? (
            <p className="mt-1 text-[11px] text-neutral-400">No WhatsApp messages for this order yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100" data-testid="whatsapp-history">
              {data.messages.map((message) => {
                const meta = STATUS_META[message.status] || { label: message.status || '—', variant: 'neutral' }
                return (
                  <li key={message.id} className="py-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <strong className="text-xs">{KIND_LABEL[message.kind] || message.kind}</strong>
                      <span className="text-neutral-500">{TRIGGER_LABEL[message.trigger] || message.trigger}</span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {message.toPhone && <span className="text-neutral-500">{message.toPhone}</span>}
                      <span className="ml-auto text-neutral-400">{formatDateTime(message.sentAt || message.createdAt)}</span>
                    </div>
                    {message.documentName && <p className="mt-1 break-all text-neutral-400">{message.documentName}</p>}
                    {message.error && ['failed', 'skipped'].includes(message.status) && (
                      <p className={`mt-1 break-words ${message.status === 'failed' ? 'text-red-600' : 'text-amber-700'}`}>{message.error}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
