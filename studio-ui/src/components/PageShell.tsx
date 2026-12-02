import type { ReactNode } from 'react'
import { useLang } from '../i18n/LangContext'

interface Props {
  title: string
  text: string
  step: number
  children?: ReactNode
}

// Step 1: every page is an empty, styled shell with its title. Content arrives step by step.
export default function PageShell({ title, text, step, children }: Props) {
  const { t } = useLang()
  return (
    <section className="page">
      <div className="page-head">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
      <div className="placeholder">
        <h3>{t('soon')}</h3>
        <span className="small">{t('soonStep')} {step}</span>
      </div>
    </section>
  )
}
