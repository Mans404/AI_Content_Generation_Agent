import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getProfile } from '../api/profile'
import type { ProfileRead } from '../api/profile'
import RefreshBanner from '../components/RefreshBanner'
import { useLang } from '../i18n/LangContext'
import { profileStrings, specialties } from '../i18n/profileStrings'

function Chips({ label, values, none }: { label: string; values: string[]; none: string }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {values.length
        ? <div className="chips">{values.map((v) => <span className="chip view" dir="auto" key={v}>{v}</span>)}</div>
        : <span className="small muted">{none}</span>}
    </div>
  )
}

export default function ProfilePage() {
  const { t, lang } = useLang()
  const p = profileStrings[lang]
  const location = useLocation()
  const [existing, setExisting] = useState<ProfileRead | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [justSaved] = useState(() => (location.state as { saved?: boolean } | null)?.saved === true)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setExisting(await getProfile())
    } catch (err) {
      // 404 = no profile yet: show the first-time prompt.
      if (!(err instanceof ApiError && err.status === 404)) {
        setLoadError(err instanceof ApiError ? err.message : p.loadFailed)
      }
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { if (justSaved) window.history.replaceState({}, '') }, [justSaved])

  const specLabel = (v: string) => {
    const s = specialties.find(([k]) => k === v)
    return s ? (lang === 'ar' ? s[2] : s[1]) : v
  }

  return (
    <section className="page">
      <div className="page-head">
        <h1>{t('profileTitle')}</h1>
        <p>{p.viewText}</p>
      </div>

      {justSaved ? <div className="badge ok wide">{p.saved}</div> : null}
      <RefreshBanner />
      {loading ? <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div> : null}
      {loadError ? (
        <div className="stack">
          <div className="error-box">{loadError}</div>
          <div><button className="btn" onClick={() => void load()}>{p.retry}</button></div>
        </div>
      ) : null}

      {!loading && !loadError && !existing ? (
        <div className="card empty-card">
          <div className="notice">{p.firstTime}</div>
          <Link className="btn primary" to="/profile/edit">{p.setup}</Link>
        </div>
      ) : null}

      {!loading && !loadError && existing ? (
        <>
          <div className="card hero">
            {existing.picture_url
              ? <img className="hero-photo" src={existing.picture_url} alt={existing.doctor_name} />
              : <div className="hero-photo empty">{existing.doctor_name.trim().charAt(0).toUpperCase()}</div>}
            <div className="hero-info">
              <h2 dir="auto">{existing.doctor_name}</h2>
              <p className="muted">{specLabel(existing.doctor_specialization)}</p>
              <p className="small muted">{p.postsIn} {existing.language === 'AR' ? p.langAR : p.langEN}</p>
              <div className="meter" aria-label={`${existing.designs_per_month} / 10`}>
                <div className="meter-bar">
                  {Array.from({ length: 10 }, (_, i) => <span key={i} className={i < existing.designs_per_month ? 'on' : ''} />)}
                </div>
                <span className="meter-text"><strong>{existing.designs_per_month}</strong> {p.heroDesigns}</span>
              </div>
            </div>
            <div className="hero-logo">
              <div className="logo-box">{existing.logo_url ? <img src={existing.logo_url} alt={p.heroLogo} /> : <span className="small muted">{p.noLogo}</span>}</div>
              <span className="small muted">{p.heroLogo}</span>
            </div>
          </div>

          <div className="card stack">
            <div className="row between">
              <h3>{p.detailsHeading}</h3>
              <Link className="btn primary" to="/profile/edit">{p.edit}</Link>
            </div>
            <Chips label={p.audiences} values={existing.audiences} none={p.none} />
            <Chips label={p.procedures} values={existing.types_of_medical_procedures} none={p.none} />
            <Chips label={p.strengths} values={existing.strengths} none={p.none} />
          </div>
        </>
      ) : null}
    </section>
  )
}
