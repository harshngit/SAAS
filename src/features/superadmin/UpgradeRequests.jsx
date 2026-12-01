import { useState } from 'react'
import Card from '../../components/ui/Card'
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs'
import PlatformRequests from './PlatformRequests'
import SuperAdminPageHeader from './SuperAdminPageHeader'
import TenantUpgradeRequests from './TenantUpgradeRequests'
import { usePlatformAccess } from './platformHelpers'

// Super Admin: customers' own manual upgrade requests (the main queue) plus the requests platform staff raised
// on a customer's behalf. Platform staff only ever see their own requests, so they keep the original page.
export default function UpgradeRequests() {
  const { isSuperAdmin } = usePlatformAccess()
  const [tab, setTab] = useState('customer')

  if (!isSuperAdmin) return <PlatformRequests kind="upgrade" />

  return (
    <div className="space-y-4">
      <SuperAdminPageHeader title="Upgrade Requests" subtitle="Review plan upgrade requests from customers and platform staff." />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="">
          <TabsTrigger value="customer">Customer Requests</TabsTrigger>
          <TabsTrigger value="staff">Staff Requests</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'customer' ? (
        <Card><TenantUpgradeRequests /></Card>
      ) : (
        <PlatformRequests kind="upgrade" embedded />
      )}
    </div>
  )
}
