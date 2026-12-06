import { useCallback, useEffect, useRef, useState } from 'react'
import { getPurchase, listPurchases } from '../../api/purchases'

// The most GET /purchases accepts (101 is refused with 422). Without a page_size it answers with only 10 rows.
export const PURCHASE_PAGE_SIZE = 100

const empty = { key: null, rows: [], total: 0, page: 0, loading: false, loadingMore: false, error: '' }

// Purchases for a screen that has to offer ALL of them: the newest 100 in one request, then 100 more each time the
// person asks (loadMore). Pages are never fetched in a loop - every request is slow on this backend.
// `supplierId` narrows the list to one supplier; `search`, `status` and `paymentStatus` are answered by the server too
// (GET /purchases), so a search reaches purchases that are not loaded yet; `enabled: false` loads nothing.
export function usePurchasePages({ supplierId = '', enabled = true, search = '', status = '', paymentStatus = '' } = {}) {
  const key = enabled ? `supplier:${supplierId}|q:${search}|s:${status}|p:${paymentStatus}` : null
  const [state, setState] = useState(empty)
  // Only the latest request may write: a slow answer for a supplier that is no longer selected is dropped.
  const latest = useRef(0)

  const fetchPage = useCallback(async (page) => {
    if (!key) return
    const request = ++latest.current
    setState((current) => (page === 1
      ? { ...empty, key, loading: true }
      : { ...current, loadingMore: true, error: '' }))
    const result = await listPurchases({ supplier_id: supplierId || undefined, search: search || undefined, status: status || undefined, payment_status: paymentStatus || undefined, page, page_size: PURCHASE_PAGE_SIZE })
    if (request !== latest.current) return
    setState((current) => {
      if (!result.success) return { ...current, loading: false, loadingMore: false, error: result.error }
      const kept = page === 1 ? [] : current.rows
      // A purchase created in between shifts the pages by one: never list the same purchase twice.
      const seen = new Set(kept.map((row) => row.id))
      const rows = [...kept, ...result.purchases.filter((row) => !seen.has(row.id))]
      return { key, rows, total: result.total, page, loading: false, loadingMore: false, error: '' }
    })
  }, [key, supplierId, search, status, paymentStatus])

  useEffect(() => {
    if (!key) {
      setState(empty)
      return undefined
    }
    fetchPage(1)
    return () => {
      latest.current += 1
    }
  }, [key, fetchPage])

  const current = state.key === key ? state : { ...empty, loading: Boolean(key) }
  const hasMore = current.page > 0 && current.page * PURCHASE_PAGE_SIZE < current.total

  const loadMore = () => {
    if (hasMore && !current.loadingMore) fetchPage(current.page + 1)
  }

  const reload = () => fetchPage(1)

  // Re-reads one purchase after it changed, so the pages already loaded stay on screen.
  const refreshRow = async (purchaseId) => {
    const result = await getPurchase(purchaseId)
    if (!result.success) return result
    setState((previous) => ({ ...previous, rows: previous.rows.map((row) => (row.id === purchaseId ? result.purchase : row)) }))
    return result
  }

  return {
    rows: current.rows,
    total: current.total,
    loading: current.loading,
    loadingMore: current.loadingMore,
    error: current.error,
    hasMore,
    loadMore,
    reload,
    refreshRow,
  }
}
