import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { getProfile } from '../api/profile'
import { useLang } from '../i18n/LangContext'

type State = { kind: 'loading' } | { kind: 'ok'; name: string | null } | { kind: 'error'; message: string }

// Proves that the app, the dev server proxy, your login and your backend work together.
export default function ConnectionCard() {
  const { t } = useLang()
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    getProfile()
      .then((p) => alive && setState({ kind: 'ok', name: p.doctor_name }))
      .catch((err: unknown) => {
        if (!alive) return
        if (err instanceof ApiError && err.status === 404) setState({ kind: 'ok', name: null })
        else setState({ kind: 'error', message: err instanceof ApiError ? err.message : String(err) })
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="card conn">
      <strong>{t('connection')}</strong>
      {state.kind === 'loading' ? <span className="muted">{t('checking')}</span> : null}
      {state.kind === 'ok' ? (
        <>
          <span className="badge ok">{t('connected')}</span>
          <span className="muted">{state.name ? `${t('profileFound')} ${state.name}` : t('noProfile')}</span>
        </>
      ) : null}
      {state.kind === 'error' ? (
        <>
          <span className="badge danger">{t('notConnected')}</span>
          <span className="muted">{state.message}</span>
        </>
      ) : null}
    </div>
  )
}
