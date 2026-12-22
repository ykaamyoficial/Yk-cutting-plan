interface QuickValue<T> {
  label: string
  value: T
}

interface QuickValuesProps<T> {
  label?: string
  options: QuickValue<T>[]
  onPick: (value: T) => void
}

/** A row of small "one tap fills it" suggestions shown under an empty field, e.g. the common 6000 mm bar. */
export function QuickValues<T>({ label = 'Sugestões:', options, onPick }: QuickValuesProps<T>) {
  return (
    <div className="quick-values">
      <span className="quick-values__label">{label}</span>
      {options.map((option) => (
        <button key={option.label} type="button" className="quick-values__chip" onClick={() => onPick(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}
