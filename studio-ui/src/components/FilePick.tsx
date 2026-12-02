import { useRef } from 'react'
import { useLang } from '../i18n/LangContext'
import { profileStrings } from '../i18n/profileStrings'

interface Props {
  label: string
  hint: string
  accept: string
  currentUrl: string | null
  previewUrl: string | null
  round?: boolean
  onFile: (f: File | null) => void
}

export default function FilePick({ label, hint, accept, currentUrl, previewUrl, round, onFile }: Props) {
  const { lang } = useLang()
  const p = profileStrings[lang]
  const ref = useRef<HTMLInputElement>(null)
  const shown = previewUrl ?? currentUrl
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="filepick">
        <div className={`thumb ${round ? 'round' : ''}`}>{shown ? <img src={shown} alt={label} /> : null}</div>
        <div className="stack tight">
          <div className="row">
            <button type="button" className="btn" onClick={() => ref.current?.click()}>{shown ? p.change : p.choose}</button>
            {previewUrl ? <span className="badge warn">{p.notSaved}</span> : null}
          </div>
          <span className="small">{hint}</span>
        </div>
        <input ref={ref} type="file" hidden accept={accept} onChange={(e) => { onFile(e.target.files?.[0] ?? null); e.target.value = '' }} />
      </div>
    </div>
  )
}
