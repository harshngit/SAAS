import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import ConfiguredField from '../../fieldSettings/ConfiguredField'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { LocateFixed, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import { leadSourceOptionsFor } from '../../constants/leadSources'
import { LEAD_SEGMENT_OPTIONS, LEAD_TYPE_OPTIONS, leadInterestedProductList, manualStatusOptionsFor } from '../../api/leads'
import { formatLeadStatus } from './leadActivity'
import InterestedProductsField from './InterestedProductsField'
import MapPickerModal from '../../components/ui/MapPickerModal'
import { addressPatchFromPlace } from '../../utils/mapAddress'
import { parseMapsCoordinates } from '../../api/customers'

export const customerCategoryOptions = ['Retail', 'Wholesale', 'Corporate', 'VIP', 'Dealer', 'Distributor', 'Premium', 'Regular', 'Franchise', 'Government', 'Educational Institution', 'Non-Profit'].map((value) => ({
  value,
  label: value,
}))

export function LeadEditForm({ isOpen = true, lead, salespersonOptions, saving, formError, onClose, onSave, lockAssignee = false }) {
  const { visibleErrors } = useFormFieldSettings('lead')
  const [formData, setFormData] = useState(() => (lead ? { ...lead, interestedProductList: leadInterestedProductList(lead) } : lead))
  const [errors, setErrors] = useState({})

  useEffect(() => {
    setFormData(lead ? { ...lead, interestedProductList: leadInterestedProductList(lead) } : lead)
    setErrors({})
  }, [lead])

  // Own the overlay so the header/footer stay fixed and only the field area scrolls. Esc to
  // close + lock the background scroll while open (same behaviour the shared Modal provided).
  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose])

  // Manual status options follow the backend workflow, keyed off the lead's ORIGINAL status
  // (so a `lost` lead can be reopened to Contacted/Qualified, and no backward jumps).
  const statusOptions = manualStatusOptionsFor(lead?.leadStatus)

  const updateField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  // Sales Officers can't reassign a lead to someone else - the picker is locked to
  // the person it's already assigned to. Admins may assign to anyone or leave it
  // Unassigned, so the field is no longer strictly required here.
  const assigneeSelectOptions = lockAssignee
    ? salespersonOptions
    : [{ value: '', label: 'Unassigned' }, ...salespersonOptions]

  const validate = () => {
    const nextErrors = {}
    if (!formData.leadSource) nextErrors.leadSource = 'Lead source is required.'
    if (!formData.mobileNumber?.trim()) nextErrors.mobileNumber = 'Mobile number is required.'
    if (lockAssignee && !formData.assignedSalespersonId) nextErrors.assignedSalespersonId = 'Assigned salesperson is required.'

    for (const key of Object.keys(nextErrors)) { if (!visibleErrors(nextErrors)[key]) delete nextErrors[key] }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!validate()) return
    onSave(formData)
  }

  if (!isOpen || !formData) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-lead-title"
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-[#fbfbfa] shadow-[0_1px_0_rgba(0,0,0,0.02)]"
      >
        {/* Fixed header */}
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 px-5 py-4">
          <h2 id="edit-lead-title" className="text-sm font-semibold tracking-[-0.01em] text-neutral-900">
            Edit Lead
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
      {formError && (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <ConfiguredField module="lead" name="name"><Input
          label="Prospect / Business Name"
          value={formData.name}
          onChange={(event) => updateField('name', event.target.value)}
        /></ConfiguredField>
        <ConfiguredField module="lead" name="contactPerson"><Input
          label="Contact Person"
          value={formData.contactPerson}
          onChange={(event) => updateField('contactPerson', event.target.value)}
        /></ConfiguredField>
        <ConfiguredField module="lead" name="leadSource"><Select
          label="Lead Source"
          required
          options={leadSourceOptionsFor(formData.leadSource)}
          value={formData.leadSource}
          onChange={(event) => updateField('leadSource', event.target.value)}
          error={errors.leadSource}
        /></ConfiguredField>
        <ConfiguredField module="lead" name="mobileNumber"><Input
          label="Mobile Number"
          required
          value={formData.mobileNumber}
          onChange={(event) => updateField('mobileNumber', event.target.value)}
          error={errors.mobileNumber}
        /></ConfiguredField>
        <ConfiguredField module="lead" name="email"><Input
          label="Email"
          type="email"
          value={formData.email}
          onChange={(event) => updateField('email', event.target.value)}
        /></ConfiguredField>
        <ConfiguredField module="lead" name="assignedSalespersonId"><Select
          label="Assigned Salesperson"
          required={lockAssignee}
          options={assigneeSelectOptions}
          value={formData.assignedSalespersonId}
          onChange={(event) => updateField('assignedSalespersonId', event.target.value)}
          error={errors.assignedSalespersonId}
          disabled={lockAssignee}
        /></ConfiguredField>
        {formData.leadStatus === 'won' ? (
          // A converted lead's status is locked - it can't be changed back by hand.
          <Input label="Lead Status" value={formatLeadStatus('won')} readOnly disabled />
        ) : (
          <ConfiguredField module="lead" name="leadStatus"><Select
            label="Lead Status"
            required
            options={statusOptions}
            value={formData.leadStatus}
            onChange={(event) => updateField('leadStatus', event.target.value)}
          /></ConfiguredField>
        )}
        <ConfiguredField module="lead" name="leadType"><Select
          label="Lead Type"
          options={LEAD_TYPE_OPTIONS}
          value={formData.leadType || ''}
          onChange={(event) => updateField('leadType', event.target.value)}
          placeholder="Select a type"
        /></ConfiguredField>
        <ConfiguredField module="lead" name="segment"><Select
          label="Segment"
          options={LEAD_SEGMENT_OPTIONS}
          value={formData.segment || ''}
          onChange={(event) => updateField('segment', event.target.value)}
          placeholder="Select a segment"
        /></ConfiguredField>
        <ConfiguredField module="lead" name="interestedProductList"><InterestedProductsField
          selected={formData.interestedProductList || []}
          legacyText={formData.interestedProduct}
          onChange={(list) => updateField('interestedProductList', list)}
          className="sm:col-span-2"
        /></ConfiguredField>
        <ConfiguredField module="lead" name="notes"><Input
          as="textarea"
          label="Notes"
          value={formData.notes}
          onChange={(event) => updateField('notes', event.target.value)}
          inputClassName="min-h-20"
          className="sm:col-span-2"
        /></ConfiguredField>
      </div>
        </div>

        {/* Fixed footer */}
        <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-neutral-200 px-5 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save Lead</Button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

export const customerTypeOptions = [
  { value: 'individual', label: 'Individual' },
  { value: 'business', label: 'Business' },
  { value: 'government', label: 'Government' },
  { value: 'dealer', label: 'Dealer' },
  { value: 'distributor', label: 'Distributor' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'corporate', label: 'Corporate' },
  { value: 'retail customer', label: 'Retail Customer' },
  { value: 'wholesale customer', label: 'Wholesale Customer' },
  { value: 'export customer', label: 'Export Customer' },
  { value: 'online customer', label: 'Online Customer' },
  { value: 'walk-in customer', label: 'Walk-in Customer' },
  { value: 'other', label: 'Other' },
]

export const customerStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'blacklisted', label: 'Blacklisted' },
  { value: 'prospect', label: 'Prospect' },
]

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

export function ConvertLeadForm({ lead, salespersonOptions, saving, formError, onClose, onSave }) {
  const [formData, setFormData] = useState(() => ({
    name: lead?.name || lead?.customerName || '',
    primaryContactPerson: lead?.contactPerson || '',
    phone: lead?.mobileNumber || '',
    email: lead?.email || '',
    gstNumber: '',
    billingAddress: '',
    deliveryAddress: '',
    assignedSalesOfficerId: lead?.assignedSalespersonId || '',
    creditLimit: '',
    openingBalance: '',
    category: '',
    notes: lead?.notes || '',
    customerType: 'individual',
    customerSince: todayIso(),
    status: 'active',
    googleMapsLocation: '',
  }))
  const [errors, setErrors] = useState({})
  const [mapPickerOpen, setMapPickerOpen] = useState(false)
  const [mapPickerStart, setMapPickerStart] = useState(null)

  const updateField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  const openMapPicker = () => {
    setMapPickerStart(parseMapsCoordinates(formData.googleMapsLocation))
    setMapPickerOpen(true)
  }

  // This form has only a Billing Address line (no City / State / PIN / Country fields), so the line gets the
  // whole address from the picked point - without its Plus Code - or stays as it was when none was found.
  // Delivery Address is not touched.
  const handleMapLocationSelected = (place) => {
    const { fullAddress } = addressPatchFromPlace(place)
    setFormData((current) => ({
      ...current,
      googleMapsLocation: `${place.lat}, ${place.lng}`,
      billingAddress: fullAddress || current.billingAddress,
    }))
  }

  const validate = () => {
    const nextErrors = {}
    if (!formData.name.trim()) nextErrors.name = 'Business / customer name is required.'
    if (!formData.phone.trim()) nextErrors.phone = 'Phone number is required.'

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!validate()) return
    onSave(formData)
  }

  if (!lead) return null

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-neutral-500">
        Review and confirm the details below - this creates a real customer record linked back to this lead.
      </p>
      {formError && (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
      )}
      <div className="pr-1">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Business / Customer Name"
            required
            value={formData.name}
            onChange={(event) => updateField('name', event.target.value)}
            error={errors.name}
          />
          <Input
            label="Primary Contact Person"
            value={formData.primaryContactPerson}
            onChange={(event) => updateField('primaryContactPerson', event.target.value)}
          />
          <Input
            label="Phone"
            required
            value={formData.phone}
            onChange={(event) => updateField('phone', event.target.value)}
            error={errors.phone}
          />
          <Input
            label="Email"
            type="email"
            value={formData.email}
            onChange={(event) => updateField('email', event.target.value)}
          />
          <Select
            label="Customer Type"
            options={customerTypeOptions}
            value={formData.customerType}
            onChange={(event) => updateField('customerType', event.target.value)}
          />
          <Select
            label="Status"
            options={customerStatusOptions}
            value={formData.status}
            onChange={(event) => updateField('status', event.target.value)}
          />
          <Input
            label="Customer Since"
            type="date"
            value={formData.customerSince}
            onChange={(event) => updateField('customerSince', event.target.value)}
          />
          <Input
            label="GST Number"
            value={formData.gstNumber}
            onChange={(event) => updateField('gstNumber', event.target.value)}
          />
          <Select
            label="Category"
            options={[{ value: '', label: 'No category' }, ...customerCategoryOptions]}
            value={formData.category}
            onChange={(event) => updateField('category', event.target.value)}
          />
          <Select
            label="Assigned Sales Officer"
            options={[{ value: '', label: 'Unassigned' }, ...salespersonOptions]}
            value={formData.assignedSalesOfficerId}
            onChange={(event) => updateField('assignedSalesOfficerId', event.target.value)}
          />
          <Input
            label="Credit Limit"
            type="number"
            min="0"
            step="any"
            value={formData.creditLimit}
            onChange={(event) => updateField('creditLimit', event.target.value)}
          />
          <Input
            label="Opening Balance"
            type="number"
            step="any"
            value={formData.openingBalance}
            onChange={(event) => updateField('openingBalance', event.target.value)}
          />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium text-fg">Google Maps Location</label>
            <div className="flex rounded-xl border border-neutral-200 bg-neutral-50 transition-all focus-within:border-primary-400 focus-within:bg-surface focus-within:ring-4 focus-within:ring-primary-500/12">
              <input
                value={formData.googleMapsLocation}
                onChange={(event) => updateField('googleMapsLocation', event.target.value)}
                placeholder="Click Pick, or paste a Google Maps link / coordinates"
                className="min-w-0 flex-1 rounded-l-xl bg-transparent px-3.5 py-2.5 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
              />
              <button
                type="button"
                onClick={openMapPicker}
                title="Pick location on map"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-r-xl border-l border-neutral-200 px-3.5 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50"
              >
                <LocateFixed className="size-4" aria-hidden="true" />
                Pick
              </button>
            </div>
            {formData.googleMapsLocation && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formData.googleMapsLocation)}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-primary-700 hover:underline"
              >
                View on Google Maps
              </a>
            )}
          </div>
          <Input
            label="Billing Address"
            value={formData.billingAddress}
            onChange={(event) => updateField('billingAddress', event.target.value)}
            className="sm:col-span-2"
          />
          <Input
            label="Delivery Address"
            value={formData.deliveryAddress}
            onChange={(event) => updateField('deliveryAddress', event.target.value)}
            className="sm:col-span-2"
          />
          <Input
            as="textarea"
            label="Notes"
            value={formData.notes}
            onChange={(event) => updateField('notes', event.target.value)}
            inputClassName="min-h-20"
            className="sm:col-span-2"
          />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-3 border-t border-neutral-100 pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving}>Convert to Customer</Button>
      </div>
      <MapPickerModal
        isOpen={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        onSelect={handleMapLocationSelected}
        initialPosition={mapPickerStart}
      />
    </form>
  )
}
