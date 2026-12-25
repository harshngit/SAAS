import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import { listDeliveries } from '../../api/deliveries'
import { formatScheduledDate, getDeliveryStage } from '../deliveries/deliveryStage'
import { formatCurrency } from '../../utils/format'
import { EmptyPanelState } from './staffOverviewShared'

// GET /deliveries accepts at most 100 rows per request, so a partner with more is read page by page.
const PAGE_SIZE = 100
const MAX_PAGES = 50

// "Deliveries" tab of a Delivery Partner's staff profile: the same list as Sales & Delivery Management >
// Deliveries (same API call, same columns, same status badge), filtered to this partner. The page's
// "delivery partner" filter and this user's id are the same id (the delivery partners are users).
// Only shown to people who can open that page (deliveries:view); everyone else gets a plain notice.
export default function StaffDeliveriesTab({ userId, canView }) {
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: true, rows: [], error: '' })

  const load = useCallback(async () => {
    if (!userId || !canView) return
    setState((current) => ({ ...current, loading: true, error: '' }))
    let rows = []
    let expected = Infinity
    for (let page = 1; rows.length < expected && page <= MAX_PAGES; page += 1) {
      const result = await listDeliveries({ delivery_partner_id: userId, page, page_size: PAGE_SIZE })
      if (!result.success) {
        setState({ loading: false, rows: [], error: result.error })
        return
      }
      rows = rows.concat(result.deliveries)
      expected = result.total
      if (result.deliveries.length === 0) break
    }
    setState({ loading: false, rows, error: '' })
  }, [userId, canView])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  if (!canView) {
    return <EmptyPanelState message="You don't have permission to view deliveries." />
  }

  const viewAll = (
    <div className="flex justify-center">
      <Button type="button" variant="outline" size="sm" onClick={() => navigate('/admin/deliveries')}>View All Deliveries</Button>
    </div>
  )

  return (
    <div className="space-y-4">
      {state.loading ? (
        <LoadingSpinner variant="table" minWidth="min-w-2xl" columns={['Customer', 'Vehicle', 'Status', 'Scheduled Date', 'Amount Due']} label="Loading deliveries..." />
      ) : state.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{state.error}</span>
          <Button type="button" variant="outline" size="sm" onClick={load}>Retry</Button>
        </div>
      ) : state.rows.length === 0 ? (
        <EmptyPanelState message="No deliveries linked to this staff member yet." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-100">
          <table className="w-full min-w-2xl text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-100 bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
                <th className="whitespace-nowrap px-4 py-3">Customer</th>
                <th className="whitespace-nowrap px-4 py-3">Vehicle</th>
                <th className="whitespace-nowrap px-4 py-3">Status</th>
                <th className="whitespace-nowrap px-4 py-3">Scheduled Date</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Amount Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-50">
              {state.rows.map((row) => {
                const stage = getDeliveryStage(row)
                return (
                  <tr
                    key={row.id}
                    className="cursor-pointer transition-colors hover:bg-primary-50/35"
                    onClick={() => navigate(`/admin/deliveries/${row.id}`)}
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-neutral-800">{row.customerName || 'No customer'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{row.vehicleNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={stage.variant} dot>{stage.label}</Badge>
                        {stage.orderCancelled && <Badge variant="neutral">Order cancelled</Badge>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{formatScheduledDate(row.scheduledDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-neutral-900">{formatCurrency(row.amountDue)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {viewAll}
    </div>
  )
}
