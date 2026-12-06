// A small inline "could not load" line with a Retry link - for a dropdown / picker whose options failed to load, so the
// person sees why the list is empty instead of an empty list that looks like "no data".
export default function LoadErrorNotice({ message = 'Could not load the list.', onRetry, className = '' }) {
  return (
    <div role="alert" className={`flex items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2 text-xs text-red-700 ${className}`}>
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline underline-offset-2 hover:text-red-800">
          Retry
        </button>
      )}
    </div>
  )
}
