import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Network, Pencil, Tag } from 'lucide-react'
import { getProduct } from '../../api/products'

// Shown on Create Category when the page was opened for a product (?productId=...) that already belongs to a category:
// tells the person where the product sits today (category + that category's subcategories) and offers a way to change it.
// Nothing is shown while loading, when the product has no category, or when it cannot be read.
export default function ProductAssignmentBanner({ productId, categories = [] }) {
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)

  useEffect(() => {
    let active = true
    setProduct(null)
    if (!productId) return undefined
    getProduct(productId).then((result) => {
      if (active && result.success) setProduct(result.product)
    })
    return () => { active = false }
  }, [productId])

  const categoryId = product?.category_id || product?.category?.id || ''
  if (!product || !categoryId) return null

  const category = categories.find((item) => item.id === categoryId)
  const categoryName = product.category?.name || category?.name || product.category_name || 'Category'
  const subcategories = categories.filter((item) => item.parentId === categoryId)
  const ownSubId = product.sub_category_id || product.subcategory?.id || ''
  // The product's own subcategory is listed even when the categories list has not arrived yet.
  const shown = subcategories.length > 0
    ? subcategories
    : ownSubId ? [{ id: ownSubId, name: product.subcategory?.name || product.sub_category || '' }].filter((item) => item.name) : []

  return (
    <section role="status" aria-label="Product already assigned to categories"
      className="rounded-2xl border border-emerald-200 bg-linear-to-br from-emerald-50 to-emerald-50/40 p-4 shadow-(--shadow-xs) sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-neutral-900">Product Already Assigned to Categories</h3>
          <p className="text-sm text-neutral-600">This product is already linked to the following category and subcategories.</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-emerald-100 bg-surface p-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-col gap-1 lg:w-64 lg:shrink-0">
          <p className="text-sm text-neutral-500">Current Category</p>
          <p className="flex min-w-0 items-center gap-2 text-lg font-semibold text-neutral-900">
            <Tag className="size-5 shrink-0 text-primary-700" strokeWidth={1.7} aria-hidden="true" />
            <span className="truncate">{categoryName}</span>
          </p>
        </div>
        <div className="hidden h-12 w-px shrink-0 bg-neutral-200 lg:block" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Network className="mt-1 size-6 shrink-0 text-primary-700" strokeWidth={1.6} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm text-neutral-500">Subcategories ({shown.length})</p>
            {shown.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {shown.map((item) => (
                  <span key={item.id} className={`rounded-full px-3 py-1 text-sm font-medium ${item.id === ownSubId ? 'bg-primary-100 text-primary-800 ring-1 ring-primary-200' : 'bg-primary-50 text-primary-800'}`}>{item.name}</span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-neutral-500">No subcategories yet.</p>
            )}
          </div>
        </div>
        <button type="button" onClick={() => navigate(`/admin/products/${productId}`)}
          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-full border border-primary-300 bg-surface px-5 py-2.5 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50 lg:self-center">
          <Pencil className="size-4" aria-hidden="true" /> Manage Assignments
        </button>
      </div>
    </section>
  )
}
