import { ROLES } from '../../auth/roles'

export const customerBasePathByRole = {
  [ROLES.ADMIN]: '/admin/customers',
  [ROLES.SALES_OFFICER]: '/sales/customers',
}

// Matches the customer_category enum the backend actually stores (see CustomerForm.jsx optionValues.customerCategory).
export const customerCategoryOptions = [
  'Retail',
  'Wholesale',
  'Corporate',
  'VIP',
  'Dealer',
  'Distributor',
  'Premium',
  'Regular',
  'Franchise',
  'Government',
  'Educational Institution',
  'Non-Profit',
].map((category) => ({ value: category, label: category }))
