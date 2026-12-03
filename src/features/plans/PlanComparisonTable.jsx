import { Check, Database, Minus } from 'lucide-react'
import Card from '../../components/ui/Card'
import { ListTableToolbar } from '../../components/ui/ListPresentation'
import { ENTITLEMENT_KEYS, formatLimitValue } from '../../entitlements/entitlementKeys'

// Every row reads straight from each plan's own real `entitlements`/`max_*` fields (the same
// source the backend uses to compute GET /organizations/me/entitlements) - never a hardcoded
// per-plan-name guess, so this can never drift from what a plan is actually configured to allow.
// (WhatsApp Delivery Notifications is intentionally not listed here - a plan-marketing decision.)
const ROWS = [
  { label: 'Users', type: 'limit', key: 'max_users' },
  { label: 'Warehouses', type: 'limit', key: 'max_warehouses' },
  { label: 'Orders / month', type: 'limit', key: 'max_orders' },
  { label: 'Customers', type: 'feature', key: ENTITLEMENT_KEYS.CRM_CUSTOMERS },
  { label: 'Leads', type: 'feature', key: ENTITLEMENT_KEYS.CRM_LEADS },
  { label: 'Quotations', type: 'feature', key: ENTITLEMENT_KEYS.CRM_QUOTATIONS },
  { label: 'Vehicles', type: 'feature', key: ENTITLEMENT_KEYS.SALES_VEHICLES },
  { label: 'Vehicle Stock', type: 'feature', key: ENTITLEMENT_KEYS.SALES_VEHICLE_STOCK },
  {
    label: 'Employee Management',
    type: 'feature',
    anyOf: [ENTITLEMENT_KEYS.EMPLOYEE_STAFF, ENTITLEMENT_KEYS.EMPLOYEE_ATTENDANCE, ENTITLEMENT_KEYS.EMPLOYEE_LEAVES, ENTITLEMENT_KEYS.EMPLOYEE_ROLES_PERMISSIONS],
  },
  { label: 'Basic Reports', type: 'feature', key: ENTITLEMENT_KEYS.FINANCE_REPORTS },
  { label: 'Profit & Loss', type: 'feature', key: ENTITLEMENT_KEYS.REPORT_PROFIT_LOSS },
  { label: 'Cash Flow', type: 'feature', key: ENTITLEMENT_KEYS.REPORT_CASH_FLOW },
  { label: 'GST Filing', type: 'feature', key: ENTITLEMENT_KEYS.REPORT_GST_FILING },
  { label: 'Balance Sheet', type: 'feature', key: ENTITLEMENT_KEYS.REPORT_BALANCE_SHEET },
  // Icon + its own top border, same treatment the plan cards give their Storage block - visually
  // sets this row apart as a limit, not another feature checkmark.
  { label: 'Storage', type: 'limit', key: 'max_storage_gb', unit: 'GB', icon: Database, separator: true },
]

function cellValue(plan, row) {
  if (row.type === 'limit') {
    const value = plan[row.key]
    const formatted = formatLimitValue(value)
    // Only a real number gets the unit suffix - "Unlimited"/"—" stay bare.
    return row.unit && typeof value === 'number' ? `${formatted} ${row.unit}` : formatted
  }
  const entitlements = plan.entitlements || {}
  const isOn = row.anyOf ? row.anyOf.some((key) => entitlements[key]) : Boolean(entitlements[row.key])
  return isOn
    ? <Check className="mx-auto size-4 text-green-600" aria-hidden="true" />
    : <Minus className="mx-auto size-4 text-neutral-300" aria-hidden="true" />
}

// Controlled by the caller (AdminPlans.jsx renders the single "Compare Plans" open/close trigger
// in its own top header bar, next to Manage Billing/Upgrade Plan) - this component has no toggle
// of its own, so there's exactly one place on the page that opens/closes it, not a second control
// buried down here too.
export default function PlanComparisonTable({ plans, isExpanded }) {
  if (!plans || plans.length === 0 || !isExpanded) return null

  return (
    // Single-card list standard: ONE card, title row inside it, table edge-to-edge (no box inside the box).
    <Card className="overflow-hidden p-0">
      <ListTableToolbar
        title="Compare Plans"
        subtitle="What each plan actually includes, read directly from its configuration."
      />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-neutral-50/80 text-[0.68rem] font-semibold text-neutral-400">
              <th className="px-4 py-2.5">Feature</th>
              {plans.map((plan) => (
                <th key={plan.id} className="px-4 py-2.5 text-center">{plan.name}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-50">
            {ROWS.map((row) => (
              <tr key={row.label} className={row.separator ? 'border-t-2 border-neutral-100' : ''}>
                <td className="px-4 py-2.5 font-medium text-neutral-700">
                  {row.icon ? (
                    <span className="flex items-center gap-1.5">
                      <row.icon className="size-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                      {row.label}
                    </span>
                  ) : (
                    row.label
                  )}
                </td>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-4 py-2.5 text-center text-neutral-700">{cellValue(plan, row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
