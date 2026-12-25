import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import { toDateOnly } from '../../utils/dateOnly'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  BadgeInfo,
  Building2,
  CreditCard,
  Eye,
  FileText,
  Globe2,
  Handshake,
  ImagePlus,
  LocateFixed,
  MapPin,
  Phone,
  ReceiptText,
  Trash2,
  Upload,
} from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import { ROLES } from '../../auth/roles'
import { listCustomerDocuments } from '../../api/customers'
import { INDIAN_STATES, stateOptionsFor } from '../../constants/indianStates'
import { LEAD_SOURCES, leadSourceOptionsFor } from '../../constants/leadSources'
import { deleteFile, getFileUrl, uploadFile, uploadFiles as uploadGenericFiles } from '../../api/files'
import { useStagedUploads } from '../../hooks/useStagedUploads'
import { useCompanyOptions } from '../../hooks/useCompanyOptions'
import { lowercaseValueOption, mergeOptions, plainOption } from '../../utils/optionLists'
import { formatCurrency } from '../../utils/format'
import MapPickerModal from '../../components/ui/MapPickerModal'
import { parseMapsCoordinates } from '../../api/customers'
import { addressPatchFromPlace } from '../../utils/mapAddress'

const documentTypeByField = {
  gstCertificate: 'gst_certificate',
  panCard: 'pan_card',
  businessRegistrationCertificate: 'business_registration_certificate',
  addressProof: 'address_proof',
  purchaseAgreement: 'purchase_agreement',
}

const fieldByDocumentType = Object.fromEntries(
  Object.entries(documentTypeByField).map(([field, type]) => [type, field]),
)

const gstNumberPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
// Same convention already used for phone validation at signup (src/auth/Register.jsx) - not a
// new rule invented for Customers.
// India's PIN code: exactly 6 digits.
const pinCodePattern = /^[0-9]{6}$/
const phonePattern = /^\+?[0-9][0-9\s-]{9,14}$/

const today = new Date().toISOString().slice(0, 10)

const baseFields = {
  customerId: '',
  profileImage: '',
  customerType: '',
  customType: '',
  customerName: '',
  legalBusinessName: '',
  displayName: '',
  industry: '',
  customerCategory: '',
  customerSince: today,
  status: 'active',
  primaryContactPerson: '',
  designation: '',
  mobileNumber: '',
  alternateMobileNumber: '',
  email: '',
  website: '',
  billingAddress: '',
  shippingAddress: '',
  sameAsBilling: false,
  city: '',
  state: '',
  country: 'India',
  pinZipCode: '',
  googleMapsLocation: '',
  gstNumber: '',
  panBusinessRegistrationNo: '',
  taxExempt: false,
  taxCategory: '',
  currency: 'INR',
  paymentTerms: '',
  creditLimit: 0,
  outstandingBalance: 0,
  preferredPaymentMethod: '',
  upiId: '',
  bankName: '',
  accountNumber: '',
  ifscSwiftCode: '',
  assignedSalesOfficerId: '',
  leadSource: '',
  territory: '',
  customerPriority: '',
  preferredCommunication: '',
  customerTags: '',
  facebook: '',
  instagram: '',
  linkedin: '',
  twitter: '',
  youtube: '',
  gstCertificate: '',
  panCard: '',
  businessRegistrationCertificate: '',
  addressProof: '',
  purchaseAgreement: '',
  otherDocuments: '',
  dateOfBirth: '',
  anniversaryDate: '',
  referralCustomer: '',
  loyaltyNumber: '',
  notes: '',
}

function toDateInputValue(value) {
  return toDateOnly(value)
}

const optionValues = {
  industry: ['IT', 'Healthcare', 'Banking', 'Manufacturing', 'Food & Beverage', 'Retail', 'Wholesale', 'Corporate', 'Education', 'Hospitality', 'Services'],
  customerCategory: ['Retail', 'Wholesale', 'Corporate', 'VIP', 'Dealer', 'Distributor', 'Premium', 'Regular', 'Franchise', 'Government', 'Educational Institution', 'Non-Profit'],
  status: [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'blacklisted', label: 'Blacklisted' },
    { value: 'prospect', label: 'Prospect' },
  ],
  country: ['India', 'United States', 'United Arab Emirates', 'Singapore', 'United Kingdom'],
  state: INDIAN_STATES,
  taxCategory: ['Registered', 'Unregistered', 'Exempt'],
  currency: ['INR', 'USD', 'AED', 'SGD', 'GBP'],
  paymentTerms: ['Net 15', 'Net 30', 'Advance', 'Immediate', 'Due on Receipt'],
  preferredPaymentMethod: ['Cash', 'Card', 'UPI', 'Bank Transfer', 'Cheque'],
  leadSource: LEAD_SOURCES,
  territory: ['North', 'South', 'East', 'West', 'Central'],
  customerPriority: ['Low', 'Medium', 'High', 'VIP'],
}

const toOptions = (values) => values.map((value) => (typeof value === 'string' ? { value, label: value } : value))

// The backend only stores UPI/bank fields - there is no card-detail storage (raw card numbers
// are never collected here for PCI reasons), so each payment method only shows what it can
// actually persist.
function isPaymentDetailFieldVisible(fieldName, preferredPaymentMethod) {
  if (fieldName === 'upiId') return preferredPaymentMethod === 'UPI'
  if (['bankName', 'accountNumber', 'ifscSwiftCode'].includes(fieldName)) return preferredPaymentMethod === 'Bank Transfer'
  return true
}

// Explicit choices use the existing lowercase customer_type serialization.
// Keep older choices available so saved customers retain their type when edited.
const customerTypeOptions = [
  { value: 'individual', label: 'Individual' },
  { value: 'business', label: 'Business' },
  { value: 'distributor', label: 'Distributor' },
  { value: 'reseller', label: 'Reseller' },
  { value: 'government', label: 'Government' },
  { value: 'dealer', label: 'Dealer' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'corporate', label: 'Corporate' },
  { value: 'retail customer', label: 'Retail Customer' },
  { value: 'wholesale customer', label: 'Wholesale Customer' },
  { value: 'export customer', label: 'Export Customer' },
  { value: 'online customer', label: 'Online Customer' },
  { value: 'walk-in customer', label: 'Walk-in Customer' },
  { value: 'other', label: 'Other' },
]

const sectionMeta = {
  'Basic Information': { description: 'Customer identity and profile details.', icon: BadgeInfo },
  'Contact Information': { description: 'Primary contact and online contact details.', icon: Phone },
  'Address Information': { description: 'Billing, shipping, region, and map location.', icon: MapPin },
  'Business & Tax Information': { description: 'Tax registration, business identity, and currency settings.', icon: ReceiptText },
  'Payment Information': { description: 'Credit, payment terms, UPI, and bank details.', icon: CreditCard },
  'Sales & CRM Information': { description: 'Sales ownership, priority, source, territory, and tags.', icon: Handshake },
  'Social Media & Online Presence': { description: 'Customer social profile and channel links.', icon: Globe2 },
  'Documents (Uploads)': { description: 'Tax, registration, address, and agreement documents.', icon: FileText },
  'Additional Information': { description: 'Referral, loyalty, reminders, and internal notes.', icon: Building2 },
}

function section(title, fields) {
  const meta = sectionMeta[title] || {}

  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    title,
    description: meta.description || '',
    icon: meta.icon || BadgeInfo,
    fields,
  }
}

