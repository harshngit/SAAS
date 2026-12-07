import { Eye, ImageIcon, Trash2, Upload } from 'lucide-react'
import Button from '../../components/ui/Button'
import LoadErrorNotice from '../../components/ui/LoadErrorNotice'
import { getFileUrl } from '../../api/files'

// Company Branding > Receipt Banner: the image printed across the top of the customer payment receipt PDF.
// The preview box is 2:1 with object-fit: cover, which is how the PDF prints it. No size limit here: the backend fits
// the image to 1200 x 600. This only edits the form value; nothing is saved until the page's Save.
export default function ReceiptBannerField({ value, uploading = false, disabled = false, error = '', uploadError = '', onSelect, onRemove, onRetry }) {
  const url = value ? getFileUrl(value) : ''
  const locked = disabled || uploading

  return (
    <div id="receiptBannerUrl" data-profile-field="receiptBannerUrl" className="rounded-xl border border-neutral-100 bg-neutral-50/60 p-4">
      <p className="text-sm font-semibold leading-5 text-neutral-900">Receipt Banner</p>
      <p className="mt-0.5 text-xs text-neutral-500">Recommended 1200 × 600 px, or any 2:1 image. Keep logos and text away from the edges.</p>

      <div className="mt-3 flex aspect-2/1 w-full max-w-sm items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-surface" data-testid="receipt-banner-box">
        {url ? (
          <img src={url} alt="Receipt Banner preview" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-xs font-medium text-neutral-400">
            <ImageIcon className="size-6" strokeWidth={1.5} aria-hidden="true" />
            {uploading ? 'Uploading...' : 'No banner'}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {url && (
          <Button type="button" variant="outline" size="sm" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            <Eye className="size-4" aria-hidden="true" />
            Preview
          </Button>
        )}
        <label className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-primary-500 to-primary-600 px-3 py-1.5 text-sm font-medium tracking-tight text-white transition-all ${locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer shadow-[0_8px_20px_-6px_rgb(0_9_42/0.4)]'}`}>
          <Upload className="size-4" aria-hidden="true" />
          {uploading ? 'Uploading...' : value ? 'Replace' : 'Upload'}
          <input
            type="file"
            aria-label="Receipt Banner file"
            accept="image/png,image/jpeg,image/webp"
            disabled={locked}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onSelect(file)
            }}
          />
        </label>
        <Button type="button" variant="outline" size="sm" disabled={locked || !value} onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" />
          Remove
        </Button>
      </div>

      {uploadError && <LoadErrorNotice className="mt-3" message={uploadError} onRetry={disabled ? undefined : onRetry} />}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
