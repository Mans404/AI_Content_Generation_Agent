import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import BrandMark from '../components/BrandMark'
import { useLang } from '../i18n/LangContext'

export default function LoginPage() {
  const { signedIn, login } = useAuth()
  const { t, toggle } = useLang()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (signedIn) return <Navigate to="/profile" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
      navigate('/profile', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('signInFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <BrandMark />
        <div>
          <h1>{t('loginTitle')}</h1>
          <p>{t('loginText')}</p>
        </div>
      </section>
      <section className="login-form">
        <button className="btn text login-lang" type="button" onClick={toggle}>{t('switchLang')}</button>
        <form onSubmit={onSubmit}>
          <div className="stack" style={{ gap: 4 }}>
            <h2>{t('welcome')}</h2>
            <p className="muted">{t('signInHint')}</p>
          </div>
          <label className="field">
            {t('username')}
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
          </label>
          <label className="field">
            {t('password')}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? t('signingIn') : t('signIn')}
          </button>
          {error ? <div className="error-box" role="alert">{error}</div> : null}
        </form>
      </section>
    </div>
  )
}
