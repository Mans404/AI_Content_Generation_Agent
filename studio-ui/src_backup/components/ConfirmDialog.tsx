import type { ReactNode } from 'react'
import { useLang } from '../i18n/LangContext'
import { planStrings } from '../i18n/planStrings'

interface Props {
  title: string
  children: ReactNode
  confirmText: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({ title, children, confirmText, busy, onConfirm, onCancel }: Props) {
  const { lang } = useLang()
  const p = planStrings[lang]
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} onClick={busy ? undefined : onCancel}>
      <div className="dialog card" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="stack">{children}</div>
        <div className="row end">
          <button className="btn" onClick={onCancel} disabled={busy}>{p.back}</button>
          <button className="btn primary" onClick={onConfirm} disabled={busy}>{busy ? p.wait : confirmText}</button>
        </div>
      </div>
    </div>
  )
}
