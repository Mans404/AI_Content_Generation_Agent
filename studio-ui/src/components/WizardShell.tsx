import type { ReactNode } from 'react'
import { useLang } from '../i18n/LangContext'
import { intakeStrings } from '../i18n/intakeStrings'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface Props {
  total: number
  index: number
  title: string
  hint?: string
  children: ReactNode
  onBack?: () => void
  onNext?: () => void
  nextLabel?: string
  nextDisabled?: boolean
  onSkip?: () => void
  skipLabel?: string
  save?: SaveState
  onRetrySave?: () => void
  note?: string | null
  footer?: ReactNode
}

export default function WizardShell({
  total,
  index,
  title,
  hint,
  children,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  onSkip,
  skipLabel,
  save = 'idle',
  onRetrySave,
  note,
  footer,
}: Props) {
  const { lang } = useLang()
  const s = intakeStrings[lang]
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US'
  const counter = `${(index + 1).toLocaleString(locale)} ${s.of} ${total.toLocaleString(locale)}`

  return (
    <section className="page wizard">
      <div className="wizard-head">
        <div className="wizard-progress" aria-hidden="true">
          {Array.from({ length: total }, (_, n) => (
            <span key={n} className={n <= index ? 'seg on' : 'seg'} />
          ))}
        </div>
        <div className="row between">
          <span className="wizard-count">{counter}</span>
          {save !== 'idle' ? (
            <span className={save === 'error' ? 'small save-state bad' : 'small save-state'}>
              {save === 'saving' ? s.savingAuto : save === 'saved' ? s.savedAuto : s.saveFailedAuto}
              {save === 'error' && onRetrySave ? (
                <button type="button" className="btn text tiny" onClick={onRetrySave}>
                  {s.retry}
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
        <h1>{title}</h1>
        {hint ? <p className="muted">{hint}</p> : null}
        {note ? <div className="notice">{note}</div> : null}
      </div>

      <div className="wizard-body">{children}</div>

      {footer ?? (
        <div className="wizard-foot">
          {onBack ? (
            <button type="button" className="btn" onClick={onBack}>
              {s.back}
            </button>
          ) : (
            <span />
          )}
          <div className="row">
            {onSkip ? (
              <button type="button" className="btn text" onClick={onSkip}>
                {skipLabel ?? s.skipThis}
              </button>
            ) : null}
            {onNext ? (
              <button type="button" className="btn primary" onClick={onNext} disabled={nextDisabled}>
                {nextLabel ?? s.next}
              </button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}
