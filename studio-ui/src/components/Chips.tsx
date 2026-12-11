interface Option {
  value: string
  label: string
}

interface Props {
  options: Option[]
  selected: string[]
  onToggle: (value: string) => void
  label?: string
}

// Chips instead of an empty box: one tap is a whole answer.
export default function Chips({ options, selected, onToggle, label }: Props) {
  return (
    <div className="opt-grid" role="group" aria-label={label}>
      {options.map((o) => {
        const on = selected.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            className={on ? 'opt on' : 'opt'}
            aria-pressed={on}
            onClick={() => onToggle(o.value)}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
