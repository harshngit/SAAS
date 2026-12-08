import { useId } from 'react'
import { ImageIcon, Trash2, Upload } from 'lucide-react'
import { getFileUrl } from '../../api/files'

// Image picker of the Create Category design. Shared by the Create Category page and the Category details page (edit).
export default function CategoryImageUpload({ image, name, disabled, onChange, onRemove, label, compact = false }) {
  const inputId = useId()
  return (
    <div className="space-y-2">
      {label && <p className="text-sm font-medium text-neutral-800">{label} <span className="font-normal text-neutral-500">(Optional)</span></p>}
      <div className="flex flex-wrap items-center gap-4">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface ${compact ? 'size-[4.5rem]' : 'size-28'} ${image ? 'border border-neutral-200 shadow-(--shadow-xs)' : 'border border-dashed border-neutral-300 bg-neutral-50'}`}>
          {image
            ? <img src={getFileUrl(image)} alt={`${name} preview`} className="size-full object-contain p-1.5" />
            : <ImageIcon className={compact ? 'size-6 text-neutral-400' : 'size-8 text-neutral-400'} strokeWidth={1.5} aria-hidden="true" />}
        </div>
        <div className="min-w-0 space-y-2.5">
          <p className="text-xs text-neutral-500">PNG, JPG or WebP. Up to 2MB.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={inputId} className={`relative inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-surface px-4 py-2 text-sm font-medium text-neutral-900 shadow-(--shadow-xs) transition-colors focus-within:ring-2 focus-within:ring-primary-500 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-primary-300 hover:bg-primary-50'}`}>
              <Upload className="size-4" aria-hidden="true" />
              {image ? 'Replace Image' : 'Upload Image'}
              <input id={inputId} type="file" aria-label={`${image ? 'Replace' : 'Upload'} ${name} image`}
                accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={disabled} onChange={onChange} />
            </label>
            {image && <button type="button" disabled={disabled} onClick={onRemove} aria-label={`Remove ${name} image`}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-50">
              <Trash2 className="size-4" aria-hidden="true" /> Remove
            </button>}
          </div>
        </div>
      </div>
    </div>
  )
}
