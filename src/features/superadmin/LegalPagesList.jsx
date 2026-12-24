import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Scale } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import { fetchPublicLegalPageList } from '../../api/legalPages'
import { LEGAL_PAGES } from '../legal/legalNav'
import { formatLegalDate } from '../legal/remoteLegal'
import SuperAdminPageHeader from './SuperAdminPageHeader'
import { PlatformError } from './platformPresentation'

// Super Admin > Legal Pages: the six Help & Legal pages and whether each one has text saved on the server.
// A page that is not set up still shows its built-in text in the app.
export default function LegalPagesList() {
  const navigate = useNavigate()
  const [configured, setConfigured] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const result = await fetchPublicLegalPageList()
    if (!result.success) {
      setError(result.error)
      setConfigured({})
    } else {
      setConfigured(Object.fromEntries(result.pages.map((page) => [page.slug, page])))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  return (
    <div className="listing-page space-y-4">
      <SuperAdminPageHeader
        icon={Scale}
        title="Legal Pages"
        subtitle="Edit the text of the Help & Legal pages. Until a page is saved here, the app shows its built-in text."
      />
      <Card className="p-0">
        <div className="px-5 pt-5">
          <PlatformError error={error} retry={load} />
        </div>
        {loading ? (
          <div className="p-5">
            <LoadingSpinner variant="table" label="Loading legal pages…" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="listing-table w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-5 py-3">Page</th>
                  <th className="px-5 py-3">Title</th>
                  <th className="px-5 py-3">Version</th>
                  <th className="px-5 py-3">Last updated</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {LEGAL_PAGES.map((entry) => {
                  const saved = configured[entry.slug]
                  return (
                    <tr key={entry.slug} className="border-t border-neutral-100">
                      <td className="px-5 py-3.5 font-medium text-neutral-900">{entry.label}</td>
                      <td className="px-5 py-3.5 text-neutral-700">
                        {saved ? (
                          saved.title || entry.label
                        ) : error ? (
                          <span className="text-neutral-400">Status unavailable</span>
                        ) : (
                          <span className="text-neutral-500">Not set up (app shows built-in text)</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">{saved ? <Badge variant="primary">v{saved.version ?? '?'}</Badge> : <span className="text-neutral-400">—</span>}</td>
                      <td className="px-5 py-3.5 text-neutral-600">{(saved && formatLegalDate(saved.updatedAt)) || '—'}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Button size="sm" variant="outline" onClick={() => navigate(`/superadmin/legal-pages/${entry.slug}`)}>
                          {saved ? 'Edit' : 'Set up'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
