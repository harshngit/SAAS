import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import { useToast } from '../../components/ui/toastContext'
import { listDeliveryPartners } from '../../api/deliveries'
import { listVehicles } from '../../api/vehicles'
import { listWarehouses } from '../../api/warehouses'
import { loadVehicleStock } from '../../api/vehicleStock'
import LoadProductPicker from './LoadProductPicker'
import { lineKey } from './loadHelpers'

let rowSeed = 0
const newRow = () => ({ key: `row-${(rowSeed += 1)}`, product: null, variantId: '', qty: '' })

const isWhole = (value) => /^\d+$/.test(String(value).trim())

// Admin "+ Vehicle Loading" (Vehicle Stock page): starts one manual vehicle run for a Delivery Partner with plain product
// quantities - POST /vehicle-stock/loading WITHOUT delivery_id. Partner and Vehicle are always sent explicitly. This is
// not the Delivery Partner's own /delivery/vehicle-loading page (deliveries -> load-batch), which is left untouched.
export default function VehicleLoadingModal({ isOpen, onClose, onSaved }) {
  const { showToast } = useToast()
  const [partners, setPartners] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [warehouses, setWarehouses] = useState([])
  const [optionsLoading, setOptionsLoading] = useState(false)
  const [optionsError, setOptionsError] = useState('')

  const [partnerId, setPartnerId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [rows, setRows] = useState(() => [newRow()])
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!isOpen) return undefined
    let cancelled = false
    setPartnerId('')
    setVehicleId('')
    setWarehouseId('')
    setRows([newRow()])
    setErrors({})
    setSubmitError('')
    setOptionsError('')
    setOptionsLoading(true)
    ;(async () => {
      const [partnerResult, vehicleResult, warehouseResult] = await Promise.all([
        listDeliveryPartners(),
        listVehicles({ status: 'active' }),
        listWarehouses({ is_active: true }),
      ])
      if (cancelled) return
      const failed = [partnerResult, vehicleResult, warehouseResult].find((result) => !result.success)
      setOptionsError(failed ? failed.error : '')
      setPartners(partnerResult.success ? partnerResult.partners : [])
      setVehicles(vehicleResult.success ? vehicleResult.vehicles.filter((vehicle) => vehicle.isActive) : [])
      const activeWarehouses = warehouseResult.success ? warehouseResult.warehouses.filter((warehouse) => warehouse.isActive) : []
      setWarehouses(activeWarehouses)
      const preferred = activeWarehouses.find((warehouse) => warehouse.isDefault) || activeWarehouses[0]
      if (preferred) setWarehouseId(preferred.id)
      setOptionsLoading(false)
    })()
    return () => { cancelled = true }
  }, [isOpen])

  const partnerOptions = useMemo(() => partners.filter((partner) => partner.is_active !== false).map((partner) => ({ value: partner.id, label: partner.name })), [partners])
  const vehicleOptions = useMemo(() => vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: vehicle.vehicleType ? `${vehicle.vehicleNumber} · ${vehicle.vehicleType}` : vehicle.vehicleNumber,
  })), [vehicles])
  const warehouseOptions = useMemo(() => warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name })), [warehouses])

  const clearError = (...keys) => setErrors((current) => {
    const next = { ...current }
    keys.forEach((key) => { delete next[key] })
    return next
  })
  const patchRow = (key, patch) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
    clearError(`row-${key}`)
    setSubmitError('')
  }

  const handlePartner = (event) => {
    const value = event.target.value
    setPartnerId(value)
    clearError('partner')
    setSubmitError('')
    // Convenience only: suggest the partner's assigned vehicle. The vehicle stays an explicit, required choice.
    const assigned = vehicles.find((vehicle) => vehicle.defaultDriverId === value)
    if (assigned && !vehicleId) {
      setVehicleId(assigned.id)
      clearError('vehicle')
    }
  }

  const validate = () => {
    const next = {}
    if (!partnerId) next.partner = 'Select a Delivery Partner.'
    if (!vehicleId) next.vehicle = 'Select a Vehicle.'
    if (!warehouseId) next.warehouse = 'Select a Warehouse.'
    const seen = new Set()
    rows.forEach((row) => {
      if (!row.product) { next[`row-${row.key}`] = 'Select a product.'; return }
      if (row.product.variants.length > 0 && !row.variantId) { next[`row-${row.key}`] = 'Select a variant.'; return }
      const key = lineKey(row.product.id, row.variantId)
      if (seen.has(key)) { next[`row-${row.key}`] = 'This product is already added. Use one row per product.'; return }
      seen.add(key)
      if (!isWhole(row.qty) || Number(row.qty) <= 0) next[`row-${row.key}`] = 'Quantity must be a whole number greater than 0.'
    })
    return next
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (inFlight.current) return
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    inFlight.current = true
    setIsSubmitting(true)
    setSubmitError('')
    const result = await loadVehicleStock({
      deliveryPartnerId: partnerId,
      vehicleId,
      warehouseId,
      items: rows.map((row) => ({ productId: row.product.id, variantId: row.variantId || undefined, loadedQty: Number(row.qty) })),
    })
    inFlight.current = false
    setIsSubmitting(false)
    if (!result.success) {
      // Keep everything the Admin typed so it can be corrected and saved again.
      setSubmitError(result.error)
      return
    }
    showToast({ title: 'Vehicle loaded', message: `${result.session?.vehicleNumber || 'The vehicle'} now has an active load for ${result.session?.deliveryPartnerName || 'the partner'}.` })
    onSaved?.(result.session)
  }

  const close = () => { if (!isSubmitting) onClose() }
  const noOptions = !optionsLoading && !optionsError

  return (
    <Modal isOpen={isOpen} onClose={close} title="Vehicle Loading" size="3xl">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-sm text-neutral-500">Start a vehicle run for a Delivery Partner. The quantities are taken out of the chosen warehouse.</p>
        {optionsError && <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{optionsError}</div>}
        {submitError && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{submitError}</div>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Delivery Partner"
            required
            searchable
            value={partnerId}
            onChange={handlePartner}
            options={partnerOptions}
            placeholder={optionsLoading ? 'Loading partners...' : partnerOptions.length ? 'Select delivery partner' : 'No active delivery partners'}
            disabled={optionsLoading}
            error={errors.partner}
          />
          <Select
            label="Vehicle"
            required
            searchable
            value={vehicleId}
            onChange={(event) => { setVehicleId(event.target.value); clearError('vehicle'); setSubmitError('') }}
            options={vehicleOptions}
            placeholder={optionsLoading ? 'Loading vehicles...' : vehicleOptions.length ? 'Select vehicle' : 'No active vehicles'}
            disabled={optionsLoading}
            error={errors.vehicle}
          />
          <Select
            label="Warehouse"
            required
            value={warehouseId}
            onChange={(event) => { setWarehouseId(event.target.value); clearError('warehouse'); setSubmitError('') }}
            options={warehouseOptions}
            placeholder={optionsLoading ? 'Loading warehouses...' : 'Select warehouse'}
            disabled={optionsLoading}
            error={errors.warehouse}
          />
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700">Products to load <span className="text-red-500">*</span></p>
          <div className="space-y-3">
            {rows.map((row) => {
              const rowError = errors[`row-${row.key}`]
              return (
                <div key={row.key} className="rounded-xl border border-neutral-100 bg-neutral-50/50 p-3">
                  <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_7rem_auto]">
                    <LoadProductPicker
                      value={row.product?.id || ''}
                      selectedLabel={row.product?.name || ''}
                      onPick={(product) => patchRow(row.key, { product, variantId: '' })}
                    />
                    {row.product && row.product.variants.length > 0 ? (
                      <Select
                        value={row.variantId}
                        onChange={(event) => patchRow(row.key, { variantId: event.target.value })}
                        options={row.product.variants}
                        placeholder="Select variant"
                      />
                    ) : <div className="hidden sm:block" />}
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      value={row.qty}
                      onChange={(event) => patchRow(row.key, { qty: event.target.value })}
                      placeholder="Qty"
                      aria-label="Quantity to load"
                      className="h-10 w-full rounded-xl border border-neutral-200 bg-surface px-3 text-sm text-neutral-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-500/12"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRows((current) => (current.length > 1 ? current.filter((entry) => entry.key !== row.key) : [newRow()]))}
                      aria-label="Remove this product row"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  {rowError && <p className="mt-2 text-xs text-red-600">{rowError}</p>}
                </div>
              )
            })}
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setRows((current) => [...current, newRow()])}>
            <Plus className="size-4" aria-hidden="true" />
            Add product
          </Button>
        </div>

        {noOptions && (partnerOptions.length === 0 || vehicleOptions.length === 0) && (
          <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-700">
            {partnerOptions.length === 0 ? 'There is no active Delivery Partner. ' : ''}
            {vehicleOptions.length === 0 ? 'There is no active vehicle. Add one in Vehicle Management first.' : ''}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={close} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" loading={isSubmitting} disabled={isSubmitting || optionsLoading}>Load Vehicle</Button>
        </div>
      </form>
    </Modal>
  )
}
