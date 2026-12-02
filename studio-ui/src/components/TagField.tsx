import { useState } from 'react'
import { useLang } from '../i18n/LangContext'
import { profileStrings } from '../i18n/profileStrings'

interface Props {
  label: string
  hint: string
  values: string[]
  onChange: (next: string[]) => void
  max?: number
}

export default function TagField({ label, hint, values, onChange, max = 20 }: Props) {
  const { lang } = useLang()
  const p = profileStrings[lang]
  const [draft, setDraft] = useState('')
  const full = values.length >= max

  function add() {
    const v = draft.trim()
    if (!v || full) return
    if (!values.includes(v)) onChange([...values, v])
    setDraft('')
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <span className="small">{hint}</span>
      <div className="row">
        <input dir="auto"
          className="grow"
          value={draft}
          maxLength={500}
          disabled={full}
          aria-label={label}
          placeholder={full ? p.full : p.typeEnter}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="btn" onClick={add} disabled={full || !draft.trim()}>{p.add}</button>
      </div>
      {values.length ? (
        <div className="chips">
          {values.map((v) => (
            <span className="chip" dir="auto" key={v}>
              {v}
              <button type="button" aria-label={`${p.remove} ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
