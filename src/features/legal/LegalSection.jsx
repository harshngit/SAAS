export default function LegalSection({ title, children }) {
  return (
    <section>
      {title && <h2 className="font-(--font-display) text-base font-semibold tracking-tight text-fg">{title}</h2>}
      <div className={`${title ? 'mt-2 ' : ''}space-y-2 text-sm leading-6 text-neutral-600`}>{children}</div>
    </section>
  )
}
