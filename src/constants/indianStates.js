// India's 28 states and 8 union territories, alphabetical. The one list behind every State dropdown (Customers, Suppliers,
// Company Settings, Staff), so they cannot drift apart.
export const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
]

export const INDIAN_STATE_OPTIONS = INDIAN_STATES.map((state) => ({ value: state, label: state }))

// The options for a State dropdown that is showing `current`. A value that is not in the list (an older record, another
// spelling) is added at the top so it is still displayed and kept instead of silently disappearing.
export function stateOptionsFor(current) {
  const value = String(current ?? '').trim()
  if (!value || INDIAN_STATES.some((state) => state.toLowerCase() === value.toLowerCase())) return INDIAN_STATE_OPTIONS
  return [{ value: current, label: value }, ...INDIAN_STATE_OPTIONS]
}
