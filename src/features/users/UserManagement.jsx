import ActionMenu from '../../components/ui/ActionMenu'
import SortableHeaderCell from '../../components/ui/SortableHeaderCell'
import { useSortState } from '../../hooks/useSortState'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Banknote,
  BriefcaseBusiness,
  Edit,
  FileText,
  KeyRound,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import ListFilterPanel, { FilterDateRange } from '../../components/ui/ListFilterPanel'
import PaginationFooter from '../../components/ui/PaginationFooter'
import { ListTableToolbar } from '../../components/ui/ListPresentation'
import { isWithinDateRange, resolveDateRange } from '../../utils/dateRange'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import { ROLES, roleLabels } from '../../auth/roles'
import { RequirePermission } from '../../auth/RequirePermission'
import { useAuthStore } from '../../store/authStore'
import { useEntitlements } from '../../entitlements/EntitlementsContext'
import PlanRestricted from '../../entitlements/PlanRestricted'
import { isValidEmail } from '../../utils/email'
import { INDIAN_MOBILE_ERROR, normalizeIndianMobile } from '../../utils/indianMobile'
import { LIMIT_KEYS } from '../../entitlements/entitlementKeys'
import { getFileUrl, uploadFiles as uploadGenericFiles } from '../../api/files'
import { createUser, listRoles, listUsers, permanentlyDeleteUser, updateUserStatus } from '../../api/users'
import { getSystemRoleFromRoleName, normalizeApiUser, staffRoleOptions } from './userRoleUtils'
import { useFormFieldSettings } from '../../fieldSettings/useFormFieldSettings'
import ResetPasswordModal from './ResetPasswordModal'
import DeleteStaffModal from './DeleteStaffModal'
import { INDIAN_STATE_OPTIONS, stateOptionsFor } from '../../constants/indianStates'

const staffRoleSelectOptions = staffRoleOptions.map((role) => ({
  value: role,
  label: roleLabels[role],
}))

const genderOptions = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]

const maritalStatusOptions = [
  { value: 'single', label: 'Single' },
  { value: 'married', label: 'Married' },
  { value: 'divorced', label: 'Divorced' },
  { value: 'widowed', label: 'Widowed' },
]

const bloodGroupOptions = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((value) => ({ value, label: value }))

const countryOptions = [
  { value: 'india', label: 'India' },
  { value: 'usa', label: 'United States' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'uae', label: 'United Arab Emirates' },
]

const employmentTypeOptions = [
  { value: 'full_time', label: 'Full Time' },
  { value: 'part_time', label: 'Part Time' },
  { value: 'contract', label: 'Contract' },
  { value: 'intern', label: 'Intern' },
  { value: 'temporary', label: 'Temporary' },
]

const employeeStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'probation', label: 'Probation' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'notice_period', label: 'Notice Period' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'retired', label: 'Retired' },
]

const shiftOptions = [
  { value: 'general', label: 'General' },
  { value: 'morning', label: 'Morning' },
  { value: 'evening', label: 'Evening' },
  { value: 'night', label: 'Night' },
]

const identityProofOptions = [
  { value: 'aadhaar', label: 'Aadhaar' },
  { value: 'pan', label: 'PAN' },
  { value: 'voter-id', label: 'Voter ID' },
  { value: 'passport', label: 'Passport' },
  { value: 'driving-license', label: 'Driving License' },
]

const languageOptions = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'mr', label: 'Marathi' },
]

const timeZoneOptions = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai' },
]

const systemStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'locked', label: 'Locked' },
]


const initialStaffFormData = {
  employeeId: '',
  firstName: '',
  lastName: '',
  name: '',
  gender: '',
  dateOfBirth: '',
  maritalStatus: '',
  bloodGroup: '',
  nationality: '',
  profilePictureName: '',
  mobileNumber: '',
  alternateMobileNumber: '',
  personalEmail: '',
  email: '',
  emergencyContactName: '',
  emergencyContactNumber: '',
  emergencyContactRelationship: '',
  currentAddress: '',
  permanentAddress: '',
  city: '',
  state: '',
  country: '',
  pinCode: '',
  role: ROLES.SALES_OFFICER,
  role_id: '',
  designation: '',
  reportingManager: '',
  employmentType: '',
  dateOfJoining: '',
  dateOfExit: '',
  workLocation: '',
  shift: '',
  employeeStatus: 'active',
  username: '',
  password: '',
  confirmPassword: '',
  basicSalary: '',
  bankName: '',
  accountNumber: '',
  ifscSwiftCode: '',
  accountHolderName: '',
  upiId: '',
  identityProofType: '',
  identityDocumentsName: '',
  resumeCvName: '',
  offerLetterName: '',
  appointmentLetterName: '',
  experienceCertificatesName: '',
  educationalCertificatesName: '',
  skills: '',
  language: '',
  timeZone: '',
  systemStatus: 'active',
  sendNotification: true,
}

const staffFormSections = [
  { number: '1', title: 'Basic Information', description: 'Employee identity and personal profile details.', icon: UserRound },
  { number: '2', title: 'Contact Information', description: 'Primary, secondary, and emergency contact details.', icon: Phone },
  { number: '3', title: 'Address Information', description: 'Residential and regional address details.', icon: MapPin },
  { number: '4', title: 'Employment Information', description: 'Role, reporting, joining, location, and employee status.', icon: BriefcaseBusiness },
  { number: '5', title: 'Login & Security', description: 'Authentication credentials and invitation settings.', icon: ShieldCheck },
  { number: '6', title: 'Payroll Information', description: 'Salary bank and payment details.', icon: Banknote },
  { number: '7', title: 'Uploads', description: 'Compliance, onboarding, and qualification documents.', icon: FileText },
  { number: '8', title: 'System Preferences', description: 'Application language, timezone, and account status.', icon: Settings },
]

const staffRequiredFieldsBySection = {
  1: [
    { key: 'firstName', label: 'First Name' },
    { key: 'lastName', label: 'Last Name' },
  ],
  2: [
    { key: 'mobileNumber', label: 'Mobile Number' },
    { key: 'email', label: 'Official Email' },
  ],
  4: [
    { key: 'role', label: 'Role' },
    { key: 'designation', label: 'Designation' },
    { key: 'employmentType', label: 'Employment Type' },
    { key: 'dateOfJoining', label: 'Date of Joining' },
    { key: 'shift', label: 'Shift' },
    { key: 'employeeStatus', label: 'Employee Status' },
  ],
  5: [
    { key: 'username', label: 'Username' },
    { key: 'password', label: 'Password' },
    { key: 'confirmPassword', label: 'Confirm Password' },
  ],
  7: [
    { key: 'identityProofType', label: 'Identity Proof Type' },
    { key: 'identityDocumentsName', label: 'Identity Proof File' },
  ],
  8: [
    { key: 'systemStatus', label: 'Status' },
  ],
}