const formSections = [
  section('Basic Information', [
    { name: 'profileImage', label: 'Customer Image', description: 'Photo or logo shown on the customer profile.', type: 'Image Upload', input: 'image', wide: true },
    { name: 'customerName', label: 'Customer / Business Name', description: 'Name of the customer or business.', type: 'Text (Max 100 chars)', required: true, maxLength: 100 },
    { name: 'legalBusinessName', label: 'Legal Business Name', description: 'Registered business name for companies.', type: 'Text' },
    { name: 'displayName', label: 'Display Name', description: 'Name displayed in invoices and reports.', type: 'Text' },
    { name: 'customerCategory', label: 'Customer Category', description: 'Retail, Wholesale, Corporate, VIP, etc.', type: 'Dropdown', input: 'select' },
    { name: 'customerType', label: 'Customer Type', description: 'Individual, Business, Distributor, Reseller, Government, Dealer, Vendor.', type: 'Dropdown', input: 'select', required: true },
    { name: 'industry', label: 'Industry', description: 'Industry or business category.', type: 'Dropdown', input: 'select' },
    { name: 'status', label: 'Status', description: 'Active, Inactive, Blacklisted, or Prospect.', type: 'Dropdown', required: true, input: 'select' },
    { name: 'customerSince', label: 'Customer Since', description: 'Date the customer was added.', type: 'Date Picker', required: true, input: 'date' },
  ]),
  section('Contact Information', [
    { name: 'primaryContactPerson', label: 'Primary Contact Person', description: 'Main point of contact.', type: 'Text', required: true },
    { name: 'designation', label: 'Designation', description: "Contact person's designation.", type: 'Text' },
    { name: 'mobileNumber', label: 'Mobile Number', description: 'Primary mobile number.', type: 'Phone Number', required: true, input: 'tel' },
    { name: 'alternateMobileNumber', label: 'Alternate Mobile Number', description: 'Secondary mobile number.', type: 'Phone Number', input: 'tel' },
    { name: 'email', label: 'Email Address', description: 'Primary email.', type: 'Email', input: 'email' },
    { name: 'website', label: 'Website', description: 'Business website.', type: 'URL', input: 'url' },
  ]),
  section('Address Information', [
    { name: 'billingAddress', label: 'Billing Address', description: 'Invoice or billing address.', type: 'Multi-line Text', required: true, input: 'textarea' },
    { name: 'shippingAddress', label: 'Shipping Address', description: 'Delivery address.', type: 'Multi-line Text', input: 'textarea' },
    { name: 'city', label: 'City', description: 'City.', type: 'Text', required: true },
    { name: 'state', label: 'State', description: 'State or province.', type: 'Dropdown/Text', required: true, input: 'select' },
    { name: 'country', label: 'Country', description: 'Country.', type: 'Dropdown', required: true, input: 'select' },
    { name: 'pinZipCode', label: 'PIN/ZIP Code', description: 'Postal code.', type: 'Text', required: true },
    { name: 'googleMapsLocation', label: 'Google Maps Location', description: 'Geo-location of customer.', type: 'Map Picker', input: 'map', placeholder: 'Click Pick, or paste a Google Maps link / coordinates' },
  ]),
  section('Business & Tax Information', [
    { name: 'gstNumber', label: 'GSTIN / Tax ID', description: 'Tax registration number.', type: 'Text', placeholder: 'e.g. 27AAAAA0000A1Z5' },
    { name: 'panBusinessRegistrationNo', label: 'PAN / Business Registration No.', description: 'Business identification number.', type: 'Text' },
    { name: 'taxCategory', label: 'Tax Category', description: 'Registered, Unregistered, or Exempt.', type: 'Dropdown', input: 'select' },
    { name: 'currency', label: 'Currency', description: 'Preferred transaction currency.', type: 'Dropdown', input: 'select' },
    { name: 'taxExempt', label: 'Tax Exempt', description: 'Whether tax exempt.', type: 'Toggle', input: 'checkbox', wide: true },
  ]),
  section('Payment Information', [
    { name: 'paymentTerms', label: 'Payment Terms', description: 'Net 15, Net 30, Advance, Immediate, etc.', type: 'Dropdown', input: 'select' },
    { name: 'creditLimit', label: 'Credit Limit', description: 'Maximum allowed credit.', type: 'Decimal', input: 'number' },
    { name: 'preferredPaymentMethod', label: 'Preferred Payment Method', description: 'Cash, Card, UPI, Bank Transfer, Cheque.', type: 'Dropdown', input: 'select' },
    { name: 'upiId', label: 'UPI ID', description: 'Customer UPI ID.', type: 'Text' },
    { name: 'bankName', label: 'Bank Name', description: 'Bank name.', type: 'Text' },
    { name: 'accountNumber', label: 'Account Number', description: 'Bank account number.', type: 'Text' },
    { name: 'ifscSwiftCode', label: 'IFSC/SWIFT Code', description: 'Bank routing code.', type: 'Text' },
  ]),
  section('Sales & CRM Information', [
    { name: 'assignedSalesOfficerId', label: 'Sales Representative', description: 'Assigned sales executive.', type: 'Searchable Dropdown', required: true, input: 'salesOfficer' },
    { name: 'leadSource', label: 'Lead Source', description: 'Website, Referral, Advertisement, Walk-in, etc.', type: 'Dropdown', input: 'select' },
    { name: 'territory', label: 'Territory', description: 'Sales region.', type: 'Dropdown', input: 'select' },
    { name: 'customerPriority', label: 'Customer Priority', description: 'Low, Medium, High, VIP.', type: 'Dropdown', input: 'select' },
    { name: 'preferredCommunication', label: 'Preferred Communication', description: 'Email, Phone, SMS, WhatsApp.', type: 'Multi-select', placeholder: 'Email, Phone, SMS, WhatsApp' },
    { name: 'customerTags', label: 'Customer Tags', description: 'Labels for segmentation.', type: 'Multi-select / Tags', placeholder: 'VIP, monthly-billing, key-account' },
  ]),
  section('Social Media & Online Presence', [
    { name: 'facebook', label: 'Facebook', description: 'Facebook page or profile.', type: 'URL', input: 'url' },
    { name: 'instagram', label: 'Instagram', description: 'Instagram profile.', type: 'URL', input: 'url' },
    { name: 'linkedin', label: 'LinkedIn', description: 'LinkedIn page or profile.', type: 'URL', input: 'url' },
    { name: 'twitter', label: 'X (Twitter)', description: 'X profile.', type: 'URL', input: 'url' },
    { name: 'youtube', label: 'YouTube', description: 'YouTube channel.', type: 'URL', input: 'url' },
  ]),
  section('Documents (Uploads)', [
    { name: 'gstCertificate', label: 'GST Certificate', description: 'Tax registration certificate.', type: 'PDF/Image Upload', input: 'file', icon: ReceiptText },
    { name: 'panCard', label: 'PAN Card', description: 'PAN document.', type: 'PDF/Image Upload', input: 'file', icon: CreditCard },
    { name: 'businessRegistrationCertificate', label: 'Business Registration Certificate', description: 'Registration proof.', type: 'PDF Upload', input: 'file', icon: Building2 },
    { name: 'addressProof', label: 'Address Proof', description: 'Utility bill, lease agreement, etc.', type: 'PDF/Image Upload', input: 'file', icon: MapPin },
    { name: 'purchaseAgreement', label: 'Purchase Agreement', description: 'Signed contract.', type: 'PDF Upload', input: 'file', icon: Handshake },
    { name: 'otherDocuments', label: 'Other Documents', description: 'Additional files.', type: 'Multiple File Upload', input: 'file', multiple: true, icon: FileText },
  ]),
  section('Additional Information', [
    { name: 'dateOfBirth', label: 'Date of Birth', description: 'For individual customers.', type: 'Date Picker', input: 'date' },
    { name: 'anniversaryDate', label: 'Anniversary Date', description: 'Anniversary reminder.', type: 'Date Picker', input: 'date' },
    { name: 'referralCustomer', label: 'Referral Customer', description: 'Referring customer.', type: 'Searchable Dropdown' },
    { name: 'loyaltyNumber', label: 'Loyalty Number', description: 'Loyalty membership ID.', type: 'Text' },
    { name: 'notes', label: 'Notes', description: 'Internal remarks.', type: 'Multi-line Text', input: 'textarea', wide: true },
  ]),
]

