import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

export function FaqItem({ question, answer }) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <div className="border-b border-neutral-100 last:border-b-0">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-3 py-3.5 text-left"
      >
        <span className="text-sm font-medium text-neutral-900">{question}</span>
        <ChevronDown className={`size-4 shrink-0 text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {isOpen && (
        // `answer` is one string (built-in text) or an array of lines (text from the backend) - always plain text nodes.
        Array.isArray(answer) ? (
          <div className="space-y-2 pb-3.5 text-sm leading-6 text-neutral-600">
            {answer.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
        ) : (
          <p className="pb-3.5 text-sm leading-6 text-neutral-600">{answer}</p>
        )
      )}
    </div>
  )
}

export default function FaqSection({ title, items }) {
  return (
    <div>
      {title && <h2 className="font-(--font-display) text-sm font-semibold uppercase tracking-wide text-primary-700">{title}</h2>}
      <div className={title ? 'mt-2' : ''}>
        {items.map((item, index) => (
          <FaqItem key={`${index}-${item.question}`} question={item.question} answer={item.answer} />
        ))}
      </div>
    </div>
  )
}
