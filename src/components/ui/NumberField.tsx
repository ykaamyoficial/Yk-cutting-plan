import { AlertCircle } from 'lucide-react'
import { forwardRef, useState } from 'react'

interface NumberFieldProps {
  label?: string
  value: number | null
  onChange: (value: number | null) => void
  unit?: string
  error?: string | null
  placeholder?: string
  min?: number
  ariaLabel?: string
  id?: string
  /** Called when the user presses Enter in the field (used to jump to the next field or add a row). */
  onEnter?: () => void
  /** Accepts decimals (shows the comma key on phones), e.g. a tape of 0,45 mm. */
  decimal?: boolean
}

function parseNumberInput(raw: string): number | null {
  if (raw.trim() === '') return null
  const parsed = Number(raw.replace(',', '.'))
  return Number.isNaN(parsed) ? null : parsed
}

export const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { label, value, onChange, unit, error, placeholder, min, ariaLabel, id, onEnter, decimal = false },
  ref,
) {
  // A field the user hasn't touched yet stays calm: "required" errors only show
  // after they leave the field empty or once it holds a value (e.g. a piece that
  // doesn't fit the bar), so a fresh plan isn't covered in red.
  const [touched, setTouched] = useState(false)
  // Decimal fields are typed with a comma, as in Brazil ("1,2"), so they keep what was typed while it still means the same number.
  const [draft, setDraft] = useState<string | null>(null)
  const shown = decimal
    ? draft !== null && parseNumberInput(draft) === value
      ? draft
      : value === null
        ? ''
        : String(value).replace('.', ',')
    : (value ?? '')
  const visibleError = touched || value !== null ? error : null

  const input = (
    <div className={`form-control-wrapper${unit ? ' form-control-wrapper--unit' : ''}${visibleError ? ' form-control-wrapper--error' : ''}`}>
      <input
        ref={ref}
        id={id}
        type={decimal ? 'text' : 'number'}
        inputMode={decimal ? 'decimal' : 'numeric'}
        step={decimal ? undefined : 1}
        min={decimal ? undefined : min}
        value={shown}
        placeholder={placeholder}
        aria-label={ariaLabel ?? label}
        aria-invalid={visibleError ? 'true' : undefined}
        className="form-control"
        onChange={(event) => {
          if (decimal) {
            const raw = event.target.value.replace(/[^\d.,]/g, '')
            const parsed = parseNumberInput(raw)
            if (raw !== '' && (parsed === null || (min !== undefined && parsed < min))) return
            setDraft(raw)
            onChange(parsed)
          } else onChange(parseNumberInput(event.target.value))
        }}
        onBlur={() => setTouched(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && onEnter) {
            event.preventDefault()
            onEnter()
          }
        }}
      />
      {unit && <span className="form-control-unit">{unit}</span>}
    </div>
  )

  const errorMessage = visibleError && (
    <p className="field-error">
      <AlertCircle size={13} aria-hidden="true" />
      <span>{visibleError}</span>
    </p>
  )

  if (!label) {
    return (
      <div className="field">
        {input}
        {errorMessage}
      </div>
    )
  }

  return (
    <label className="field" htmlFor={id}>
      <span className="field__label">{label}</span>
      {input}
      {errorMessage}
    </label>
  )
})