function findSectionForFormField(fieldName) {
  return formSections.find((sectionItem) => sectionItem.fields.some((field) => field.name === fieldName))
}

// Most-specific keys first so e.g. "business_name" is matched before the generic "name".
const backendFieldToFormField = {
  assigned_sales_officer_id: 'assignedSalesOfficerId',
  primary_contact_person: 'primaryContactPerson',
  business_name: 'legalBusinessName',
  billing_address: 'billingAddress',
  delivery_address: 'shippingAddress',
  customer_since: 'customerSince',
  maps_latitude: 'googleMapsLocation',
  maps_longitude: 'googleMapsLocation',
  credit_limit: 'creditLimit',
  gst_number: 'gstNumber',
  is_active: 'status',
  category: 'customerCategory',
  status: 'status',
  notes: 'notes',
  email: 'email',
  phone: 'mobileNumber',
  name: 'customerName',
}

function findSectionForApiError(message) {
  if (!message) return null

  const matchedKey = Object.keys(backendFieldToFormField).find((key) => new RegExp(`\\b${key}\\b`).test(message))
  if (!matchedKey) return null

  return findSectionForFormField(backendFieldToFormField[matchedKey])
}

// What a document field says it holds.
const documentFieldText = (field, docs) => (field === 'otherDocuments' ? `${docs.length} file(s)` : docs[docs.length - 1]?.name || 'Uploaded file')

function normalizeComparableForm(data = {}) {
  return Object.keys(baseFields).reduce((result, key) => {
    const value = data[key]
    result[key] = typeof value === 'string' ? value.trim() : value
    return result
  }, {})
}

function hydrateCustomer(formCustomer, isSalesOfficer, currentUser, salesOfficerOptions) {
  const assignedSalesOfficerId =
    formCustomer?.assignedSalesOfficerId ||
    formCustomer?.assigned_sales_officer_id ||
    (isSalesOfficer ? currentUser?.id : '') ||
    salesOfficerOptions[0]?.value ||
    ''

  const customerName = formCustomer?.customerName || formCustomer?.name || ''
  const billingAddress = formCustomer?.billingAddress || formCustomer?.billing_address || formCustomer?.address || ''
  const shippingAddress = formCustomer?.shippingAddress || formCustomer?.deliveryAddress || formCustomer?.delivery_address || ''
  // customerType, industry, and customerCategory are three separate fields - customerType must
  // never fall back to formCustomer.category (customerCategory's own value), or an existing
  // customer missing customer_type would display their Category in the Type dropdown instead.
  const customerType = formCustomer?.customerType || formCustomer?.type || ''
  const mapsLatitude = formCustomer?.mapsLatitude ?? formCustomer?.maps_latitude
  const mapsLongitude = formCustomer?.mapsLongitude ?? formCustomer?.maps_longitude
  const gstNumber = formCustomer?.gstNumber || formCustomer?.gst_number || ''

  return {
    ...baseFields,
    ...formCustomer,
    // Real, backend-assigned business ID (e.g. CS-10001-2027-0001) when editing - left blank on
    // a brand-new customer; the saved business ID is displayed in the header. Never
    // a frontend-fabricated placeholder, and never the internal UUID (`formCustomer.id`) either.
    customerId: formCustomer?.customerId || '',
    profileImage: formCustomer?.profileImage || formCustomer?.profile_image || '',
    customerType,
    customerName,
    legalBusinessName: formCustomer?.legalBusinessName || formCustomer?.businessName || formCustomer?.business_name || '',
    displayName: formCustomer?.displayName || customerName,
    primaryContactPerson: formCustomer?.primaryContactPerson || formCustomer?.primary_contact_person || customerName,
    mobileNumber: formCustomer?.mobileNumber || formCustomer?.phone || '',
    gstNumber: gstNumber === 'NA' ? '' : gstNumber,
    billingAddress,
    shippingAddress,
    sameAsBilling: Boolean(formCustomer?.sameAsBilling),
    assignedSalesOfficerId,
    creditLimit: formCustomer?.creditLimit ?? formCustomer?.credit_limit ?? 0,
    outstandingBalance: formCustomer?.outstandingBalance ?? formCustomer?.outstanding_balance ?? 0,
    customerSince: toDateInputValue(formCustomer?.customerSince || formCustomer?.customer_since) || today,
    status: formCustomer?.status || (formCustomer?.is_active === false ? 'inactive' : 'active'),
    googleMapsLocation:
      typeof mapsLatitude === 'number' && typeof mapsLongitude === 'number'
        ? `${mapsLatitude}, ${mapsLongitude}`
        : formCustomer?.googleMapsLocation || '',
    notes: formCustomer?.notes || '',
  }
}

function CustomerField({ children, className = '' }) {
  return <div className={className}>{children}</div>
}

