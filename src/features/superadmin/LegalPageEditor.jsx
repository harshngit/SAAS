import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Eye, EyeOff, History, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import LoadingSpinner from '../../components/ui/LoadingSpinner'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import {
  getSuperAdminLegalPage,
  listSuperAdminLegalVersions,
  restoreSuperAdminLegalVersion,
  saveSuperAdminLegalPage,
} from '../../api/legalPages'
import LegalPageLayout from '../legal/LegalPageLayout'
import { LEGAL_PAGES } from '../legal/legalNav'
import { LegalContentView } from '../legal/RemoteLegalPage'
import { FAQ_SLUG, formatLegalDate, lastUpdatedText } from '../legal/remoteLegal'
import SuperAdminPageHeader from './SuperAdminPageHeader'
import { PlatformError } from './platformPresentation'
import {
  LEGAL_LIMITS,
  containsHtml,
  contentToDraft,
  draftSignature,
  draftToContent,
  emptySection,
  makeKey,
  splitPastedLines,
  stripControlCharacters,
  validateDraft,
} from './legalPageRules'

function Counter({ value, limit }) {
  const over = value > limit
  return <span className={over ? 'font-medium text-red-600' : 'text-neutral-400'}>{value}/{limit} characters</span>
}

function IconButton({ label, onClick, disabled, children, danger = false }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex size-8 items-center justify-center rounded-full border border-neutral-100 bg-surface text-neutral-500 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? 'hover:text-red-600' : 'hover:text-neutral-900'
      }`}
    >
      {children}
    </button>
  )
}

function moveItem(list, index, direction) {
  const target = index + direction
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

function dateTimeLabel(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN')
}

export default function LegalPageEditor() {
  const { slug } = useParams()
  const entry = LEGAL_PAGES.find((page) => page.slug === slug)
  if (!entry) return <Navigate to="/superadmin/legal-pages" replace />
  // keyed by slug so every page starts with a clean state
  return <LegalPageEditorBody key={slug} slug={slug} entry={entry} />
}

function LegalPageEditorBody({ slug, entry }) {
  const { showToast } = useToast()
  const isFaq = slug === FAQ_SLUG
  const headingLabel = isFaq ? 'Question' : 'Heading'
  const pointLabel = isFaq ? 'Answer line' : 'Point'

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [loadedPage, setLoadedPage] = useState(null) // the page as last read from / saved to the server (null = never saved)
  const [version, setVersion] = useState(0) // sent back as expected_version
  const [title, setTitle] = useState(entry.label)
  const [sections, setSections] = useState(() => [emptySection()])
  const [note, setNote] = useState('')
  const [baseline, setBaseline] = useState('')

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [conflict, setConflict] = useState(null) // { currentVersion }
  const [savedVersion, setSavedVersion] = useState(null)
  const [showPreview, setShowPreview] = useState(false)

  const [versions, setVersions] = useState({ loading: true, error: '', rows: [] })
  const [versionPreview, setVersionPreview] = useState(null)
  const [confirm, setConfirm] = useState(null) // { type: 'restore', version } | { type: 'reload' }
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState('')

  const applyPage = useCallback((page) => {
    setLoadedPage(page)
    setVersion(page?.version ?? 0)
    const nextTitle = page ? page.title : entry.label
    const nextSections = page ? contentToDraft(page.content) : [emptySection()]
    setTitle(nextTitle)
    setSections(nextSections)
    setNote('')
    setBaseline(draftSignature(nextTitle, nextSections))
  }, [entry.label])

  const loadVersions = useCallback(async () => {
    setVersions((current) => ({ ...current, loading: true, error: '' }))
    const result = await listSuperAdminLegalVersions(slug)
    setVersions(result.success ? { loading: false, error: '', rows: result.versions } : { loading: false, error: result.error, rows: [] })
  }, [slug])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const result = await getSuperAdminLegalPage(slug)
    if (result.success) {
      applyPage(result.page)
    } else if (result.notConfigured) {
      applyPage(null) // never saved: empty form, version 0
    } else {
      setLoadError(result.error)
    }
    setLoading(false)
    loadVersions()
  }, [slug, applyPage, loadVersions])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const isDirty = !loading && !loadError && (draftSignature(title, sections) !== baseline || note.trim() !== '')
  useEffect(() => {
    if (!isDirty) return undefined
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  const { errors, warnings } = useMemo(() => validateDraft({ title, sections, note }), [title, sections, note])
  const changed = draftSignature(title, sections) !== baseline
  const canSave = !saving && !loading && !loadError && errors.length === 0 && (changed || version === 0)

  // ---- editing ---------------------------------------------------------------------------------
  const patchSection = (index, patch) => setSections((current) => current.map((section, i) => (i === index ? { ...section, ...patch } : section)))
  const setPoints = (index, updater) => setSections((current) => current.map((section, i) => (i === index ? { ...section, points: updater(section.points) } : section)))
  const addSection = () => setSections((current) => [...current, emptySection()])
  const removeSection = (index) => setSections((current) => current.filter((_, i) => i !== index))
  const addPointAfter = (sectionIndex, pointIndex) =>
    setPoints(sectionIndex, (points) => [...points.slice(0, pointIndex + 1), { key: makeKey(), text: '' }, ...points.slice(pointIndex + 1)])

  // Line breaks and tabs are not allowed in a point: a pasted multi-line text becomes several points.
  const handlePointPaste = (sectionIndex, pointIndex, event) => {
    const pasted = event.clipboardData?.getData('text') ?? ''
    if (!/[\r\n\t]/.test(pasted)) return
    event.preventDefault()
    const field = event.currentTarget
    const before = field.value.slice(0, field.selectionStart)
    const after = field.value.slice(field.selectionEnd)
    const lines = splitPastedLines(pasted, before, after)
    setPoints(sectionIndex, (points) => {
      const replacement = lines.map((text, i) => (i === 0 ? { ...points[pointIndex], text } : { key: makeKey(), text }))
      return [...points.slice(0, pointIndex), ...replacement, ...points.slice(pointIndex + 1)]
    })
  }

  // ---- save ------------------------------------------------------------------------------------
  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    setSaveError('')
    setSavedVersion(null)
    const result = await saveSuperAdminLegalPage(slug, {
      title: title.trim(),
      content: draftToContent(sections),
      expectedVersion: version,
      note: note.trim(),
    })
    setSaving(false)

    if (result.success) {
      setConflict(null)
      applyPage(result.page)
      setSavedVersion(result.page.version)
      showToast({ title: 'Page saved', message: `${entry.label} is now version ${result.page.version}.` })
      loadVersions()
      return
    }
    if (result.conflict) {
      // Never overwrite the other person's work and never retry on our own: the edits stay in the form.
      setConflict({ currentVersion: result.currentVersion })
      return
    }
    setSaveError(result.error)
  }

  // ---- reload / restore ------------------------------------------------------------------------
  const runConfirm = async () => {
    if (!confirm) return
    setConfirmBusy(true)
    setConfirmError('')
    if (confirm.type === 'reload') {
      await load()
      setConflict(null)
      setSaveError('')
      setConfirmBusy(false)
      setConfirm(null)
      return
    }
    const result = await restoreSuperAdminLegalVersion(slug, confirm.version)
    setConfirmBusy(false)
    if (!result.success) {
      setConfirmError(result.error)
      return
    }
    setConfirm(null)
    setConflict(null)
    setSaveError('')
    setSavedVersion(result.page.version)
    applyPage(result.page) // reload the form from the restored page
    loadVersions()
    showToast({ title: 'Version restored', message: `Saved as version ${result.page.version}.` })
  }

  const currentLabel = loadedPage ? `Version ${loadedPage.version}${loadedPage.updatedAt ? ` · last updated ${formatLegalDate(loadedPage.updatedAt)}` : ''}` : 'Not set up yet (the app shows its built-in text)'

  return (
    <div className="space-y-4">
      <SuperAdminPageHeader
        title={entry.label}
        subtitle={currentLabel}
        actions={
          <Link to="/superadmin/legal-pages">
            <Button variant="outline" size="sm">
              <ArrowLeft className="size-4" aria-hidden="true" />
              All pages
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Card>
          <LoadingSpinner variant="form" label="Loading page…" />
        </Card>
      ) : loadError ? (
        <Card>
          <PlatformError error={loadError} retry={load} />
        </Card>
      ) : (
        <>
          {conflict && (
            <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <p>
                Someone else saved this page (now version {conflict.currentVersion ?? 'newer'}). Reload to see their changes; your edits are kept below so you
                can copy them.
              </p>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => { setConfirmError(''); setConfirm({ type: 'reload' }) }}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Reload latest version
              </Button>
            </div>
          )}
          {saveError && (
            <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {saveError}
            </div>
          )}
          {savedVersion !== null && !conflict && !saveError && (
            <div role="status" className="rounded-2xl border border-green-100 bg-green-50 px-4 py-3 text-sm text-green-700">
              Saved. This page is now version {savedVersion}.
            </div>
          )}

          <Card title="Page" subtitle="Plain text only. The title is shown at the top of the page.">
            <div className="space-y-4">
              <Input
                label="Title"
                required
                value={title}
                onChange={(event) => setTitle(stripControlCharacters(event.target.value))}
                hint={<Counter value={title.length} limit={LEGAL_LIMITS.title} />}
                error={title.length > LEGAL_LIMITS.title ? `At most ${LEGAL_LIMITS.title} characters.` : undefined}
              />
              <Input
                label="Note (optional)"
                value={note}
                placeholder="What changed? Shown in the version list."
                onChange={(event) => setNote(stripControlCharacters(event.target.value))}
                hint={<Counter value={note.length} limit={LEGAL_LIMITS.note} />}
                error={note.length > LEGAL_LIMITS.note ? `At most ${LEGAL_LIMITS.note} characters.` : undefined}
              />
            </div>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <h2 className="font-(--font-display) text-base font-semibold tracking-tight text-fg">
              {isFaq ? 'Questions' : 'Sections'}{' '}
              <span className={`text-xs font-normal ${sections.length > LEGAL_LIMITS.sections ? 'text-red-600' : 'text-neutral-400'}`}>
                {sections.length}/{LEGAL_LIMITS.sections}
              </span>
            </h2>
            <Button type="button" size="sm" variant="outline" onClick={addSection} disabled={sections.length >= LEGAL_LIMITS.sections}>
              <Plus className="size-4" aria-hidden="true" />
              {isFaq ? 'Add question' : 'Add section'}
            </Button>
          </div>

          {sections.map((section, sectionIndex) => (
            <Card key={section.key}>
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
                  {isFaq ? 'Question' : 'Section'} {sectionIndex + 1}
                </p>
                <div className="flex items-center gap-1.5">
                  <IconButton label={`Move ${isFaq ? 'question' : 'section'} ${sectionIndex + 1} up`} disabled={sectionIndex === 0} onClick={() => setSections((current) => moveItem(current, sectionIndex, -1))}>
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Move ${isFaq ? 'question' : 'section'} ${sectionIndex + 1} down`} disabled={sectionIndex === sections.length - 1} onClick={() => setSections((current) => moveItem(current, sectionIndex, 1))}>
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Remove ${isFaq ? 'question' : 'section'} ${sectionIndex + 1}`} danger onClick={() => removeSection(sectionIndex)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </IconButton>
                </div>
              </div>

              <div className="mt-3 space-y-3">
                <Input
                  label={headingLabel}
                  value={section.heading}
                  placeholder={isFaq ? 'The question' : 'Can be left empty'}
                  onChange={(event) => patchSection(sectionIndex, { heading: stripControlCharacters(event.target.value) })}
                  hint={<Counter value={section.heading.length} limit={LEGAL_LIMITS.heading} />}
                  error={section.heading.length > LEGAL_LIMITS.heading ? `At most ${LEGAL_LIMITS.heading} characters.` : undefined}
                />
                {containsHtml(section.heading) && <p className="text-xs text-amber-700">This looks like HTML tags. Only plain text is allowed - the server will refuse it.</p>}

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-fg">
                      {pointLabel}s{' '}
                      <span className={`text-xs font-normal ${section.points.length > LEGAL_LIMITS.pointsPerSection ? 'text-red-600' : 'text-neutral-400'}`}>
                        {section.points.length}/{LEGAL_LIMITS.pointsPerSection}
                      </span>
                    </p>
                  </div>

                  {section.points.map((point, pointIndex) => (
                    <div key={point.key} className="rounded-xl border border-neutral-100 bg-neutral-50/50 p-2.5">
                      <div className="flex items-start gap-2">
                        <textarea
                          aria-label={`${pointLabel} ${pointIndex + 1} of ${isFaq ? 'question' : 'section'} ${sectionIndex + 1}`}
                          rows={2}
                          value={point.text}
                          placeholder="One line of text (press Enter for the next one)"
                          onChange={(event) => {
                            const text = stripControlCharacters(event.target.value)
                            setPoints(sectionIndex, (points) => points.map((p, i) => (i === pointIndex ? { ...p, text } : p)))
                          }}
                          onKeyDown={(event) => {
                            // A point is a single line: Enter starts the next point instead of a line break.
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              if (section.points.length < LEGAL_LIMITS.pointsPerSection) addPointAfter(sectionIndex, pointIndex)
                            }
                          }}
                          onPaste={(event) => handlePointPaste(sectionIndex, pointIndex, event)}
                          className={`min-h-12 w-full resize-y rounded-xl border bg-(--input-bg) px-3 py-2 text-sm text-fg focus:bg-(--modal-bg) focus:outline-none focus:ring-4 ${
                            point.text.length > LEGAL_LIMITS.point ? 'border-red-300 focus:ring-red-500/15' : 'border-surface-border focus:border-primary-400 focus:ring-primary-500/12'
                          }`}
                        />
                        <div className="flex shrink-0 flex-col gap-1.5">
                          <IconButton label={`Move ${pointLabel.toLowerCase()} ${pointIndex + 1} up`} disabled={pointIndex === 0} onClick={() => setPoints(sectionIndex, (points) => moveItem(points, pointIndex, -1))}>
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </IconButton>
                          <IconButton label={`Move ${pointLabel.toLowerCase()} ${pointIndex + 1} down`} disabled={pointIndex === section.points.length - 1} onClick={() => setPoints(sectionIndex, (points) => moveItem(points, pointIndex, 1))}>
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </IconButton>
                          <IconButton label={`Remove ${pointLabel.toLowerCase()} ${pointIndex + 1}`} danger disabled={section.points.length <= 1} onClick={() => setPoints(sectionIndex, (points) => points.filter((_, i) => i !== pointIndex))}>
                            <Trash2 className="size-4" aria-hidden="true" />
                          </IconButton>
                        </div>
                      </div>
                      <p className="mt-1 text-xs">
                        <Counter value={point.text.length} limit={LEGAL_LIMITS.point} />
                        {!point.text.trim() && <span className="ml-2 text-red-600">Cannot be empty.</span>}
                        {containsHtml(point.text) && <span className="ml-2 text-amber-700">Looks like HTML tags - only plain text is allowed, the server will refuse it.</span>}
                      </p>
                    </div>
                  ))}

                  <Button type="button" size="sm" variant="ghost" onClick={() => addPointAfter(sectionIndex, section.points.length - 1)} disabled={section.points.length >= LEGAL_LIMITS.pointsPerSection}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add {pointLabel.toLowerCase()}
                  </Button>
                </div>
              </div>
            </Card>
          ))}

          {(errors.length > 0 || warnings.length > 0) && (
            <div className="space-y-2 rounded-2xl border border-neutral-100 bg-surface p-4 text-sm">
              {errors.length > 0 && (
                <div role="alert">
                  <p className="font-medium text-red-700">Fix these before saving:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-red-700">
                    {errors.slice(0, 8).map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                    {errors.length > 8 && <li>…and {errors.length - 8} more.</li>}
                  </ul>
                </div>
              )}
              {warnings.length > 0 && (
                <div>
                  <p className="font-medium text-amber-700">Warning - HTML tags are not allowed:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-amber-700">
                    {warnings.slice(0, 5).map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                    {warnings.length > 5 && <li>…and {warnings.length - 5} more.</li>}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowPreview((value) => !value)}>
              {showPreview ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              {showPreview ? 'Hide preview' : 'Preview'}
            </Button>
            <Button type="button" onClick={handleSave} loading={saving} disabled={!canSave}>
              <Save className="size-4" aria-hidden="true" />
              Save
            </Button>
          </div>

          {showPreview && (
            <div aria-label="Preview of the public page">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-400">Preview - how visitors will see this page</p>
              <LegalPageLayout title={title.trim() || entry.label} description={loadedPage ? lastUpdatedText(loadedPage) : ''} embedded>
                <LegalContentView content={draftToContent(sections)} faq={isFaq} />
              </LegalPageLayout>
            </div>
          )}

          <Card
            title="Version history"
            subtitle="Every save is a new version. Restoring an old version saves it as a new one - history is never rewritten."
            actions={
              <Button type="button" variant="ghost" size="sm" onClick={loadVersions} disabled={versions.loading}>
                <History className="size-4" aria-hidden="true" />
                Refresh
              </Button>
            }
          >
            {versions.loading ? (
              <LoadingSpinner variant="list" label="Loading versions…" />
            ) : versions.error ? (
              <PlatformError error={versions.error} retry={loadVersions} />
            ) : versions.rows.length === 0 ? (
              <p className="text-sm text-neutral-500">No versions yet.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {versions.rows.map((row) => (
                  <li key={row.version} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0 text-sm">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                        <Badge variant={loadedPage?.version === row.version ? 'primary' : 'neutral'}>v{row.version}</Badge>
                        <span className="truncate">{row.title}</span>
                        {loadedPage?.version === row.version && <span className="text-xs font-normal text-primary-700">current</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {dateTimeLabel(row.editedAt)} · {row.editedBy ? `edited by ${row.editedBy}` : 'loaded by the seed script'}
                      </p>
                      {row.note && <p className="mt-0.5 text-xs text-neutral-600">{row.note}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => setVersionPreview(row)}>
                        Preview
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={loadedPage?.version === row.version} onClick={() => { setConfirmError(''); setConfirm({ type: 'restore', version: row.version }) }}>
                        <RotateCcw className="size-4" aria-hidden="true" />
                        Restore
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Modal isOpen={Boolean(versionPreview)} onClose={() => setVersionPreview(null)} title={versionPreview ? `Version ${versionPreview.version}` : ''} size="3xl">
        {versionPreview && (
          <div className="space-y-4 text-sm leading-6 text-neutral-700">
            <h3 className="font-(--font-display) text-lg font-semibold tracking-tight text-fg">{versionPreview.title}</h3>
            <div className="space-y-6">
              <LegalContentView content={versionPreview.content} faq={isFaq} />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(confirm)}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.type === 'restore' ? `Restore version ${confirm.version}?` : 'Reload the latest version?'}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button onClick={runConfirm} loading={confirmBusy}>
              {confirm?.type === 'restore' ? 'Restore' : 'Reload'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm leading-6 text-neutral-600">
          {confirm?.type === 'restore' ? (
            <p>
              Version {confirm.version} will be saved as a <strong>new</strong> version of this page and shown to visitors. Any unsaved edits in the form
              are replaced.
            </p>
          ) : (
            <p>The form is replaced with the version currently on the server. Your unsaved edits are lost - copy them first if you need them.</p>
          )}
          {confirmError && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-red-700">{confirmError}</p>}
        </div>
      </Modal>
    </div>
  )
}
