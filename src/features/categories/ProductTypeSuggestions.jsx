import { useCompanyOptions } from '../../hooks/useCompanyOptions'

// Suggested Product Type names from GET /organizations/settings/options (`product_types`, admin-only).
// Suggestions only: the field still accepts any name, and with no backend list nothing is suggested.
export default function ProductTypeSuggestions({ id }) {
  const options = useCompanyOptions()
  const names = Array.isArray(options?.product_types) ? options.product_types : []
  if (names.length === 0) return null
  return (
    <datalist id={id}>
      {names.map((name) => <option key={name} value={name} />)}
    </datalist>
  )
}