function CustomerImageField({ value, uploading, error, onSelect, onRemove }) {
  const inputRef = useRef(null)
  const previewUrl = value ? getFileUrl(value) : ''

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-fg">Customer Image</label>
      <div className="flex items-center gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-neutral-50">
          {previewUrl ? (
            <img src={previewUrl} alt="Customer" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-7 text-neutral-300" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" loading={uploading} onClick={() => inputRef.current?.click()}>
            <Upload className="size-4" aria-hidden="true" />
            {previewUrl ? 'Replace' : 'Upload'}
          </Button>
          {previewUrl && !uploading && (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onSelect(file)
            }}
          />
        </div>
      </div>
      <p className="text-xs text-neutral-400">PNG or JPG, up to 5MB.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

const createUploadPreview = (file) => ({
  name: file.name,
  type: file.type,
  url: URL.createObjectURL(file),
})

const revokeUploadPreviewUrls = (previews = []) => {
  previews.forEach((preview) => URL.revokeObjectURL(preview.url))
}

// Chrome's built-in PDF viewer honors these Adobe "open parameters" as a URL hash - hides its
// own toolbar/side-panel/scrollbar chrome so an embedded PDF reads as a plain content thumbnail
// instead of a miniature scrollable viewer (still `pointer-events-none`d on top, as a fallback
// for viewers that don't honor the hash).
function pdfPreviewSrc(url) {
  return `${getFileUrl(url)}#toolbar=0&navpanes=0&scrollbar=0&statusbar=0&view=FitH`
}

function UploadPreview({ previews = [] }) {
  if (!previews.length) {
    return null
  }

  const visiblePreviews = previews.slice(0, 2)
  const remainingCount = previews.length - visiblePreviews.length

  return (
    <div className="flex min-w-0 items-center gap-2">
      {visiblePreviews.map((preview) => {
        const isImage = (preview.type || '').startsWith('image/')
        const isPdf = preview.type === 'application/pdf'

        return (
          <a
            key={`${preview.name}-${preview.url}`}
            href={getFileUrl(preview.url)}
            target="_blank"
            rel="noreferrer"
            title={`Preview ${preview.name}`}
            className="group relative flex size-16 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-neutral-200 bg-surface shadow-sm"
          >
            {isImage ? (
              <img src={getFileUrl(preview.url)} alt={preview.name} className="size-full object-cover" />
            ) : isPdf ? (
              <iframe
                src={pdfPreviewSrc(preview.url)}
                title={preview.name}
                scrolling="no"
                className="h-full w-[calc(100%+20px)] -mr-5 pointer-events-none border-0 bg-surface"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-neutral-500">
                <FileText className="size-5" aria-hidden="true" />
              </span>
            )}
            <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-[9px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              {preview.name}
            </span>
          </a>
        )
      })}
      {remainingCount > 0 && (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-surface text-xs font-semibold text-neutral-500">
          +{remainingCount}
        </span>
      )}
    </div>
  )
}

function DocumentThumbnail({ preview }) {
  if (!preview) {
    return (
      <div className="flex h-20 w-36 shrink-0 items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-surface text-neutral-300">
        <FileText className="size-6" aria-hidden="true" />
      </div>
    )
  }

  const isImage = (preview.type || '').startsWith('image/')
  const isPdf = preview.type === 'application/pdf'

  return (
    <a
      href={getFileUrl(preview.url)}
      target="_blank"
      rel="noreferrer"
      title={`Preview ${preview.name}`}
      className="flex h-20 w-36 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-surface transition-colors hover:border-primary-300 hover:bg-primary-50/50"
    >
      {isImage ? (
        <img src={getFileUrl(preview.url)} alt={preview.name} className="size-full object-cover" />
      ) : isPdf ? (
        <iframe
          src={pdfPreviewSrc(preview.url)}
          title={preview.name}
          scrolling="no"
          className="h-full w-[calc(100%+20px)] -mr-5 pointer-events-none border-0 bg-surface"
        />
      ) : (
        <FileText className="size-6 text-neutral-400" aria-hidden="true" />
      )}
    </a>
  )
}

// Same card layout as Company Settings' Documents tab (thumbnail box + Preview/Upload/Remove),
// kept visually consistent across the app - just fed from this form's own richer preview data
// (real image/PDF thumbnails, and a horizontal strip for the "other documents" multi-file slot).
function CustomerUploadField({ field, value, previews, onChange, onRemove, onUndoRemove, error, uploading = false, unsaved = false, pendingRemoval = false }) {
  // The label follows the real documents: an empty list ([] is truthy in JS) or an empty string means nothing is uploaded.
  const hasValue = Array.isArray(value) ? value.length > 0 : Boolean(value)
  const valueText = Array.isArray(value) ? `${value.length} file(s)` : value
  const primaryPreview = previews?.[0]
  const extraPreviews = previews?.slice(1) || []

  return (
    <div className="rounded-xl border border-neutral-100 bg-neutral-50/60 p-4">
      <div className="grid grid-cols-[9rem_1fr] gap-4">
        <DocumentThumbnail preview={primaryPreview} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold leading-5 text-neutral-900">
              {field.label}
              {field.required && <span className="text-red-500"> *</span>}
            </p>
            <Badge variant={uploading ? 'info' : pendingRemoval ? 'danger' : unsaved ? 'warning' : hasValue ? 'success' : 'neutral'}>
              {uploading ? 'Uploading…' : pendingRemoval ? 'Will be removed on Save' : unsaved ? 'Not saved yet' : hasValue ? 'Uploaded' : 'Not uploaded'}
            </Badge>
          </div>
          {field.description && <p className="mt-0.5 text-xs text-neutral-500">{field.description}</p>}
          {hasValue && !uploading && <p className={`mt-1 truncate text-xs font-medium ${pendingRemoval ? 'text-neutral-400 line-through' : 'text-primary-700'}`}>{valueText}</p>}

          {extraPreviews.length > 0 && (
            <div className="mt-2">
              <UploadPreview previews={extraPreviews} />
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {primaryPreview && (
              <button
                type="button"
                onClick={() => window.open(primaryPreview.url, '_blank', 'noreferrer')}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-neutral-200 bg-surface px-3.5 text-xs font-medium tracking-tight text-neutral-700 transition-all hover:border-primary-300 hover:bg-primary-50/60 hover:text-primary-700"
              >
                <Eye className="size-3.5" aria-hidden="true" />
                Preview
              </button>
            )}
            <label
              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3.5 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700 ${
                uploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'
              }`}
            >
              <Upload className="size-3.5" aria-hidden="true" />
              {uploading ? 'Uploading…' : field.multiple ? 'Upload Files' : 'Upload'}
              <input
                type="file"
                multiple={field.multiple}
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                className="sr-only"
                disabled={uploading}
                onChange={(event) => {
                  onChange(Array.from(event.target.files || []))
                  event.target.value = ''
                }}
              />
            </label>
            <button
              type="button"
              disabled={!hasValue || uploading}
              onClick={pendingRemoval ? onUndoRemove : onRemove}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-neutral-200 bg-surface px-3.5 text-xs font-medium tracking-tight text-neutral-700 transition-all hover:border-primary-300 hover:bg-primary-50/60 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {pendingRemoval ? 'Undo remove' : 'Remove'}
            </button>
          </div>
          {error && <span className="mt-2 block text-xs text-red-600">{error}</span>}
        </div>
      </div>
    </div>
  )
}

export default function CustomerForm({
  isOpen,
  onClose,
  customer,
  initialCustomer,
  onSave,
  salesOfficers = [],
  currentUser,
  saving = false,
  formError = '',
}) {
  const { visible, visibleErrors } = useFormFieldSettings('customer')
  // Admin-only GET /organizations/settings/options; every other role (or a failed call) keeps the lists above.
  const companyOptions = useCompanyOptions()
  const customerTypeChoices = useMemo(() => mergeOptions(customerTypeOptions, companyOptions?.customer_types, lowercaseValueOption), [companyOptions])
  const customerCategoryChoices = useMemo(() => mergeOptions(toOptions(optionValues.customerCategory), companyOptions?.customer_categories, plainOption), [companyOptions])
  const isSalesOfficer = currentUser?.role === ROLES.SALES_OFFICER
  const [formData, setFormData] = useState(baseFields)
  const [initialFormData, setInitialFormData] = useState(baseFields)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [activeSection, setActiveSection] = useState(formSections[0].id)
  const [uploadPreviews, setUploadPreviews] = useState({})
  const [uploadedFileUrls, setUploadedFileUrls] = useState({})
  const uploadPreviewsRef = useRef({})
  // Files THIS form uploaded and no save has taken yet (see useStagedUploads). Remove, replacing a file and leaving the
  // form without saving delete them; a file already on a saved customer is never touched.
  const uploads = useStagedUploads()
  // Which of them are waiting in which document field, so replacing or removing a field drops its own.
  const stagedFileIdsRef = useRef({})
  // The documents already on the customer being edited, per field: what a field shows again when its waiting upload is removed.
  const savedDocumentsRef = useRef({})
  // Saved documents the person pressed Remove on, per field. Nothing is deleted until Save; Back leaves them as they were.
  const [removedDocuments, setRemovedDocuments] = useState({})
  const [uploadingField, setUploadingField] = useState('')
  const [documentsError, setDocumentsError] = useState('')
  const [profileImageUploading, setProfileImageUploading] = useState(false)
  const [profileImageError, setProfileImageError] = useState('')
  const [mapPickerOpen, setMapPickerOpen] = useState(false)
  const [mapPickerStart, setMapPickerStart] = useState(null)
  // The values on screen now, for upload handlers that finish later.
  const formDataRef = useRef(formData)
  useEffect(() => { formDataRef.current = formData }, [formData])

  const salesOfficerOptions = useMemo(
    () => salesOfficers.map((user) => ({ value: user.id, label: user.name })),
    [salesOfficers],
  )
  const activeFormSection = formSections.find((sectionItem) => sectionItem.id === activeSection) || formSections[0]
  const activeSectionIndex = formSections.findIndex((sectionItem) => sectionItem.id === activeSection)
  const isFirstSection = activeSectionIndex <= 0
  const isLastSection = activeSectionIndex === formSections.length - 1

  const sectionOfField = (name) => formSections.find((sectionItem) => sectionItem.fields.some((field) => field.name === name))

  // Marks the fields of ONE tab that are empty or wrong, right away (the red dot and the message under the field come from
  // `errors`). Other tabs' messages are left as they are. Returns how many fields on that tab need attention.
  const checkSection = (sectionId) => {
    const tabErrors = Object.fromEntries(Object.entries(collectErrors()).filter(([name, message]) => message && sectionOfField(name)?.id === sectionId))
    setErrors((current) => ({
      ...Object.fromEntries(Object.entries(current).filter(([name]) => sectionOfField(name)?.id !== sectionId)),
      ...tabErrors,
    }))
    return Object.keys(tabErrors).length
  }

  // Leaving a tab (Back, a tab button) marks what is missing on it but never traps the person there.
  const openSection = (sectionId) => {
    if (sectionId !== activeSection) checkSection(activeSection)
    setActiveSection(sectionId)
  }

  const goToPreviousSection = () => {
    if (isFirstSection) return
    openSection(formSections[activeSectionIndex - 1].id)
  }

  // Next checks only the open tab: a problem keeps the person on it, marks the fields and says how many need attention.
  const goToNextSection = () => {
    if (isLastSection) return
    const count = checkSection(activeSection)
    if (count > 0) {
      setSubmitError(`${count} required field${count > 1 ? 's need' : ' needs'} attention on the "${activeFormSection.title}" tab before you continue.`)
      return
    }
    setSubmitError('')
    setActiveSection(formSections[activeSectionIndex + 1].id)
  }

  useEffect(() => {
    // A reset form (or a closed one) no longer shows what was uploaded before.
    uploads.discardAll()
    if (!isOpen) return

    const nextFormData = hydrateCustomer(customer || initialCustomer || {}, isSalesOfficer, currentUser, salesOfficerOptions)
    setFormData(nextFormData)
    setInitialFormData(nextFormData)
    setErrors({})
    setSubmitError('')
    setDocumentsError('')
    setActiveSection(formSections[0].id)
    setUploadPreviews((current) => {
      Object.values(current).forEach(revokeUploadPreviewUrls)
      uploadPreviewsRef.current = {}
      return {}
    })
    setUploadedFileUrls({})
    stagedFileIdsRef.current = {}
    setRemovedDocuments({})
    setProfileImageError('')
    setProfileImageUploading(false)
  }, [customer, currentUser, initialCustomer, isOpen, isSalesOfficer, salesOfficerOptions, uploads])

  useEffect(() => {
    if (!formError) return

    const sectionWithError = findSectionForApiError(formError)
    if (sectionWithError) setActiveSection(sectionWithError.id)
  }, [formError])

  useEffect(() => {
    if (!isOpen || !customer?.id) return

    let isMounted = true
    savedDocumentsRef.current = {}

    async function loadDocuments() {
      const result = await listCustomerDocuments(customer.id)
      if (!isMounted || !result.success) return

      const grouped = {}
      result.documents.forEach((doc) => {
        const field = doc.document_type === 'other' ? 'otherDocuments' : fieldByDocumentType[doc.document_type]
        if (!field) return
        if (!grouped[field]) grouped[field] = []
        grouped[field].push(doc)
      })

      if (Object.keys(grouped).length === 0) return

      savedDocumentsRef.current = Object.fromEntries(
        Object.entries(grouped).map(([field, docs]) => [field, docs.map((doc) => ({ id: doc.id, name: doc.name, type: doc.content_type, url: doc.url }))]),
      )
      // A field that already holds an upload waiting for Save keeps showing that upload.
      const shown = Object.entries(savedDocumentsRef.current).filter(([field]) => !stagedFileIdsRef.current[field])

      setUploadPreviews((current) => {
        const next = { ...current, ...Object.fromEntries(shown) }
        uploadPreviewsRef.current = next
        return next
      })

      setFormData((current) => ({ ...current, ...Object.fromEntries(shown.map(([field, docs]) => [field, documentFieldText(field, docs)])) }))
    }

    loadDocuments()

    return () => {
      isMounted = false
    }
  }, [isOpen, customer?.id])

  useEffect(() => {
    return () => {
      Object.values(uploadPreviewsRef.current).forEach(revokeUploadPreviewUrls)
    }
  }, [])

  // Discard the earlier upload of a field (never a file a save has taken).
  const discardStagedFiles = (name) => {
    const staged = stagedFileIdsRef.current[name]
    if (!staged) return

    uploads.discard(...(Array.isArray(staged) ? staged : [staged]).filter(Boolean))
    delete stagedFileIdsRef.current[name]
  }

  // Files are uploaded one by one: when a later one fails, the ones that did go up are not used.
  const dropUnused = (files = []) => files.forEach((file) => { if (file.file_id) deleteFile(file.file_id) })

  const toUploadPreviews = (uploadedFiles, selectedFiles) => uploadedFiles.map((file, index) => ({
    name: file.name || selectedFiles[index]?.name || 'Uploaded file',
    type: file.content_type || selectedFiles[index]?.type || '',
    url: file.url,
  }))

  // Editing a saved customer: the file goes up now, but only Save attaches it. Until then its id waits in this form, and
  // leaving the form deletes it. A new single document replaces the waiting one; "other documents" collect, and the API
  // adds them to the ones already saved.
  const stageForSavedCustomer = async (name, selectedFiles) => {
    setDocumentsError('')
    setUploadingField(name)
    const result = await uploadGenericFiles(selectedFiles)
    setUploadingField('')

    if (!result.success) {
      dropUnused(result.uploadedFiles)
      setDocumentsError(result.error)
      return
    }

    result.files.forEach(uploads.remember)
    const multiple = name === 'otherDocuments'
    if (!multiple) discardStagedFiles(name)
    const fileIds = result.files.map((file) => file.file_id).filter(Boolean)
    const staged = multiple ? [...(stagedFileIdsRef.current[name] || []), ...fileIds] : fileIds[0] || ''
    stagedFileIdsRef.current[name] = staged

    const kept = multiple && !removedDocuments[name] ? uploadPreviewsRef.current[name] || [] : []
    const shown = [...kept, ...toUploadPreviews(result.files, selectedFiles)]
    uploadPreviewsRef.current = { ...uploadPreviewsRef.current, [name]: shown }
    setUploadPreviews(uploadPreviewsRef.current)
    setUploadedFileUrls((current) => ({ ...current, [name]: staged }))
    updateField(name, documentFieldText(name, shown))
  }

  const handleUploadChange = async (name, files) => {
    const selectedFiles = Array.from(files || [])
    if (selectedFiles.length === 0) return

    if (customer?.id) {
      await stageForSavedCustomer(name, selectedFiles)
      return
    }

    // No customer to attach documents to yet (still creating) — upload via the generic
    // endpoint and keep the file_id staged until the customer is actually saved.
    const fileNames = selectedFiles.map((file) => file.name).join(', ')

    setDocumentsError('')
    setUploadingField(name)
    setUploadPreviews((current) => {
      revokeUploadPreviewUrls(current[name])
      const nextPreviews = { ...current, [name]: selectedFiles.map(createUploadPreview) }
      uploadPreviewsRef.current = nextPreviews
      return nextPreviews
    })
    updateField(name, fileNames)

    const result = await uploadGenericFiles(selectedFiles)
    setUploadingField('')

    if (!result.success) {
      dropUnused(result.uploadedFiles)
      // The field is emptied below, so its earlier upload goes too.
      discardStagedFiles(name)
      setDocumentsError(result.error)
      setUploadedFileUrls((current) => {
        const { [name]: removed, ...remaining } = current
        void removed
        return remaining
      })
      updateField(name, '')
      return
    }

    result.files.forEach(uploads.remember)
    discardStagedFiles(name)
    const fileIds = result.files.map((file) => file.file_id).filter(Boolean)
    stagedFileIdsRef.current[name] = name === 'otherDocuments' ? fileIds : fileIds[0]

    setUploadPreviews((current) => {
      revokeUploadPreviewUrls(current[name])
      const nextPreviews = { ...current, [name]: toUploadPreviews(result.files, selectedFiles) }
      uploadPreviewsRef.current = nextPreviews
      return nextPreviews
    })
    // The customer doesn't exist yet - stage the file_id (not the url) so the eventual
    // POST /customers create call can attach it via the profile's documents section.
    setUploadedFileUrls((current) => ({
      ...current,
      [name]: name === 'otherDocuments' ? fileIds : fileIds[0] || '',
    }))
  }

  const handleUploadRemove = async (name) => {
    const customerId = customer?.id

    if (!customerId) {
      discardStagedFiles(name)
      setUploadPreviews((current) => {
        revokeUploadPreviewUrls(current[name])
        const { [name]: removed, ...remaining } = current
        void removed
        uploadPreviewsRef.current = remaining
        return remaining
      })
      setUploadedFileUrls((current) => {
        const { [name]: removed, ...remaining } = current
        void removed
        return remaining
      })
      updateField(name, '')
      return
    }

    // An upload still waiting for Save: only that goes, and what is saved on the customer shows again.
    if (stagedFileIdsRef.current[name]) {
      discardStagedFiles(name)
      const saved = savedDocumentsRef.current[name]
      const { [name]: removed, ...remaining } = uploadPreviewsRef.current
      revokeUploadPreviewUrls(removed)
      uploadPreviewsRef.current = saved ? { ...remaining, [name]: saved } : remaining
      setUploadPreviews(uploadPreviewsRef.current)
      setUploadedFileUrls((current) => {
        const { [name]: dropped, ...others } = current
        void dropped
        return others
      })
      updateField(name, saved ? documentFieldText(name, saved) : '')
      return
    }

    // Existing customer: the documents are attached server-side, so Remove only MARKS them. The DELETE calls run on Save (after
    // the customer PATCH succeeded, see updateCustomer); Back without saving leaves the saved files exactly as they were.
    const docsToRemove = (uploadPreviewsRef.current[name] || uploadPreviews[name] || []).filter((doc) => doc.id)
    if (docsToRemove.length === 0) {
      updateField(name, '')
      return
    }

    setDocumentsError('')
    setRemovedDocuments((current) => ({ ...current, [name]: docsToRemove }))
  }

  const handleUploadUndoRemove = (name) => {
    setRemovedDocuments((current) => {
      const { [name]: restored, ...others } = current
      void restored
      return others
    })
  }

  // A waiting upload counts as a change even when its file name matches the saved one.
  const hasChanges = !customer || Object.keys(uploadedFileUrls).length > 0 || Object.keys(removedDocuments).length > 0 || JSON.stringify(normalizeComparableForm(formData)) !== JSON.stringify(normalizeComparableForm(initialFormData))

  const updateField = (field, value) => {
    setFormData((current) => {
      const next = { ...current, [field]: value }

      if (field === 'customerName' && !current.displayName) {
        next.displayName = value
      }

      if (field === 'customerName' && !current.primaryContactPerson) {
        next.primaryContactPerson = value
      }

      if (field === 'billingAddress' && current.sameAsBilling) {
        next.shippingAddress = value
      }

      if (field === 'sameAsBilling' && value) {
        next.shippingAddress = current.billingAddress
      }

      // Editing the shipping field directly means it's no longer "same as billing" -
      // the checkbox must reflect that instead of silently staying checked and wrong.
      if (field === 'shippingAddress' && current.sameAsBilling && value !== current.billingAddress) {
        next.sameAsBilling = false
      }

      return next
    })

    setErrors((current) => ({ ...current, [field]: '' }))
    setSubmitError('')
  }

  // Profile image: upload once to POST /files/upload, keep the returned file_id in formData so
  // the eventual create/update sends it as basic_information.profile_image_id.
  const handleProfileImageChange = async (file) => {
    if (!file.type.startsWith('image/')) {
      setProfileImageError('Please choose an image file (PNG or JPG).')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileImageError('Image must be 5MB or smaller.')
      return
    }

    setProfileImageError('')
    setProfileImageUploading(true)
    const result = await uploadFile(file)
    setProfileImageUploading(false)

    if (!result.success) {
      setProfileImageError(result.error)
      return
    }

    uploads.remember(result.file)
    uploads.discard(formDataRef.current.profileImage)
    updateField('profileImage', result.file.file_id || result.file.url || '')
  }

  // Every rule of the form as a plain result (nothing is set here): Save runs all of it, Next / leaving a tab only the part
  // that belongs to that tab.
  const collectErrors = () => {
    const nextErrors = {}

    if (!formData.customerName.trim()) nextErrors.customerName = 'Customer name is required.'
    if (formData.customerName.trim().length > 100) nextErrors.customerName = 'Customer name must be 100 characters or fewer.'
    if (!formData.customerType) nextErrors.customerType = 'Customer type is required.'
    if (!formData.customerSince) nextErrors.customerSince = 'Customer since date is required.'
    if (!formData.status) nextErrors.status = 'Status is required.'
    if (!formData.primaryContactPerson.trim()) nextErrors.primaryContactPerson = 'Primary contact person is required.'
    if (!formData.mobileNumber.trim()) nextErrors.mobileNumber = 'Mobile number is required.'
    else if (!phonePattern.test(formData.mobileNumber.trim())) nextErrors.mobileNumber = 'Enter a valid mobile number.'
    if (formData.alternateMobileNumber.trim() && !phonePattern.test(formData.alternateMobileNumber.trim())) {
      nextErrors.alternateMobileNumber = 'Enter a valid mobile number.'
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) nextErrors.email = 'Enter a valid email address.'
    if (formData.website && !/^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(formData.website.trim())) {
      nextErrors.website = 'Enter a valid website (e.g. www.example.com).'
    }
    if (formData.gstNumber && !gstNumberPattern.test(formData.gstNumber.trim().toUpperCase())) nextErrors.gstNumber = 'Enter a valid GST number.'
    if (!formData.billingAddress.trim()) nextErrors.billingAddress = 'Billing address is required.'
    if (!formData.city.trim()) nextErrors.city = 'City is required.'
    if (!String(formData.state || '').trim()) nextErrors.state = 'State is required.'
    if (!String(formData.country || '').trim()) nextErrors.country = 'Country is required.'
    if (!String(formData.pinZipCode || '').trim()) nextErrors.pinZipCode = 'PIN/ZIP code is required.'
    else if (String(formData.country || '').trim().toLowerCase() === 'india' && !pinCodePattern.test(String(formData.pinZipCode).trim())) nextErrors.pinZipCode = 'Enter a valid 6-digit PIN code.'
    if (!formData.assignedSalesOfficerId) nextErrors.assignedSalesOfficerId = 'Assign a sales representative.'
    if (formData.creditLimit !== '' && !Number.isFinite(Number(formData.creditLimit))) nextErrors.creditLimit = 'Enter a valid amount.'
    else if (Number(formData.creditLimit) < 0) nextErrors.creditLimit = 'Credit limit cannot be negative.'
    else if (/e/i.test(String(formData.creditLimit))) nextErrors.creditLimit = 'Enter a plain number, not scientific notation.'

    for (const key of Object.keys(nextErrors)) { if (!visibleErrors(nextErrors)[key]) delete nextErrors[key] }
    return nextErrors
  }

  const validate = () => {
    const nextErrors = collectErrors()
    setErrors(nextErrors)

    const errorFieldNames = Object.keys(nextErrors)
    if (errorFieldNames.length > 0) {
      const sectionWithError = formSections.find((sectionItem) =>
        sectionItem.fields.some((field) => errorFieldNames.includes(field.name)),
      )

      if (sectionWithError) setActiveSection(sectionWithError.id)
      setSubmitError(
        `Can't save yet — ${errorFieldNames.length} required field${errorFieldNames.length > 1 ? 's need' : ' needs'} attention on the "${sectionWithError?.title || 'form'}" tab.`,
      )
      return false
    }

    setSubmitError('')
    return true
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!hasChanges || saving) return
    if (uploadingField) {
      setSubmitError('Please wait for the file upload to finish before saving.')
      return
    }
    if (!validate()) return

    const payload = {
      ...formData,
      ...uploadedFileUrls,
      name: formData.customerName.trim(),
      type: formData.customerType,
      phone: formData.mobileNumber.trim(),
      email: formData.email.trim(),
      gstNumber: formData.gstNumber ? formData.gstNumber.trim().toUpperCase() : null,
      businessName: formData.legalBusinessName.trim() || formData.customerName.trim(),
      billingAddress: formData.billingAddress.trim(),
      deliveryAddress: formData.shippingAddress.trim() || formData.billingAddress.trim(),
      creditLimit: Number(formData.creditLimit) || 0,
      notes: formData.notes.trim(),
      isActive: formData.status !== 'inactive' && formData.status !== 'blacklisted',
      // Saved documents marked with Remove: deleted only now, after the customer update succeeded.
      removedDocumentIds: Object.values(removedDocuments).flat().map((doc) => doc.id).filter(Boolean),
    }

    // Files named in this save may end up on the customer; only a definite rejection hands them back.
    const sent = uploads.take(payload)
    Promise.resolve(onSave(payload)).then((outcome) => uploads.settle(sent, outcome))
  }

  const openMapPicker = () => {
    setMapPickerStart(parseMapsCoordinates(formData.googleMapsLocation))
    setMapPickerOpen(true)
  }

  // Called when the user presses "Use this location" in the map popup.
  // Saves the coordinates and fills Billing Address (the street part), City, State, PIN and Country from the
  // picked point. A field the geocoder gave nothing usable for is left as it was (never blanked); State and
  // Country are only set when they match the dropdown. Shipping follows billing only while "Same as billing"
  // is ticked; otherwise it is not touched. Everything goes through formData, so it is saved with the form.
  const handleMapLocationSelected = (place) => {
    const patch = addressPatchFromPlace(place, { states: optionValues.state, countries: optionValues.country })
    setFormData((current) => {
      const next = { ...current, googleMapsLocation: `${place.lat}, ${place.lng}` }
      if (patch.street) {
        next.billingAddress = patch.street
        if (current.sameAsBilling) next.shippingAddress = patch.street
      }
      if (patch.city) next.city = patch.city
      if (patch.state) next.state = patch.state
      if (patch.pinZipCode) next.pinZipCode = patch.pinZipCode
      if (patch.country) next.country = patch.country
      return next
    })
    setErrors((current) => ({
      ...current,
      googleMapsLocation: '',
      ...(patch.street ? { billingAddress: '' } : {}),
      ...(patch.city ? { city: '' } : {}),
      ...(patch.state ? { state: '' } : {}),
      ...(patch.pinZipCode ? { pinZipCode: '' } : {}),
      ...(patch.country ? { country: '' } : {}),
    }))
    setSubmitError('')
  }

  const renderField = (field) => {
    if (!visible(field.name)) return null
    const commonProps = {
      label: field.label,
      value: formData[field.name] ?? '',
      onChange: (event) => updateField(field.name, event.target.value),
      error: errors[field.name],
      required: field.required,
      placeholder: field.placeholder,
      maxLength: field.maxLength,
    }

    if (field.input === 'select') {
      // State: every Indian state / UT, searchable; a saved value that is not in the list is still shown and kept.
      const options = field.name === 'customerType' ? customerTypeChoices : field.name === 'customerCategory' ? customerCategoryChoices : field.name === 'state' ? stateOptionsFor(formData.state) : field.name === 'leadSource' ? leadSourceOptionsFor(formData.leadSource) : toOptions(optionValues[field.name] || [])

      return (
        <Select
          {...commonProps}
          options={options}
          searchable={field.name === 'state'}
          placeholder={`Select ${field.label.toLowerCase()}`}
        />
      )
    }

    if (field.input === 'salesOfficer') {
      return (
        <Select
          {...commonProps}
          options={salesOfficerOptions}
          placeholder="Select sales representative"
          disabled={isSalesOfficer}
        />
      )
    }

    if (field.input === 'textarea') {
      return <Input {...commonProps} as="textarea" />
    }

    if (field.input === 'map') {
      const encodedLocation = encodeURIComponent(formData[field.name] || '')
      const mapUrl = formData[field.name]
        ? `https://www.google.com/maps/search/?api=1&query=${encodedLocation}`
        : 'https://www.google.com/maps'

      return (
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-fg">
            {field.label}
            {field.required && <span className="text-red-500"> *</span>}
          </label>
          <div className={`flex rounded-xl border bg-neutral-50 transition-all focus-within:bg-surface focus-within:ring-4 ${
            errors[field.name]
              ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-500/15'
              : 'border-neutral-200 focus-within:border-primary-400 focus-within:ring-primary-500/12'
          }`}>
            <input
              value={formData[field.name] || ''}
              onChange={(event) => updateField(field.name, event.target.value)}
              placeholder={field.placeholder}
              required={field.required}
              className="min-w-0 flex-1 rounded-l-xl bg-transparent px-3.5 py-2.5 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
            />
            <button
              type="button"
              onClick={openMapPicker}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-r-xl border-l border-neutral-200 px-3.5 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50"
              title="Pick location on map"
            >
              <LocateFixed className="size-4" aria-hidden="true" />
              Pick
            </button>
          </div>
          {formData[field.name] && (
            <a href={mapUrl} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary-700 hover:underline">
              View on Google Maps
            </a>
          )}
          {errors[field.name] && <span className="text-xs text-red-600">{errors[field.name]}</span>}
        </div>
      )
    }

    if (field.input === 'checkbox') {
      return (
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm font-medium text-neutral-700">
          <input
            type="checkbox"
            checked={Boolean(formData[field.name])}
            onChange={(event) => updateField(field.name, event.target.checked)}
            className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20"
          />
          {field.label}
        </label>
      )
    }

    if (field.input === 'image') {
      return (
        <CustomerImageField
          value={formData.profileImage}
          uploading={profileImageUploading}
          error={profileImageError}
          onSelect={handleProfileImageChange}
          onRemove={() => {
            uploads.discard(formData.profileImage)
            updateField('profileImage', '')
            setProfileImageError('')
          }}
        />
      )
    }

    if (field.input === 'file') {
      return (
        <CustomerUploadField
          field={field}
          value={formData[field.name]}
          previews={uploadPreviews[field.name]}
          onChange={(files) => handleUploadChange(field.name, files)}
          onRemove={() => handleUploadRemove(field.name)}
          onUndoRemove={() => handleUploadUndoRemove(field.name)}
          pendingRemoval={Boolean(removedDocuments[field.name]) && !uploadedFileUrls[field.name]}
          error={errors[field.name]}
          uploading={uploadingField === field.name}
          unsaved={Boolean(customer?.id && uploadedFileUrls[field.name])}
        />
      )
    }

    return (
      <Input
        {...commonProps}
        type={field.input === 'date' ? 'date' : field.input === 'number' ? 'number' : field.input === 'email' ? 'email' : field.input === 'url' ? 'url' : field.input === 'tel' ? 'tel' : 'text'}
        min={field.input === 'number' ? '0' : undefined}
        step={field.input === 'number' ? 'any' : undefined}
        inputMode={field.input === 'number' ? 'decimal' : field.input === 'tel' ? 'tel' : undefined}
        // Money/decimal fields: block the keystrokes that would otherwise let scientific
        // notation ("1e5") or a leading minus sign through a native number input.
        onKeyDown={field.input === 'number' ? (event) => { if (['e', 'E', '+', '-'].includes(event.key)) event.preventDefault() } : undefined}
        onChange={(event) => updateField(field.name, field.name === 'gstNumber' ? event.target.value.toUpperCase() : event.target.value)}
      />
    )
  }

  if (!isOpen) return null

  return (
    <div>
      <form
        onSubmit={handleSubmit}
        className="w-full overflow-hidden rounded-2xl border border-neutral-100 bg-surface shadow-(--shadow-card)"
      >
        <div className="grid items-start" style={{ gridTemplateColumns: '22rem minmax(0, 1fr)' }}>
          <aside className="border-b border-neutral-100 p-4 lg:border-b-0 lg:border-r lg:p-4">
            <nav className="sticky top-6 flex flex-col gap-1.5">
              {formSections.map((sectionItem) => {
                const Icon = sectionItem.icon
                const isActive = sectionItem.id === activeSection
                // A tab that holds a field with an error is marked red, so the person does not have to guess where it is.
                const hasError = Object.entries(errors).some(([name, message]) => message && sectionOfField(name)?.id === sectionItem.id)

                return (
                  <button
                    key={sectionItem.id}
                    type="button"
                    onClick={() => openSection(sectionItem.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-surface text-primary-700 shadow-(--shadow-xs) ring-1 ring-neutral-200'
                        : 'text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900'
                    }`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className={`truncate ${hasError ? 'text-red-600' : ''}`}>{sectionItem.title}</span>
                    {hasError && <span className="ml-auto size-2 shrink-0 rounded-full bg-red-500" aria-label="This tab has an error" />}
                  </button>
                )
              })}
            </nav>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col p-6">
            <div className="flex flex-col gap-4 border-b border-neutral-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-lg font-semibold text-neutral-900">{activeFormSection.title}</p>
                <p className="mt-1 text-sm text-neutral-500">{activeFormSection.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {customer && formData.customerId && <Badge variant="neutral">Customer ID: {formData.customerId}</Badge>}
                {customer && (
                  <Badge variant={customer.outstandingBalance > 0 ? 'warning' : 'neutral'}>
                    Outstanding {formatCurrency(customer.outstandingBalance || 0)}
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-primary-700 text-primary-700 hover:border-primary-700 hover:bg-primary-50 hover:text-primary-700"
                  onClick={onClose}
                >
                  Back to Customers
                </Button>
              </div>
            </div>

            <section className="border-b border-neutral-100 py-5">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {activeFormSection.fields.filter((field) => visible(field.name)).map((field) => {
                  if (
                    activeFormSection.id === 'payment-information'
                    && !isPaymentDetailFieldVisible(field.name, formData.preferredPaymentMethod)
                  ) {
                    return null
                  }

                  return (
                  <Fragment key={field.name}>
                    <CustomerField className={field.wide ? 'lg:col-span-2' : ''}>
                      {renderField(field)}
                    </CustomerField>
                    {activeFormSection.id === 'address-information' && field.name === 'shippingAddress' && (
                      <label className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-3.5 text-sm text-neutral-600 lg:col-span-2">
                        <input
                          type="checkbox"
                          checked={formData.sameAsBilling}
                          onChange={(event) => updateField('sameAsBilling', event.target.checked)}
                          className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20"
                        />
                        Shipping address same as billing address
                      </label>
                    )}
                    {activeFormSection.id === 'payment-information' && field.name === 'preferredPaymentMethod' && formData.preferredPaymentMethod === 'Card' && (
                      <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-xs text-neutral-500 lg:col-span-2">
                        Card payment details aren't collected or stored here - this only records that the customer prefers to pay by card.
                      </p>
                    )}
                  </Fragment>
                  )
                })}
              </div>
            </section>

            {(formError || submitError || documentsError) && (
              <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError || submitError || documentsError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={goToPreviousSection} disabled={saving || isFirstSection}>
                Back
              </Button>
              {/* The keys matter: without them React turns the clicked "Next" node into the submit button during the
                  same click, and the browser then submits the form on arriving at the last tab. */}
              {isLastSection ? (
                <Button key="save" type="submit" loading={saving} disabled={!hasChanges}>
                  {customer ? 'Save Changes' : 'Add New Customer'}
                </Button>
              ) : (
                <Button key="next" type="button" onClick={goToNextSection} disabled={saving}>
                  Next
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>
      <MapPickerModal
        isOpen={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        onSelect={handleMapLocationSelected}
        initialPosition={mapPickerStart}
      />
    </div>
  )
}
