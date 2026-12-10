// A card with a tinted header band (icon + title): the layout of the Create Category design. Shared by the
// Create Category page and the Category details page so both look the same.
export default function SectionCard({ icon: Icon, title, hint, count, action, children, className = '' }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-primary-100 bg-surface shadow-(--shadow-card) ${className}`}>
      <header className="flex items-center gap-3 border-b border-primary-100 bg-linear-to-r from-primary-50 to-primary-50/30 px-5 py-3.5">
        <Icon className="size-6 shrink-0 text-primary-700" strokeWidth={1.6} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-neutral-900">
            {title}
            {count !== undefined && <span className="ml-1.5 text-primary-600">({count})</span>}
            {hint && <span className="ml-2 text-sm font-normal text-neutral-500">{hint}</span>}
          </h3>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}
