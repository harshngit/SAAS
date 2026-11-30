import { useEffect, useMemo, useRef, useState } from 'react'
import { Info, Plus, Trash2 } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import { useToast } from '../../components/ui/toastContext'
import { editVehicleLoad, getVehicleStockSession } from '../../api/vehicleStock'
import useOwnDayClosed from '../../hooks/useOwnDayClosed'
import LoadProductPicker from './LoadProductPicker'
import { lineKey } from './loadHelpers'

let addedSeed = 0
const isWhole = (value) => /^\d+$/.test(String(value).trim())
const lineName = (item) => (item.variantName && !String(item.productName).includes(item.variantName) ? `${item.productName} - ${item.variantName}` : item.productName)

// "Edit Load" for ONE active vehicle run (Vehicle Stock list / Detail page): PATCH /vehicle-stock/{id}/items.
// The number typed per product is the FINAL quantity that should be on the vehicle - not an amount to add. The backend
// moves only the difference to/from the run's warehouse, and refuses a closed run / closed Day-End / quantity below what
// is committed / reduction of batch- or serial-tracked stock. Vehicle master data is NOT edited here.
export default function EditLoadModal({ sessionId, onClose, onSaved }) {
  const { showToast } = useToast()
  const [session, setSession] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [existing, setExisting] = useState([]) // [{ key, productId, variantId, name, current, delivered, returned, final }]
  const [added, setAdded] = useState([]) // [{ key, product, variantId, final }]
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!sessionId) return undefined
    let cancelled = false
    setIsLoading(true)
    setLoadError('')
    setSession(null)
    setErrors({})
    setSubmitError('')
    setAdded([])
    ;(async () => {
      const result = await getVehicleStockSession(sessionId)
      if (cancelled) return
      if (!result.success) {
        setLoadError(result.error)
      } else {
        setSession(result.session)
        setExisting(result.session.items.map((item) => {
          const current = (Number(item.loadedQuantity) || 0) + (Number(item.extraQuantity) || 0)
          return {
            key: lineKey(item.productId, item.variantId),
            productId: item.productId,
            variantId: item.variantId || '',
            name: lineName(item),
            current,
            delivered: Number(item.deliveredQuantity) || 0,
            returned: Number(item.returnedQuantity) || 0,
            final: String(current),
          }
        }))
      }
      setIsLoading(false)
    })()
    return () => { cancelled = true }
  }, [sessionId])

  // Is this partner's Day-End for today submitted / approved? Only an early hint (Save is disabled); the backend's 409
  // DAY_END_CLOSED stays authoritative and is shown too. A failed lookup never blocks.
  const { isClosed: dayClosed } = useOwnDayClosed({ partnerId: session?.deliveryPartnerId, enabled: Boolean(session?.deliveryPartnerId) })
  const isActive = session?.status === 'active'
  const canSave = isActive && !dayClosed
  const clearRowError = (key) => setErrors((current) => { const next = { ...current }; delete next[key]; return next })
  const setFinal = (key, value) => {
    setExisting((rows) => rows.map((row) => (row.key === key ? { ...row, final: value } : row)))
    clearRowError(key)
    setSubmitError('')
  }
  const patchAdded = (key, patch) => {
    setAdded((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
    clearRowError(key)
    setSubmitError('')
  }

  const changedExisting = useMemo(() => existing.filter((row) => isWhole(row.final) && Number(row.final) !== row.current), [existing])

  const validate = () => {
    const next = {}
    const seen = new Set(existing.map((row) => row.key))
    existing.forEach((row) => {
      if (!isWhole(row.final)) next[row.key] = 'Enter a whole number (0 or more).'
    })
    added.forEach((row) => {
      if (!row.product) { next[row.key] = 'Select a product.'; return }
      if (row.product.variants.length > 0 && !row.variantId) { next[row.key] = 'Select a variant.'; return }
      const key = lineKey(row.product.id, row.variantId)
      if (seen.has(key)) { next[row.key] = 'This product is already on the list. Change its Final Vehicle Quantity instead.'; return }
      seen.add(key)
      if (!isWhole(row.final) || Number(row.final) <= 0) next[row.key] = 'Enter a whole number greater than 0.'
    })
    return next
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (inFlight.current || !canSave) return
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    if (changedExisting.length === 0 && added.length === 0) {
      setSubmitError('No quantity has been changed.')
      return
    }
    inFlight.current = true
    setIsSubmitting(true)
    setSubmitError('')
    const items = [
      ...changedExisting.map((row) => ({ productId: row.productId, variantId: row.variantId, quantity: Number(row.final) })),
      ...added.map((row) => ({ productId: row.product.id, variantId: row.variantId, quantity: Number(row.final) })),
    ]
    const result = await editVehicleLoad(sessionId, items)
    inFlight.current = false
    setIsSubmitting(false)
    if (!result.success) {
      // Everything the Admin typed stays; a below-committed refusal is pinned to the row it is about.
      const lineKeyFromError = result.productId ? lineKey(result.productId, result.variantId) : ''
      if (result.code === 'LOAD_BELOW_COMMITTED' && lineKeyFromError && existing.some((row) => row.key === lineKeyFromError)) {
        setErrors({ [lineKeyFromError]: result.error })
      } else {
        setSubmitError(result.error)
      }
      return
    }
    showToast({ title: 'Load updated', message: `${result.session?.vehicleNumber || session?.vehicleNumber || 'The vehicle'} load was saved.` })
    onSaved?.(result.session)
  }

  const close = () => { if (!isSubmitting) onClose() }
  const inputClass = 'h-10 w-full rounded-xl border bg-surface px-3 text-right text-sm tabular-nums text-neutral-900 focus:outline-none focus:ring-4'

  return (
    <Modal isOpen={Boolean(sessionId)} onClose={close} title="Edit Load" size="3xl">
      {isLoading ? (
        <LoadingSpinner variant="form" fields={3} sections={1} label="Loading vehicle load..." />
      ) : loadError ? (
        <div className="py-6 text-center">
          <p className="text-sm text-red-600">{loadError}</p>
          <Button type="button" variant="secondary" className="mt-4" onClick={close}>Close</Button>
        </div>
      ) : (
        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-neutral-600">
            <span><span className="text-neutral-400">Vehicle</span> <span className="font-semibold text-neutral-900">{session.vehicleNumber || '—'}</span></span>
            <span><span className="text-neutral-400">Driver</span> <span className="font-semibold text-neutral-900">{session.deliveryPartnerName || '—'}</span></span>
          </div>

          {!isActive && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              This vehicle loading session is already closed and cannot be edited.
            </div>
          )}
          {isActive && dayClosed && (
            <div role="alert" className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Vehicle load cannot be changed because Day-End has already been submitted or approved.
            </div>
          )}
          <div className="flex items-start gap-2 rounded-xl border border-primary-100 bg-primary-50/60 px-3.5 py-2.5 text-sm text-primary-800">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Enter the <strong>Final Vehicle Quantity</strong> - the total that should be on the vehicle - not the amount to add.
              For example: loaded 10, enter 8 → 2 go back to the warehouse; enter 12 → 2 more are taken from the warehouse.
            </span>
          </div>
          {submitError && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{submitError}</div>}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr className="text-[0.68rem] font-semibold uppercase text-neutral-400">
                  <th className="px-2 py-2">Product</th>
                  <th className="px-2 py-2 text-right">Current Loaded</th>
                  <th className="px-2 py-2 text-right">Delivered</th>
                  <th className="px-2 py-2 text-right">Returned</th>
                  <th className="w-40 px-2 py-2 text-right">Final Vehicle Quantity</th>
                </tr>
              </thead>
              <tbody>
                {existing.map((row) => (
                  <tr key={row.key} className="align-top">
                    <td className="px-2 py-2 font-medium text-neutral-900">{row.name}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-neutral-600">{row.current}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-neutral-600">{row.delivered}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-neutral-600">{row.returned}</td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={row.final}
                        onChange={(event) => setFinal(row.key, event.target.value)}
                        disabled={!canSave || isSubmitting}
                        aria-label={`Final Vehicle Quantity for ${row.name}`}
                        className={`${inputClass} ${errors[row.key] ? 'border-red-300 focus:border-red-400 focus:ring-red-500/12' : 'border-neutral-200 focus:border-primary-400 focus:ring-primary-500/12'}`}
                      />
                      {errors[row.key] && <p className="mt-1 text-right text-xs text-red-600">{errors[row.key]}</p>}
                    </td>
                  </tr>
                ))}
                {existing.length === 0 && (
                  <tr><td colSpan={5} className="px-2 py-4 text-center text-sm text-neutral-400">Nothing is loaded on this run yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {canSave && added.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-neutral-700">Additional products</p>
              {added.map((row) => (
                <div key={row.key} className="rounded-xl border border-neutral-100 bg-neutral-50/50 p-3">
                  <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_9rem_auto]">
                    <LoadProductPicker
                      value={row.product?.id || ''}
                      selectedLabel={row.product?.name || ''}
                      onPick={(product) => patchAdded(row.key, { product, variantId: '' })}
                    />
                    {row.product && row.product.variants.length > 0 ? (
                      <Select value={row.variantId} onChange={(event) => patchAdded(row.key, { variantId: event.target.value })} options={row.product.variants} placeholder="Select variant" />
                    ) : <div className="hidden sm:block" />}
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      value={row.final}
                      onChange={(event) => patchAdded(row.key, { final: event.target.value })}
                      placeholder="Final qty"
                      aria-label="Final Vehicle Quantity for the new product"
                      className={`${inputClass} border-neutral-200 focus:border-primary-400 focus:ring-primary-500/12`}
                    />
                    <Button type="button" variant="ghost" size="sm" aria-label="Remove this product row" onClick={() => setAdded((rows) => rows.filter((entry) => entry.key !== row.key))}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  {errors[row.key] && <p className="mt-2 text-xs text-red-600">{errors[row.key]}</p>}
                </div>
              ))}
            </div>
          )}
          {canSave && (
            <Button type="button" variant="outline" size="sm" onClick={() => setAdded((rows) => [...rows, { key: `added-${(addedSeed += 1)}`, product: null, variantId: '', final: '' }])} disabled={isSubmitting}>
              <Plus className="size-4" aria-hidden="true" />
              Add another product
            </Button>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={close} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting} disabled={!canSave || isSubmitting}>Save Load</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
