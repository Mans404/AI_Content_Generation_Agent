import { useState } from 'react'
import { useLang } from '../i18n/LangContext'
import { intakeStrings } from '../i18n/intakeStrings'

interface Props {
  placeholder: string
  onAdd: (value: string) => void
  maxLength?: number
  disabled?: boolean
}

// The one place a free answer is typed: an offer, an occasion, a service.
export default function AddChip({ placeholder, onAdd, maxLength = 200, disabled }: Props) {
  const { lang } = useLang()
  const s = intakeStrings[lang]
  const [draft, setDraft] = useState('')

  function add() {
    const v = draft.trim()
    if (!v) return
    onAdd(v)
    setDraft('')
  }

  return (
    <div className="row add-row">
      <input
        dir="auto"
        className="grow"
        value={draft}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add()
          }
        }}
      />
      <button type="button" className="btn" onClick={add} disabled={disabled || !draft.trim()}>
        {s.add}
      </button>
    </div>
  )
}
