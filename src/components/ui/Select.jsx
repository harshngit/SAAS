import { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'

const Select = forwardRef(function Select(
  {
    label,
    options = [],
    placeholder = 'Select...',
    error,
    className = '',
    id,
    name,
    onChange,
    onBlur,
    defaultValue = '',
    value,
    disabled = false,
    triggerClassName = '',
    required = false,
    searchable = false,
    // Lets the user commit whatever they typed as the value even when it matches no option -
    // e.g. a free-text UOM/tag field that also offers common picks. No effect unless searchable.
    creatable = false,
    // Opt-in server-side search: the options already ARE the server's answer, so they are not filtered again here;
    // onSearchQuery(text) is called with what the person types while the menu is open ('' when it opens).
    serverSearch = false,
    onSearchQuery,
    // Opt-in: `value`/`onChange` carry an array instead of a single value, the menu stays open
    // across picks (toggling membership) instead of closing after one, and the trigger shows
    // "N selected" instead of a single label. Every other Select consumer is unaffected.
    multiple = false,
    ...rest
  },
  ref,
) {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-')
  const wrapperRef = useRef(null)
  const menuRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState(null)
  const [selectedValue, setSelectedValue] = useState(() => {
    if (multiple) return Array.isArray(value) ? value : []
    return value ?? defaultValue ?? ''
  })
  const [searchQuery, setSearchQuery] = useState('')
  const selectedOptions = multiple
    ? options.filter((option) => (Array.isArray(selectedValue) ? selectedValue : []).includes(option.value))
    : []
  const selectedOption = multiple
    ? undefined
    : options.find((option) => option.value === selectedValue) ||
      (creatable && selectedValue ? { value: selectedValue, label: selectedValue } : undefined)
  const multiTriggerLabel = selectedOptions.length === 0
    ? ''
    : selectedOptions.length === 1
      ? selectedOptions[0].label
      : `${selectedOptions.length} selected`
  const visibleOptions = useMemo(() => {
    if (!searchable || serverSearch) return options

    const normalizedQuery = searchQuery.trim().toLowerCase()
    if (!normalizedQuery) return options

    return options.filter((option) =>
      `${option.label} ${option.searchText || ''}`.toLowerCase().includes(normalizedQuery),
    )
  }, [options, searchable, serverSearch, searchQuery])
  const trimmedSearchQuery = searchQuery.trim()
  const showCreateOption =
    creatable &&
    Boolean(trimmedSearchQuery) &&
    !options.some((option) => option.label.trim().toLowerCase() === trimmedSearchQuery.toLowerCase())
  const menuRowCount = visibleOptions.length + (showCreateOption ? 1 : 0)

  useEffect(() => {
    if (value === undefined) return
    if (multiple) {
      setSelectedValue(Array.isArray(value) ? value : [])
    } else {
      setSelectedValue(value)
    }
  }, [value, multiple])

  // Searchable field text: while CLOSED it mirrors the selected option's label (so the trigger
  // reads like a normal select); while OPEN it is cleared so the user can type a fresh query and
  // the `placeholder` (e.g. "Search customers...") shows instead of the current selection.
  useEffect(() => {
    if (!searchable) return
    if (multiple) {
      setSearchQuery(isOpen ? '' : multiTriggerLabel)
      return
    }
    setSearchQuery(isOpen ? '' : selectedOption?.label || '')
  }, [searchable, isOpen, selectedOption?.label, multiple, multiTriggerLabel])

  useEffect(() => {
    if (searchable && isOpen && onSearchQuery) onSearchQuery(searchQuery.trim())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchable, isOpen, searchQuery])

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined

    const updateMenuPosition = () => {
      const trigger = wrapperRef.current?.querySelector('[data-select-trigger="true"]')
      if (!trigger) return

      const rect = trigger.getBoundingClientRect()
      const menuHeight = Math.min(224, menuRowCount * 41 + 8)
      const spaceBelow = window.innerHeight - rect.bottom
      const shouldOpenUp = spaceBelow < menuHeight + 12 && rect.top > menuHeight
      // Menus must be at least as wide as the trigger, but a narrow trigger (sized to
      // whatever option happens to be selected) shouldn't force other option labels to overflow.
      const menuWidth = Math.min(Math.max(rect.width, 160), window.innerWidth - rect.left - 16)

      setMenuStyle({
        left: rect.left,
        top: shouldOpenUp ? rect.top - menuHeight - 4 : rect.bottom + 4,
        width: menuWidth,
        maxHeight: menuHeight,
      })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)

    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [isOpen, menuRowCount])

  const emitChange = (nextValue) => {
    const event = { target: { name, value: nextValue }, type: 'change' }
    onChange?.(event)
  }

  const handleSelect = (nextValue) => {
    if (disabled) return

    if (multiple) {
      const current = Array.isArray(selectedValue) ? selectedValue : []
      const nextArray = current.includes(nextValue) ? current.filter((v) => v !== nextValue) : [...current, nextValue]
      setSelectedValue(nextArray)
      if (searchable) setSearchQuery('')
      emitChange(nextArray)
      return
    }

    setSelectedValue(nextValue)
    const nextOption = options.find((option) => option.value === nextValue)
    if (searchable) {
      setSearchQuery(nextOption?.label || nextValue)
    }
    emitChange(nextValue)
    setIsOpen(false)
  }

  const handleKeyDown = (event) => {
    if (disabled) return

    if (searchable && event.key === 'Enter') {
      event.preventDefault()
      const trimmedQuery = searchQuery.trim()
      const exactMatch = options.find((option) => option.label.trim().toLowerCase() === trimmedQuery.toLowerCase())
      if (multiple) {
        if (exactMatch) handleSelect(exactMatch.value)
        else if (visibleOptions[0]) handleSelect(visibleOptions[0].value)
        return
      }
      if (exactMatch) {
        handleSelect(exactMatch.value)
        return
      }

      if (creatable && trimmedQuery) {
        handleSelect(trimmedQuery)
        return
      }

      if (visibleOptions[0]) {
        handleSelect(visibleOptions[0].value)
      }
      return
    }

    if (event.key === 'Escape') {
      setIsOpen(false)
    }

    if (!searchable && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      setIsOpen((current) => !current)
    }
  }

  return (
    <div
      id={name}
      data-profile-field={name}
      className={`flex flex-col gap-1.5 ${className}`}
    >
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-fg">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </label>
      )}
      <div ref={wrapperRef} className="relative">
        <input
          ref={ref}
          type="hidden"
          id={selectId}
          name={name}
          value={selectedValue}
          readOnly
          {...rest}
        />
        {searchable ? (
          <div
            role="combobox"
            data-select-trigger="true"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-controls={`${selectId}-listbox`}
            // focus-within:bg-(--modal-bg), not bg-surface: --color-surface goes near-transparent
            // under image-background mode, which made focusing this field look washed out instead
            // of highlighted. Same always-solid token Modal.jsx/Tabs.jsx use.
            className={`flex w-full max-w-full items-center gap-2 rounded-xl border bg-(--input-bg) py-2.5 pl-3.5 pr-3 text-sm text-fg transition-all focus-within:bg-(--modal-bg) focus-within:outline-none focus-within:ring-4 ${
              error
                ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-500/15'
                : 'border-surface-border focus-within:border-primary-400 focus-within:ring-primary-500/12'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''} ${triggerClassName}`}
            onClick={() => !disabled && setIsOpen(true)}
          >
            <Search className="size-4 shrink-0 text-neutral-400" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => {
                const nextValue = event.target.value
                setSearchQuery(nextValue)
                setIsOpen(true)
              }}
              onFocus={() => !disabled && setIsOpen(true)}
              onKeyDown={handleKeyDown}
              onBlur={(event) => {
                onBlur?.(event)
                window.setTimeout(() => {
                  if (!wrapperRef.current?.contains(document.activeElement)) {
                    if (multiple) {
                      setSearchQuery(multiTriggerLabel)
                      setIsOpen(false)
                      return
                    }
                    const trimmedQuery = searchQuery.trim()
                    const exactMatch = options.find(
                      (option) => option.label.trim().toLowerCase() === trimmedQuery.toLowerCase(),
                    )
                    if (exactMatch) {
                      handleSelect(exactMatch.value)
                    } else if (creatable && trimmedQuery) {
                      handleSelect(trimmedQuery)
                    } else {
                      setSearchQuery(selectedOption?.label || '')
                      setIsOpen(false)
                    }
                  }
                }, 80)
              }}
              placeholder={isOpen ? placeholder : (multiple ? multiTriggerLabel : selectedOption?.label) || placeholder}
              disabled={disabled}
              className="w-full bg-transparent text-sm text-fg placeholder:text-neutral-400 focus:outline-none"
            />
            <ChevronDown
              className={`size-4 shrink-0 text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </div>
        ) : (
          <div
            role="button"
            data-select-trigger="true"
            tabIndex={disabled ? -1 : 0}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-labelledby={selectId}
            onClick={() => !disabled && setIsOpen((current) => !current)}
            onKeyDown={handleKeyDown}
            onBlur={onBlur}
            className={`flex w-full max-w-full cursor-pointer items-center justify-between rounded-xl border bg-(--input-bg) py-2.5 pl-3.5 pr-3 text-sm text-fg transition-all focus:bg-(--modal-bg) focus:outline-none focus:ring-4 ${
              error
                ? 'border-red-300 focus:border-red-400 focus:ring-red-500/15'
                : 'border-surface-border focus:border-primary-400 focus:ring-primary-500/12'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''} ${triggerClassName}`}
          >
            <span className={(multiple ? multiTriggerLabel : selectedOption?.label) ? 'truncate' : 'truncate text-neutral-400'}>
              {(multiple ? multiTriggerLabel : selectedOption?.label) || placeholder}
            </span>
            <ChevronDown
              className={`size-4 shrink-0 text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </div>
        )}

        {isOpen && menuStyle && createPortal(
          <div
            ref={menuRef}
            role="listbox"
            id={`${selectId}-listbox`}
            style={menuStyle}
            // bg-(--modal-bg), not bg-surface: this floating options panel is portaled above
            // everything else on the page, so it must stay solid and readable regardless of
            // image-background mode - same always-solid token Modal.jsx/Tabs.jsx use.
            // z-[140] (not z-50, Modal.jsx's own backdrop level): a Select used inside a side
            // drawer/panel built at a higher stacking level (e.g. a filter drawer at z-[100])
            // would otherwise render this menu BEHIND that drawer's backdrop - invisible and
            // unclickable, forcing the user to type into the search box with no list to pick
            // from. Matches the level DatePicker.jsx's own popover already uses for the same
            // reason, so every floating field control stacks consistently above any modal/drawer.
            className="app-scrollbar fixed z-[140] overflow-x-hidden overflow-y-auto rounded-xl border border-surface-border bg-(--modal-bg) p-1 text-sm text-fg shadow-popover"
          >
            {visibleOptions.length === 0 && !showCreateOption ? (
              <div className="cursor-default rounded-lg px-3 py-2 text-neutral-400">No matches</div>
            ) : (
              <>
                {visibleOptions.map((option) => {
                  const isSelected = multiple
                    ? (Array.isArray(selectedValue) ? selectedValue : []).includes(option.value)
                    : option.value === selectedValue

                  return (
                    <div
                      key={option.value}
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleSelect(option.value)}
                      title={option.label}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 transition-colors ${
                        isSelected
                          ? 'bg-primary-50 font-medium text-primary-700'
                          : 'text-fg hover:bg-primary-50 hover:text-primary-700'
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isSelected && <Check className="size-4 shrink-0 text-primary-600" aria-hidden="true" />}
                    </div>
                  )
                })}
                {showCreateOption && (
                  <div
                    role="option"
                    aria-selected={false}
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleSelect(trimmedSearchQuery)}
                    className="cursor-pointer truncate rounded-lg px-3 py-2 text-fg hover:bg-primary-50 hover:text-primary-700"
                  >
                    Use &ldquo;<span className="font-medium">{trimmedSearchQuery}</span>&rdquo;
                  </div>
                )}
              </>
            )}
          </div>,
          document.body,
        )}
      </div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  )
})

export default Select
