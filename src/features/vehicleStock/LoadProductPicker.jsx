import { useCallback, useRef } from 'react'
import EntitySearchSelect from '../reports/components/EntitySearchSelect'
import { listProducts } from '../../api/products'
import { variantsOf } from './loadHelpers'

// Product + variant helpers shared by the Admin "Vehicle Loading" form and the "Edit Load" form.
// Products are searched on the server (active products only) as the user types - nothing is preloaded.

// Compact product search box. `onPick({ id, name, sku, variants })` runs once a product is chosen.
export default function LoadProductPicker({ value, selectedLabel, onPick, placeholder = 'Select product', className = '' }) {
  const cache = useRef(new Map())

  const fetchOptions = useCallback(async (search) => {
    const result = await listProducts({ search, is_active: true, page_size: 50 })
    // Throwing lets the picker show "Couldn't load the list" with Retry instead of an empty list.
    if (!result.success) throw new Error(result.error || 'Unable to load products.')
    return result.products
      .filter((product) => product.is_active !== false)
      .map((product) => {
        cache.current.set(product.id, product)
        return { value: product.id, label: product.name, hint: product.sku || '' }
      })
  }, [])

  return (
    <EntitySearchSelect
      className={className}
      value={value}
      selectedLabel={selectedLabel}
      placeholder={placeholder}
      fetchOptions={fetchOptions}
      onChange={(id, label) => {
        if (!id) return onPick(null)
        const product = cache.current.get(id)
        onPick({ id, name: label, sku: product?.sku || '', variants: variantsOf(product) })
      }}
    />
  )
}
