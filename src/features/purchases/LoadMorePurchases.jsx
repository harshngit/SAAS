import Button from '../../components/ui/Button'
import { PURCHASE_PAGE_SIZE } from './usePurchasePages'

// "Showing 100 of 240 purchases  [Load 100 more]" - renders nothing once everything is loaded.
export default function LoadMorePurchases({ pages, note = '', className = '' }) {
  const { rows, total, hasMore, loadingMore, error, loadMore } = pages
  if (!hasMore) return null

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 ${className}`} data-testid="load-more-purchases">
      <span>
        Showing the latest {rows.length} of {total} purchases.{note ? ` ${note}` : ''}
        {error && <span role="alert" className="ml-2 text-red-600">{error}</span>}
      </span>
      <Button type="button" variant="outline" size="sm" loading={loadingMore} onClick={loadMore}>
        Load {Math.min(PURCHASE_PAGE_SIZE, Math.max(total - rows.length, 1))} more
      </Button>
    </div>
  )
}
