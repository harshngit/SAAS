// A card with a tinted header band (icon + title [+ count] [+ subtitle] [+ actions]) - the layout used by the redesigned
// detail pages. tone="green" tints the band green (profit / success blocks).
const TONES = {
  primary: { border: 'border-primary-100', band: 'from-primary-50 to-primary-50/30', icon: 'text-primary-700' },
  green: { border: 'border-emerald-100', band: 'from-emerald-50 to-emerald-50/30', icon: 'text-emerald-600' },
}

export default function SectionCard({ icon: Icon, title, count, subtitle, actions, tone = 'primary', className = '', bodyClassName = '', children }) {
  const colors = TONES[tone] || TONES.primary
  return (
    <section className={`overflow-hidden rounded-2xl border ${colors.border} bg-surface shadow-(--shadow-card) ${className}`}>
      <header className={`flex items-center justify-between gap-3 border-b ${colors.border} bg-linear-to-r ${colors.band} px-5 py-3.5`}>
        <div className="flex min-w-0 items-center gap-3">
          {Icon && <Icon className={`size-6 shrink-0 ${colors.icon}`} strokeWidth={1.6} aria-hidden="true" />}
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-neutral-900">
              {title}
              {count !== undefined && <span className="ml-1.5 text-primary-600">({count})</span>}
            </h3>
            {subtitle && <p className="text-xs text-neutral-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}