const getInitials = (name = '') =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

function StaffAvatar({ name, photoUrl, size = 'size-9', textSize = 'text-xs' }) {
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setImageFailed(false)
  }, [photoUrl])

  if (photoUrl && !imageFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${size} shrink-0 rounded-full object-cover ring-1 ring-primary-100`}
        onError={() => setImageFailed(true)}
      />
    )
  }

  return (
    <div className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-primary-50 ${textSize} font-semibold text-primary-700 ring-1 ring-primary-100`}>
      {getInitials(name)}
    </div>
  )
}

function StaffSection({ number, title, description, children }) {
  void title
  void description

  return (
    <section id={`staff-section-${number}`} className="scroll-mt-6 border-b border-neutral-100 py-5 first:pt-0 last:border-b-0">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>
    </section>
  )
}

function StaffField({ description, format, required, children, className = '', fieldName }) {
  void description
  void format
  void required
  // Object Field Settings: an optional employee field an admin has hidden is not rendered at all.
  const { visible } = useFormFieldSettings('employee')
  if (fieldName && !visible(fieldName)) return null

  return (
    <div className={className}>
      {children}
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

function UploadPreview({ previews = [] }) {
  if (!previews.length) {
    return (
      <div className="flex h-16 min-w-28 cursor-pointer items-center justify-center rounded-lg border border-dashed border-neutral-200 bg-surface px-3 text-xs font-medium text-neutral-400">
        Preview
      </div>
    )
  }

  const visiblePreviews = previews.slice(0, 2)
  const remainingCount = previews.length - visiblePreviews.length

  return (
    <div className="flex min-w-0 items-center gap-2">
      {visiblePreviews.map((preview) => {
        const isImage = preview.type.startsWith('image/')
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
              <iframe src={getFileUrl(preview.url)} title={preview.name} className="size-full pointer-events-none border-0 bg-surface" />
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

function StaffUploadField({
  label,
  name,
  value,
  previews,
  required = false,
  accept,
  multiple = false,
  uploading = false,
  onChange,
  onRemove,
}) {
  const { visible } = useFormFieldSettings('employee')
  if (name && !visible(name)) return null

  return (
    <div className="flex min-h-28 items-center rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
      <div className="grid w-full grid-cols-1 gap-3 xl:grid-cols-[minmax(10rem,1fr)_auto_auto] xl:items-center">
        <div className="min-w-0 pr-2">
          <p className="text-sm font-semibold leading-5 text-neutral-900">
            {label}
            {required && <span className="text-red-500"> *</span>}
          </p>
          {value && <p className="mt-1 truncate text-xs font-medium text-primary-700">{value}</p>}
        </div>
        <div className="flex shrink-0 items-center justify-center">
          <UploadPreview previews={previews} />
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2">
          <label className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700 ${
            uploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'
          }`}>
            <Upload className="size-3.5" aria-hidden="true" />
            {uploading ? 'Uploading...' : 'Upload'}
            <input
              type="file"
              accept={accept}
              multiple={multiple}
              className="sr-only"
              disabled={uploading}
              onChange={(event) => {
                const files = Array.from(event.target.files || [])
                onChange(name, files)
                event.target.value = ''
              }}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-full px-3 text-xs"
            disabled={!value || uploading}
            onClick={() => onRemove(name)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>
    </div>
  )
}

function IdentityProofUploadField({
  proofValue,
  fileValue,
  previews,
  options,
  onProofChange,
  onFileChange,
  onRemove,
  uploading = false,
}) {
  const { visible } = useFormFieldSettings('employee')
  const proofTypeVisible = visible('identityProofType')
  if (!proofTypeVisible && !visible('identityDocumentsName')) return null

  return (
    <div className="flex min-h-28 items-center rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
      <div className="grid w-full grid-cols-1 gap-3 xl:grid-cols-[minmax(10rem,1fr)_auto_auto] xl:items-center">
        <div className="min-w-0">
          {proofTypeVisible && (
            <Select
              label="Identity Proofs"
              name="identityProofType"
              options={options}
              value={proofValue}
              onChange={onProofChange}
              required
            />
          )}
          {fileValue && <p className="mt-1 truncate text-xs font-medium text-primary-700">{fileValue}</p>}
        </div>
        <div className="flex shrink-0 items-center justify-center">
          <UploadPreview previews={previews} />
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2">
          <label className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 text-xs font-medium tracking-tight text-white shadow-[0_8px_18px_-8px_rgb(0_9_42/0.45)] transition-all hover:from-primary-500 hover:to-primary-700 ${
            uploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'
          }`}>
            <Upload className="size-3.5" aria-hidden="true" />
            {uploading ? 'Uploading...' : 'Upload'}
            <input
              type="file"
              accept="application/pdf,image/*"
              className="sr-only"
              disabled={uploading}
              onChange={(event) => {
                const files = Array.from(event.target.files || [])
                onFileChange('identityDocumentsName', files)
                event.target.value = ''
              }}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-full px-3 text-xs"
            disabled={!fileValue || uploading}
            onClick={() => onRemove('identityDocumentsName')}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Remove
          </Button>
        </div>
      </div>
    </div>
  )
}

export default function UserManagement() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const currentUser = useAuthStore((state) => state.currentUser)
  const isAdmin = currentUser?.role === ROLES.ADMIN
  const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN
  const { getLimit } = useEntitlements()
  const [users, setUsers] = useState([])
  // Plan seats = ACTIVE users only (the backend's rule), counted over the whole roster - never the
  // role/search-filtered list on screen, and never inactive users. null until first known.
  const [activeSeatCount, setActiveSeatCount] = useState(null)
  const [roles, setRoles] = useState([])
  const [activeRoleFilter, setActiveRoleFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [pageSize, setPageSize] = useState('10')
  const [currentPage, setCurrentPage] = useState(1)
  const { sortBy: staffSortBy, sortOrder: staffSortOrder, toggleSort: toggleStaffSort, sortParams: staffSortParams } = useSortState()

  const handleStaffSort = (field) => {
    toggleStaffSort(field)
    setCurrentPage(1)
  }
  const [isLoadingUsers, setIsLoadingUsers] = useState(false)
  const [listError, setListError] = useState('')
  // Backend said the plan has no Employee Management (403 PLAN_FEATURE_NOT_AVAILABLE) - a stale page or a direct call.
  const [isStaffBlockedByPlan, setIsStaffBlockedByPlan] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  // Shift is required here (the backend treats it as optional): the error shows under the field as soon as it is left empty.
  const [shiftTouched, setShiftTouched] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [planLimitReached, setPlanLimitReached] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [statusUser, setStatusUser] = useState(null)
  const [statusError, setStatusError] = useState('')
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [resetPasswordUser, setResetPasswordUser] = useState(null)
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null)
  const [deleteStaffTarget, setDeleteStaffTarget] = useState(null)
  const [permanentDeleteError, setPermanentDeleteError] = useState('')
  const [isDeletingUser, setIsDeletingUser] = useState(false)
  const [formData, setFormData] = useState(initialStaffFormData)
  const { visible: employeeFieldVisible } = useFormFieldSettings('employee')
  const shiftError = shiftTouched && !String(formData.shift || '').trim() ? 'Shift is required.' : ''
  const [uploadPreviews, setUploadPreviews] = useState({})
  const [uploadedFileUrls, setUploadedFileUrls] = useState({})
  const [uploadingField, setUploadingField] = useState('')
  const uploadPreviewsRef = useRef({})
  const staffRequestIdRef = useRef(0)
  const isMountedRef = useRef(true)
  const [activeStaffSection, setActiveStaffSection] = useState('1')

  const apiRoleOptions = roles.map((role) => {
    const systemRole = getSystemRoleFromRoleName(role.name)
    return {
      value: systemRole,
      label: role.name,
      roleId: role.id,
    }
  })

  // No dropdown data comes from the backend (GET /users/meta/employee-options was removed) -
  // these option lists are entirely local now.
  const effectiveRoleSelectOptions = apiRoleOptions.length > 0 ? apiRoleOptions : staffRoleSelectOptions
  const effectiveGenderOptions = genderOptions
  const effectiveMaritalStatusOptions = maritalStatusOptions
  const effectiveBloodGroupOptions = bloodGroupOptions
  const effectiveCountryOptions = countryOptions
  const effectiveNationalityOptions = effectiveCountryOptions
  const effectiveEmploymentTypeOptions = employmentTypeOptions
  const effectiveEmployeeStatusOptions = employeeStatusOptions
  const effectiveShiftOptions = shiftOptions
  const effectiveIdentityProofOptions = identityProofOptions
  const effectiveSystemStatusOptions = systemStatusOptions
  const effectiveEmergencyRelationshipOptions = []
  const effectiveStateOptions = INDIAN_STATE_OPTIONS
  const effectiveWorkLocationOptions = []
  const effectiveFilterTabs = [
    { value: 'all', label: 'All' },
    ...effectiveRoleSelectOptions.map((role) => ({ value: role.value, label: role.label })),
  ]
  const refreshUsers = useCallback(async ({ showLoading = true } = {}) => {
    const requestId = staffRequestIdRef.current + 1
    staffRequestIdRef.current = requestId

    if (showLoading) {
      setIsLoadingUsers(true)
    }
    setListError('')

    const selectedRole = activeRoleFilter === 'all'
      ? null
      : roles.find((role) => getSystemRoleFromRoleName(role.name) === activeRoleFilter)
    const usersResult = await listUsers({
      role_id: selectedRole?.id,
      search: searchTerm.trim(),
      ...staffSortParams,
    })

    if (!isMountedRef.current || requestId !== staffRequestIdRef.current) {
      return usersResult
    }

    setIsLoadingUsers(false)

    if (!usersResult.success) {
      setIsStaffBlockedByPlan(usersResult.planCode === 'PLAN_FEATURE_NOT_AVAILABLE')
      setListError(usersResult.error)
      return usersResult
    }

    const loadedUsers = (usersResult.users || []).map(normalizeApiUser)
    setIsStaffBlockedByPlan(false)
    setUsers(loadedUsers)

    // The visible list is only the whole roster when no role/search filter is applied; otherwise
    // read the unfiltered roster separately. Fails soft (keeps the last known count) - the backend
    // still enforces the limit on create/reactivate either way.
    if (!selectedRole && !searchTerm.trim()) {
      setActiveSeatCount(loadedUsers.filter((user) => user.isActive).length)
    } else {
      listUsers().then((rosterResult) => {
        if (isMountedRef.current && rosterResult.success) {
          setActiveSeatCount((rosterResult.users || []).map(normalizeApiUser).filter((user) => user.isActive).length)
        }
      })
    }
    return usersResult
  }, [activeRoleFilter, roles, searchTerm, staffSortParams])

  const handleOpenModal = () => {
    setFormError('')
    setPlanLimitReached(false)
    setPhoneError('')
    setEmailError('')
    setShiftTouched(false)
    setActiveStaffSection('1')
    setUploadPreviews((current) => {
      Object.values(current).forEach(revokeUploadPreviewUrls)
      uploadPreviewsRef.current = {}
      return {}
    })
    setUploadedFileUrls({})
    setUploadingField('')
    setFormData(
      {
        ...initialStaffFormData,
        role: ROLES.SALES_OFFICER,
        role_id: effectiveRoleSelectOptions.find((role) => role.value === ROLES.SALES_OFFICER)?.roleId || '',
      },
    )
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setFormError('')
    setPlanLimitReached(false)
    setUploadPreviews((current) => {
      Object.values(current).forEach(revokeUploadPreviewUrls)
      uploadPreviewsRef.current = {}
      return {}
    })
    setUploadedFileUrls({})
    setUploadingField('')
  }

  const handleFormChange = (event) => {
    if (event.target.name === 'mobileNumber') setPhoneError('')
    if (event.target.name === 'email') setEmailError('')
    const { name, type, checked, value } = event.target
    setFormError('')
    setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleUploadChange = async (name, files) => {
    const selectedFiles = Array.from(files || [])
    const fileNames = selectedFiles.map((file) => file.name).join(', ')

    setFormError('')
    setUploadPreviews((current) => {
      revokeUploadPreviewUrls(current[name])
      const nextPreviews = {
        ...current,
        [name]: selectedFiles.map(createUploadPreview),
      }
      uploadPreviewsRef.current = nextPreviews
      return nextPreviews
    })
    setFormData((current) => ({ ...current, [name]: fileNames }))

    if (selectedFiles.length === 0) {
      setUploadedFileUrls((current) => {
        const { [name]: removed, ...remaining } = current
        void removed
        return remaining
      })
      return
    }

    setUploadingField(name)

    try {
      const result = await uploadGenericFiles(selectedFiles)

      if (!result.success) {
        setFormError(`${fileNames || 'File'} could not be uploaded: ${result.error}`)
        setUploadedFileUrls((current) => {
          const { [name]: removed, ...remaining } = current
          void removed
          return remaining
        })
        setFormData((current) => ({ ...current, [name]: '' }))
        return
      }

      const urls = result.files.map((file) => file.url).filter(Boolean)
      setUploadPreviews((current) => {
        revokeUploadPreviewUrls(current[name])
        const nextPreviews = {
          ...current,
          [name]: result.files.map((file, index) => ({
            name: file.name || selectedFiles[index]?.name || 'Uploaded file',
            type: file.content_type || selectedFiles[index]?.type || '',
            url: file.url,
          })),
        }
        uploadPreviewsRef.current = nextPreviews
        return nextPreviews
      })
      setUploadedFileUrls((current) => ({
        ...current,
        [name]: selectedFiles.length > 1 ? urls : urls[0] || '',
      }))
    } catch {
      // Guards against the "stuck on Uploading..." state forever if anything in this chain
      // throws unexpectedly instead of resolving to {success:false} - the button must always
      // recover, even on an error path we didn't anticipate.
      setFormError(`${fileNames || 'File'} could not be uploaded. Please try again.`)
      setUploadedFileUrls((current) => {
        const { [name]: removed, ...remaining } = current
        void removed
        return remaining
      })
      setFormData((current) => ({ ...current, [name]: '' }))
    } finally {
      setUploadingField('')
    }
  }

  const handleUploadRemove = (name) => {
    setFormError('')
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
    setFormData((current) => ({ ...current, [name]: '' }))
  }

  useEffect(() => {
    isMountedRef.current = true

    return () => {
      isMountedRef.current = false
      Object.values(uploadPreviewsRef.current).forEach(revokeUploadPreviewUrls)
    }
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(async () => {
      await refreshUsers()
    }, searchTerm.trim() ? 300 : 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [refreshUsers, searchTerm])

  useEffect(() => {
    const handleWindowFocus = () => {
      refreshUsers({ showLoading: false })
    }

    window.addEventListener('focus', handleWindowFocus)
    return () => window.removeEventListener('focus', handleWindowFocus)
  }, [refreshUsers])

  useEffect(() => {
    let isMounted = true

    async function loadStaffRoles() {
      const rolesResult = await listRoles()

      if (!isMounted) return

      if (rolesResult.success) {
        setRoles(rolesResult.roles || [])
      }
    }

    loadStaffRoles()

    return () => {
      isMounted = false
    }
  }, [])

  const validateStaffSections = (sectionNumbers) => {
    const sectionsToValidate = sectionNumbers.map(String)

    for (const sectionNumber of sectionsToValidate) {
      if (sectionNumber === '2') {
        const mobile = String(formData.mobileNumber || '').trim()
        const email = String(formData.email || '').trim()
        const nextPhoneError = !employeeFieldVisible('mobileNumber') ? '' : !mobile ? 'Mobile number is required.' : normalizeIndianMobile(mobile) ? '' : INDIAN_MOBILE_ERROR
        const nextEmailError = !email ? 'Official email is required.' : isValidEmail(email) ? '' : 'Enter a valid email address.'
        if (nextPhoneError || nextEmailError) {
          setPhoneError(nextPhoneError)
          setEmailError(nextEmailError)
          setActiveStaffSection(sectionNumber)
          setFormError('')
          return false
        }
      }

      const missingRequiredFields = (staffRequiredFieldsBySection[sectionNumber] || [])
        .filter((field) => employeeFieldVisible(field.key) && !String(formData[field.key] || '').trim())
        .map((field) => field.label)

      if (missingRequiredFields.length > 0) {
        if (missingRequiredFields.includes('Shift')) setShiftTouched(true)
        setActiveStaffSection(sectionNumber)
        setFormError(`Please complete required fields: ${missingRequiredFields.join(', ')}.`)
        return false
      }

      if (sectionNumber === '5') {
        if (formData.password.length > 0 && formData.password.length < 8) {
          setActiveStaffSection(sectionNumber)
          setFormError('Password must be at least 8 characters.')
          return false
        }

        if (formData.password !== formData.confirmPassword) {
          setActiveStaffSection(sectionNumber)
          setFormError('Password and confirm password must match.')
          return false
        }
      }
    }

    setFormError('')
    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (uploadingField) {
      setFormError('Please wait for the file upload to finish before saving.')
      return
    }

    if (!validateStaffSections(staffFormSections.map((section) => section.number))) {
      return
    }

    const displayName = formData.name.trim() || `${formData.firstName} ${formData.lastName}`.trim()
    const selectedRole = effectiveRoleSelectOptions.find((role) => role.value === formData.role)
    const payload = {
      ...formData,
      ...Object.fromEntries(
        Object.entries(uploadedFileUrls).filter(([, value]) => (
          value !== undefined && value !== null && value !== '' && (!Array.isArray(value) || value.length > 0)
        )),
      ),
      employeeId: formData.employeeId,
      name: displayName,
      email: formData.email,
      phone: normalizeIndianMobile(formData.mobileNumber) || formData.mobileNumber,
      role_id: formData.role_id || selectedRole?.roleId || '',
      role: selectedRole?.label || formData.role,
    }

    setIsSaving(true)
    setPlanLimitReached(false)
    setPhoneError('')
    const result = await createUser(payload)

    if (!result.success) {
      setIsSaving(false)
      if (result.fieldErrors?.phone) { setPhoneError(result.fieldErrors.phone); setActiveStaffSection('2') }
      else setFormError(result.error)
      setPlanLimitReached(result.planCode === 'PLAN_LIMIT_REACHED')
      return
    }

    setIsSaving(false)

    await refreshUsers({ showLoading: false })
    handleCloseModal()
  }

  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteTarget || permanentDeleteTarget.id === currentUser?.id) return

    setIsDeletingUser(true)
    setPermanentDeleteError('')

    const result = await permanentlyDeleteUser(permanentDeleteTarget.id)

    setIsDeletingUser(false)

    if (!result.success) {
      setPermanentDeleteError(result.error)
      return
    }

    await refreshUsers({ showLoading: false })
    setPermanentDeleteTarget(null)
    showToast({
      title: 'User permanently deleted',
      message: `${permanentDeleteTarget.name || 'User'} removed from the database.`,
    })
  }

  const handleOpenStatusModal = (user) => {
    setStatusUser(user)
    setStatusError('')
  }

  const handleCloseStatusModal = () => {
    if (isUpdatingStatus) return
    setStatusUser(null)
    setStatusError('')
  }

  const handleChangeStatus = async () => {
    if (!statusUser) return

    const nextIsActive = !statusUser.isActive
    setIsUpdatingStatus(true)
    setStatusError('')

    const result = await updateUserStatus(statusUser.id, nextIsActive)
    setIsUpdatingStatus(false)

    if (!result.success) {
      setStatusError(result.error)
      return
    }

    await refreshUsers({ showLoading: false })
    setStatusUser(null)
  }

  const { dateFrom, dateTo } = resolveDateRange(datePreset, customFrom, customTo)

  const filteredUsers = users.filter((user) => {
    const matchesRole = activeRoleFilter === 'all' || user.role === activeRoleFilter
    const normalizedSearch = searchTerm.trim().toLowerCase()
    const matchesSearch =
      !normalizedSearch ||
      [user.name, user.email, user.phone, roleLabels[user.role], user.isActive ? 'active' : 'inactive']
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedSearch))
    const matchesDate = isWithinDateRange(user.createdAt, dateFrom, dateTo)

    return matchesRole && matchesSearch && matchesDate
  })
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / Number(pageSize)))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedUsers = filteredUsers.slice((safeCurrentPage - 1) * Number(pageSize), safeCurrentPage * Number(pageSize))

  useEffect(() => {
    setCurrentPage(1)
  }, [activeRoleFilter, searchTerm, pageSize, datePreset, customFrom, customTo])

  useEffect(() => {
    setCurrentPage((current) => Math.min(current, totalPages))
  }, [totalPages])
  const activeStaffFormSection = staffFormSections.find((section) => section.number === activeStaffSection) || staffFormSections[0]
  const activeStaffSectionIndex = staffFormSections.findIndex((section) => section.number === activeStaffSection)
  const isFirstStaffSection = activeStaffSectionIndex <= 0
  const isLastStaffSection = activeStaffSectionIndex === staffFormSections.length - 1

  const goToPreviousStaffSection = () => {
    if (isFirstStaffSection) return
    setFormError('')
    setActiveStaffSection(staffFormSections[activeStaffSectionIndex - 1].number)
  }

  const goToNextStaffSection = () => {
    if (isLastStaffSection) return
    setFormError('')
    setActiveStaffSection(staffFormSections[activeStaffSectionIndex + 1].number)
  }

  const goToStaffSection = (sectionNumber) => {
    setFormError('')
    setActiveStaffSection(sectionNumber)
  }

  if (isModalOpen) {
    return (
      <div>
        <div>
          <form
            onSubmit={handleSubmit}
            className="flex min-h-[calc(100vh-8rem)] w-full flex-col rounded-2xl border border-neutral-100 bg-surface shadow-(--shadow-card)"
          >
            <div className="grid flex-1 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <aside className="border-b border-neutral-100 p-6 lg:border-b-0 lg:border-r">
                <nav className="space-y-2">
                  {staffFormSections.map((section) => {
                    const Icon = section.icon
                    const isActive = section.number === activeStaffSection
                    return (
                      <button
                        key={section.number}
                        type="button"
                        onClick={() => goToStaffSection(section.number)}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium transition-all ${
                          isActive
                            ? 'border border-neutral-100 bg-neutral-50 text-primary-700 shadow-(--shadow-xs)'
                            : 'text-neutral-500 hover:bg-neutral-50 hover:text-primary-700'
                        }`}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{section.title}</span>
                      </button>
                    )
                  })}
                </nav>
              </aside>

              <div className="min-w-0 p-6">
                <div className="flex flex-col gap-4 border-b border-neutral-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-neutral-900">{activeStaffFormSection.title}</p>
                    <p className="mt-1 text-sm text-neutral-500">{activeStaffFormSection.description}</p>
                    {formData.employeeId && <div className="mt-2"><Badge variant="neutral">Employee ID: {formData.employeeId}</Badge></div>}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-primary-700 text-primary-700 hover:border-primary-700 hover:bg-primary-50 hover:text-primary-700"
                    onClick={handleCloseModal}
                  >
                    Back to Staff
                  </Button>
                </div>

                <div className="mt-6 space-y-5">
              {activeStaffSection === '1' && (
              <StaffSection number="1" title="Basic Information" description="Employee identity and personal profile details.">
                <StaffUploadField
                  label="Profile Photo"
                  name="profilePictureName"
                  value={formData.profilePictureName}
                  previews={uploadPreviews.profilePictureName}
                  description="Employee profile picture."
                  format="Image upload"
                  accept="image/png,image/jpeg,image/jpg"
                  uploading={uploadingField === 'profilePictureName'}
                  onChange={handleUploadChange}
                  onRemove={handleUploadRemove}
                />
                <div className="hidden lg:block" aria-hidden="true" />
                <StaffField fieldName="firstName" description="Employee's first name." format="Text, max 50 characters" required>
                  <Input label="First Name" name="firstName" maxLength={50} value={formData.firstName} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="lastName" description="Employee's surname." format="Text, max 50 characters" required>
                  <Input label="Last Name" name="lastName" maxLength={50} value={formData.lastName} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="name" description="Name displayed in the application." format="Text" required={false}>
                  <Input label="Display Name" name="name" maxLength={150} value={formData.name} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="gender" description="Gender of the employee." format="Dropdown" required={false}>
                  <Select label="Gender" name="gender" options={effectiveGenderOptions} value={formData.gender} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="dateOfBirth" description="Employee's birth date." format="Date picker" required={false}>
                  <Input label="Date of Birth" name="dateOfBirth" type="date" value={formData.dateOfBirth} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="maritalStatus" description="Employee's marital status." format="Dropdown" required={false}>
                  <Select label="Marital Status" name="maritalStatus" options={effectiveMaritalStatusOptions} value={formData.maritalStatus} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="bloodGroup" description="Blood group for emergency purposes." format="Dropdown" required={false}>
                  <Select label="Blood Group" name="bloodGroup" options={effectiveBloodGroupOptions} value={formData.bloodGroup} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="nationality" description="Employee nationality." format="Dropdown" required={false}>
                  <Select label="Nationality" name="nationality" options={effectiveNationalityOptions} value={formData.nationality} onChange={handleFormChange} />
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '2' && (
              <StaffSection number="2" title="Contact Information" description="Primary, secondary, and emergency contact details.">
                <StaffField fieldName="mobileNumber" description="Primary contact number." format="Phone number" required>
                  <Input label="Mobile Number" name="mobileNumber" type="tel" placeholder="+91 98765 43210" error={phoneError} value={formData.mobileNumber} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="alternateMobileNumber" description="Secondary contact number." format="Phone number" required={false}>
                  <Input label="Alternate Mobile Number" name="alternateMobileNumber" type="tel" value={formData.alternateMobileNumber} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="personalEmail" description="Personal email address." format="Email" required={false}>
                  <Input label="Personal Email" name="personalEmail" type="email" value={formData.personalEmail} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="email" description="Company email address." format="Email" required>
                  <Input label="Official Email" name="email" type="email" error={emailError} value={formData.email} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="emergencyContactName" description="Emergency contact person." format="Text" required={false}>
                  <Input label="Emergency Contact Name" name="emergencyContactName" value={formData.emergencyContactName} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="emergencyContactNumber" description="Emergency contact phone number." format="Phone number" required={false}>
                  <Input label="Emergency Contact Number" name="emergencyContactNumber" type="tel" value={formData.emergencyContactNumber} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="emergencyContactRelationship" description="Relationship with employee." format="Dropdown or text" required={false}>
                  {effectiveEmergencyRelationshipOptions.length > 0 ? (
                    <Select
                      label="Emergency Contact Relationship"
                      name="emergencyContactRelationship"
                      options={effectiveEmergencyRelationshipOptions}
                      value={formData.emergencyContactRelationship}
                      onChange={handleFormChange}
                    />
                  ) : (
                    <Input label="Emergency Contact Relationship" name="emergencyContactRelationship" value={formData.emergencyContactRelationship} onChange={handleFormChange} />
                  )}
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '3' && (
              <StaffSection number="3" title="Address Information" description="Residential and regional address details.">
                <StaffField fieldName="currentAddress" description="Current residential address." format="Multi-line text" required={false}>
                  <Input label="Current Address" name="currentAddress" as="textarea" value={formData.currentAddress} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="permanentAddress" description="Permanent address." format="Multi-line text" required={false}>
                  <Input label="Permanent Address" name="permanentAddress" as="textarea" value={formData.permanentAddress} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="city" description="City." format="Text" required={false}>
                  <Input label="City" name="city" value={formData.city} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="state" description="State or province." format="Text or dropdown" required={false}>
                  {effectiveStateOptions.length > 0 ? (
                    <Select label="State" name="state" searchable placeholder="Select state" options={stateOptionsFor(formData.state)} value={formData.state} onChange={handleFormChange} />
                  ) : (
                    <Input label="State" name="state" value={formData.state} onChange={handleFormChange} />
                  )}
                </StaffField>
                <StaffField fieldName="country" description="Country." format="Dropdown" required={false}>
                  <Select label="Country" name="country" options={effectiveCountryOptions} value={formData.country} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="pinCode" description="Postal code." format="Text" required={false}>
                  <Input label="PIN/ZIP Code" name="pinCode" value={formData.pinCode} onChange={handleFormChange} />
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '4' && (
              <StaffSection number="4" title="Employment Information" description="Role, reporting, joining, location, and employee status.">
                <StaffField fieldName="role" description="Application access role." format="Dropdown" required>
                  <Select
                    label="Role"
                    name="role"
                    options={effectiveRoleSelectOptions}
                    value={formData.role}
                    onChange={(e) => {
                      const selectedRole = effectiveRoleSelectOptions.find((role) => role.value === e.target.value)
                      setFormData((current) => ({
                        ...current,
                        role: e.target.value,
                        role_id: selectedRole?.roleId || '',
                      }))
                    }}
                    required
                  />
                </StaffField>
                <StaffField fieldName="designation" description="Job title or designation." format="Text" required>
                  <Input label="Designation" name="designation" maxLength={100} value={formData.designation} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="reportingManager" description="Employee's manager." format="Searchable dropdown" required={false}>
                  <Select
                    label="Reporting Manager"
                    name="reportingManager"
                    options={users.map((user) => ({ value: String(user.id), label: user.name }))}
                    value={formData.reportingManager}
                    onChange={handleFormChange}
                  />
                </StaffField>
                <StaffField fieldName="employmentType" description="Full-time, part-time, contract, intern, etc." format="Dropdown" required>
                  <Select label="Employment Type" name="employmentType" options={effectiveEmploymentTypeOptions} value={formData.employmentType} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="dateOfJoining" description="Employment start date." format="Date picker" required>
                  <Input label="Date of Joining" name="dateOfJoining" type="date" value={formData.dateOfJoining} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="dateOfExit" description="Last working day." format="Date picker" required={false}>
                  <Input label="Date of Exit" name="dateOfExit" type="date" value={formData.dateOfExit} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="workLocation" description="Office or branch location." format="Dropdown" required={false}>
                  {effectiveWorkLocationOptions.length > 0 ? (
                    <Select label="Work Location" name="workLocation" options={effectiveWorkLocationOptions} value={formData.workLocation} onChange={handleFormChange} />
                  ) : (
                    <Input label="Work Location" name="workLocation" value={formData.workLocation} onChange={handleFormChange} />
                  )}
                </StaffField>
                <StaffField fieldName="shift" description="Assigned work shift." format="Dropdown" required>
                  <Select label="Shift" name="shift" options={effectiveShiftOptions} value={formData.shift} onChange={handleFormChange} onBlur={() => setShiftTouched(true)} error={shiftError} required />
                </StaffField>
                <StaffField fieldName="employeeStatus" description="Current employment state." format="Dropdown" required>
                  <Select label="Employee Status" name="employeeStatus" options={effectiveEmployeeStatusOptions} value={formData.employeeStatus} onChange={handleFormChange} required />
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '5' && (
              <StaffSection number="5" title="Login & Security" description="Authentication credentials and invitation settings.">
                <StaffField fieldName="username" description="Login username. Must be unique." format="Text" required>
                  <Input label="Username" name="username" maxLength={50} value={formData.username} onChange={handleFormChange} required />
                </StaffField>
                <StaffField fieldName="password" description="Initial login password." format="Password" required>
                  <Input label="Password" name="password" type="password" value={formData.password} onChange={handleFormChange} required minLength={8} />
                </StaffField>
                <StaffField fieldName="confirmPassword" description="Password confirmation." format="Password" required>
                  <Input label="Confirm Password" name="confirmPassword" type="password" value={formData.confirmPassword} onChange={handleFormChange} required minLength={8} />
                </StaffField>
                <label className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-3.5 text-sm text-neutral-600">
                  <input
                    type="checkbox"
                    name="sendNotification"
                    checked={formData.sendNotification}
                    onChange={handleFormChange}
                    className="size-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500/20"
                  />
                  Send a notification to the user for this new role.
                </label>
              </StaffSection>
              )}

              {activeStaffSection === '6' && (
              <StaffSection number="6" title="Payroll Information" description="Salary bank and payment details.">
                <StaffField fieldName="basicSalary" description="Base salary amount." format="Decimal" required={false}>
                  <Input label="Basic Salary" name="basicSalary" type="number" step="any" value={formData.basicSalary} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="bankName" description="Salary bank." format="Text" required={false}>
                  <Input label="Bank Name" name="bankName" value={formData.bankName} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="accountNumber" description="Salary account number." format="Text" required={false}>
                  <Input label="Account Number" name="accountNumber" value={formData.accountNumber} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="ifscSwiftCode" description="Bank routing code." format="Text" required={false}>
                  <Input label="IFSC/SWIFT Code" name="ifscSwiftCode" value={formData.ifscSwiftCode} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="accountHolderName" description="Bank account holder." format="Text" required={false}>
                  <Input label="Account Holder Name" name="accountHolderName" value={formData.accountHolderName} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="upiId" description="UPI payment ID." format="Text" required={false}>
                  <Input label="UPI ID" name="upiId" value={formData.upiId} onChange={handleFormChange} />
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '7' && (
              <StaffSection number="7" title="Uploads" description="Compliance, onboarding, and qualification documents.">
                <IdentityProofUploadField
                  proofValue={formData.identityProofType}
                  fileValue={formData.identityDocumentsName}
                  previews={uploadPreviews.identityDocumentsName}
                  options={effectiveIdentityProofOptions}
                  onProofChange={handleFormChange}
                  onFileChange={handleUploadChange}
                  onRemove={handleUploadRemove}
                  uploading={uploadingField === 'identityDocumentsName'}
                />
                <StaffUploadField label="Resume/CV" name="resumeCvName" value={formData.resumeCvName} previews={uploadPreviews.resumeCvName} description="Employee resume." format="PDF or DOCX upload" accept="application/pdf,.doc,.docx" uploading={uploadingField === 'resumeCvName'} onChange={handleUploadChange} onRemove={handleUploadRemove} />
                <StaffUploadField label="Offer Letter" name="offerLetterName" value={formData.offerLetterName} previews={uploadPreviews.offerLetterName} description="Employment offer letter." format="PDF upload" accept="application/pdf" uploading={uploadingField === 'offerLetterName'} onChange={handleUploadChange} onRemove={handleUploadRemove} />
                <StaffUploadField label="Appointment Letter" name="appointmentLetterName" value={formData.appointmentLetterName} previews={uploadPreviews.appointmentLetterName} description="Appointment letter." format="PDF upload" accept="application/pdf" uploading={uploadingField === 'appointmentLetterName'} onChange={handleUploadChange} onRemove={handleUploadRemove} />
                <StaffUploadField label="Experience Certificates" name="experienceCertificatesName" value={formData.experienceCertificatesName} previews={uploadPreviews.experienceCertificatesName} description="Previous employment certificates." format="Multiple file upload" accept="application/pdf,.doc,.docx,image/*" multiple uploading={uploadingField === 'experienceCertificatesName'} onChange={handleUploadChange} onRemove={handleUploadRemove} />
                <StaffUploadField label="Educational Certificates" name="educationalCertificatesName" value={formData.educationalCertificatesName} previews={uploadPreviews.educationalCertificatesName} description="Academic certificates." format="Multiple file upload" accept="application/pdf,.doc,.docx,image/*" multiple uploading={uploadingField === 'educationalCertificatesName'} onChange={handleUploadChange} onRemove={handleUploadRemove} />
                <StaffField fieldName="skills" description="Employee skills." format="Multi-select or tags" required={false} className="lg:col-span-2">
                  <Input label="Skills" name="skills" placeholder="Separate skills with commas" value={formData.skills} onChange={handleFormChange} />
                </StaffField>
              </StaffSection>
              )}

              {activeStaffSection === '8' && (
              <StaffSection number="8" title="System Preferences" description="Application language, timezone, and account status.">
                <StaffField fieldName="language" description="Preferred application language." format="Dropdown" required={false}>
                  <Select label="Language" name="language" options={languageOptions} value={formData.language} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="timeZone" description="Preferred application timezone." format="Dropdown" required={false}>
                  <Select label="Time Zone" name="timeZone" options={timeZoneOptions} value={formData.timeZone} onChange={handleFormChange} />
                </StaffField>
                <StaffField fieldName="systemStatus" description="Active, inactive, suspended, or locked." format="Dropdown" required>
                  <Select label="Status" name="systemStatus" options={effectiveSystemStatusOptions} value={formData.systemStatus} onChange={handleFormChange} required />
                </StaffField>
              </StaffSection>
              )}
            </div>

            {formError && (
              <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
                {planLimitReached && (
                  <Link to="/admin/plans" className="ml-2 font-medium underline hover:no-underline">View Plans</Link>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-neutral-100 pt-5 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={goToPreviousStaffSection} disabled={isSaving || isFirstStaffSection}>
                Back
              </Button>
              {isLastStaffSection ? (
                <Button type="submit" loading={isSaving} disabled={Boolean(uploadingField)}>
                  Add New User
                </Button>
              ) : (
                <Button type="button" onClick={goToNextStaffSection} disabled={isSaving}>
                  Next
                </Button>
              )}
            </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (isStaffBlockedByPlan) {
    return <PlanRestricted description="Employee Management is not included in your current plan." />
  }

  return (
    <div className="listing-page space-y-4">
      <Modal
        isOpen={Boolean(statusUser)}
        onClose={handleCloseStatusModal}
        title="Change Status"
        footer={
          <>
            <Button type="button" variant="outline" onClick={handleCloseStatusModal} disabled={isUpdatingStatus}>
              Cancel
            </Button>
            <Button type="button" onClick={handleChangeStatus} loading={isUpdatingStatus}>
              {statusUser?.isActive ? 'Set Inactive' : 'Set Active'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="text-sm text-neutral-500">Current status</p>
            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-neutral-100 bg-neutral-50 px-4 py-3">
              <div>
                <p className="font-medium text-neutral-900">{statusUser?.name}</p>
                <p className="mt-0.5 text-xs text-neutral-500">{statusUser?.email}</p>
              </div>
              <Badge variant={statusUser?.isActive ? 'success' : 'danger'}>
                {statusUser?.isActive ? 'active' : 'inactive'}
              </Badge>
            </div>
          </div>
          <p className="text-sm leading-6 text-neutral-600">
            This will change the user to {statusUser?.isActive ? 'inactive' : 'active'}.
          </p>
          {statusError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {statusError}
            </div>
          )}
        </div>
      </Modal>
      <DeleteStaffModal
        user={deleteStaffTarget}
        onClose={() => setDeleteStaffTarget(null)}
        onDeleted={async () => {
          setDeleteStaffTarget(null)
          await refreshUsers({ showLoading: false })
        }}
      />

      <ResetPasswordModal
        user={resetPasswordUser}
        onClose={() => setResetPasswordUser(null)}
        onSuccess={(resetUser, detail) => {
          setResetPasswordUser(null)
          showToast({
            title: 'Password reset',
            message: detail || `Password reset for ${resetUser.name}.`,
          })
        }}
      />
      <Modal
        isOpen={Boolean(permanentDeleteTarget)}
        onClose={() => {
          if (isDeletingUser) return
          setPermanentDeleteTarget(null)
          setPermanentDeleteError('')
        }}
        title="Permanently Delete User"
      >
        <div className="space-y-5">
          <p className="text-sm leading-6 text-neutral-600">
            Permanently delete {permanentDeleteTarget?.name || 'this user'}? This cannot be undone and all data will be removed.
          </p>
          {permanentDeleteError && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {permanentDeleteError}
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isDeletingUser}
              onClick={() => {
                setPermanentDeleteTarget(null)
                setPermanentDeleteError('')
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={handleConfirmPermanentDelete} loading={isDeletingUser}>
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">Staff</h1>
      </div>

      <Card className="overflow-hidden p-0">
        <ListTableToolbar
          title="Staff"
          resultCount={isLoadingUsers || listError ? undefined : filteredUsers.length}
          search={searchTerm}
          onSearchChange={(event) => setSearchTerm(event.target.value)}
          searchPlaceholder="Search staff..."
          actions={(
            <>
              <ListFilterPanel
                title="Filter Staff"
                applied={{ role: activeRoleFilter, datePreset, customFrom, customTo }}
                defaults={{ role: 'all', datePreset: 'all', customFrom: '', customTo: '' }}
                onApply={(next) => {
                  setActiveRoleFilter(next.role)
                  setDatePreset(next.datePreset)
                  setCustomFrom(next.customFrom)
                  setCustomTo(next.customTo)
                }}
              >
                {({ draft, set, errors }) => (
                  <>
                    <label className="flex flex-col gap-2 text-sm font-medium text-neutral-700">Role
                      <Select options={effectiveFilterTabs} value={draft.role} onChange={(event) => set('role', event.target.value)} />
                    </label>
                    <FilterDateRange label="Joined" draft={draft} set={set} errors={errors} />
                  </>
                )}
              </ListFilterPanel>
              <RequirePermission module="users" action="create">
                {(() => {
                  const maxUsers = getLimit(LIMIT_KEYS.MAX_USERS)
                  const atUserLimit = maxUsers !== null && activeSeatCount !== null && activeSeatCount >= maxUsers
                  return (
                    <div className="flex items-center gap-2">
                      {atUserLimit && (
                        <span className="text-xs text-neutral-500">
                          {maxUsers} active user limit reached - <Link to="/admin/plans" className="font-medium text-primary-600 hover:underline">View Plans</Link>
                        </span>
                      )}
                      <Button onClick={handleOpenModal} size="sm" className="h-9 rounded-2xl px-3.5" disabled={atUserLimit} title={atUserLimit ? `Your current plan allows ${maxUsers} active user(s).` : undefined}>
                        <Plus className="size-4" />
                        Add Staff
                      </Button>
                    </div>
                  )
                })()}
              </RequirePermission>
            </>
          )}
        />

        <div className="overflow-x-auto border-t border-neutral-100 bg-surface">
          {isLoadingUsers ? (
            <LoadingSpinner variant="table" columns={["User", "Email", "Role", "Status", "Joined", "Action"]} label="Loading staff..." />
          ) : listError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-600">{listError}</p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={async () => {
                  const rolesResult = await listRoles()

                  if (rolesResult.success) {
                    setRoles(rolesResult.roles || [])
                  }

                  await refreshUsers()
                }}
              >
                Retry
              </Button>
            </div>
          ) : filteredUsers.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">No staff found.</p>
          ) : (
            <>
              <table className="listing-table w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-muted text-[0.7rem] font-semibold text-fg-muted">
                    <SortableHeaderCell label="User" sortKey="name" sortBy={staffSortBy} sortOrder={staffSortOrder} onSort={handleStaffSort} className="whitespace-nowrap px-6 py-6" />
                    <SortableHeaderCell label="Email" sortKey="email" sortBy={staffSortBy} sortOrder={staffSortOrder} onSort={handleStaffSort} className="whitespace-nowrap px-6 py-6" />
                    <th className="whitespace-nowrap px-6 py-6">Role</th>
                    <SortableHeaderCell label="Status" sortKey="is_active" sortBy={staffSortBy} sortOrder={staffSortOrder} onSort={handleStaffSort} className="whitespace-nowrap px-6 py-6" />
                    <SortableHeaderCell label="Joined" sortKey="created_at" sortBy={staffSortBy} sortOrder={staffSortOrder} onSort={handleStaffSort} className="whitespace-nowrap px-6 py-6" />
                    <th className="sticky right-0 z-10 whitespace-nowrap bg-inherit px-6 py-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedUsers.map((user) => (
                    <tr
                      key={user.id}
                      onClick={() => navigate(`/admin/users/${user.id}`)}
                      className="cursor-pointer bg-surface transition-colors hover:bg-primary-50/30"
                    >
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <StaffAvatar name={user.name} photoUrl={getFileUrl(user.profilePhoto)} />
                          <div>
                            <Link
                              to={`/admin/users/${user.id}`}
                              className="font-medium text-neutral-900 transition-colors hover:text-primary-700"
                            >
                              {user.name}
                            </Link>
                            {user.phone && <p className="mt-0.5 text-3xs text-neutral-400">{user.phone}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-neutral-600">{user.email}</td>
                      <td className="px-6 py-5">
                        <Badge variant="primary">{roleLabels[user.role] || user.roleDetail?.name || user.role}</Badge>
                      </td>
                      <td className="px-6 py-5">
                        <Badge variant={user.isActive ? 'success' : 'danger'}>
                          {user.isActive ? 'active' : 'inactive'}
                        </Badge>
                      </td>
                      <td className="px-6 py-5 text-neutral-500">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-'}</td>
                      <td className="sticky right-0 z-10 bg-surface px-6 py-5 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]" onClick={(event) => event.stopPropagation()}>
                        <ActionMenu items={[
                          { label: 'Edit', icon: Edit, onClick: () => navigate(`/admin/users/edit/${user.id}`) },
                          { label: 'Change Status', icon: RefreshCw, onClick: () => handleOpenStatusModal(user) },
                          ...(isAdmin ? [{ label: 'Reset Password', icon: KeyRound, onClick: () => setResetPasswordUser(user) }] : []),
                          ...(isAdmin && user.id !== currentUser?.id ? [{ label: 'Delete Staff', icon: Trash2, danger: true, onClick: () => setDeleteStaffTarget(user) }] : []),
                          ...(isSuperAdmin && user.id !== currentUser?.id ? [{
                            label: 'Delete Permanently', icon: Trash2, danger: true,
                            onClick: () => { setPermanentDeleteError(''); setPermanentDeleteTarget(user) },
                          }] : []),
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <PaginationFooter page={safeCurrentPage} pageSize={Number(pageSize)} total={filteredUsers.length} onPageChange={setCurrentPage} onPageSizeChange={(next) => setPageSize(String(next))} />
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
