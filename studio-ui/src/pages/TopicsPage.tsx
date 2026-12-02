import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getMonthlyOverview, saveMonthlyIdeas } from '../api/profile'
import type { MonthlyOverview } from '../api/profile'
import TagField from '../components/TagField'
import { useLang } from '../i18n/LangContext'
import { topicsStrings } from '../i18n/topicsStrings'

export default function TopicsPage() {
  const { t, lang } = useLang()
  const s = topicsStrings[lang]
  const [overview, setOverview] = useState<MonthlyOverview | null>(null)
  const [offers, setOffers] = useState<string[]>([])
  const [advice, setAdvice] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [noProfile, setNoProfile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const o = await getMonthlyOverview()
      setOverview(o)
      setOffers(o.doctor_offers)
      setAdvice(o.advice_and_matters_that_most_people_find_confusing)
      setNoProfile(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNoProfile(true)
      else setLoadError(err instanceof ApiError ? err.message : s.loadFailed)
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void load() }, [load])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setJustSaved(false)
    setBusy(true)
    try {
      await saveMonthlyIdeas(offers, advice)
      setOverview(await getMonthlyOverview())
      setJustSaved(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : s.saveFailed)
    } finally {
      setBusy(false)
    }
  }

  const month = overview
    ? new Date(overview.month_start).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' })
    : ''
  const fill = (x: string) => x.replace('{m}', month)

  return (
    <section className="page">
      <div className="page-head">
        <h1>{t('topicsTitle')}</h1>
        <p>{t('topicsText')}</p>
      </div>

      {loading ? <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div> : null}
      {loadError ? (
        <div className="stack">
          <div className="error-box">{loadError}</div>
          <div><button className="btn" onClick={() => void load()}>{s.retry}</button></div>
        </div>
      ) : null}
      {noProfile ? (
        <div className="card empty-card">
          <h3>{s.noProfileTitle}</h3>
          <p className="muted">{s.noProfileText}</p>
          <div><Link className="btn primary" to="/profile">{s.noProfileBtn}</Link></div>
        </div>
      ) : null}

      {overview && !loading ? (
        <>
          <div className="notice">{fill(overview.topics_saved ? s.filled : s.empty)}</div>
          <form className="card stack" onSubmit={onSubmit}>
            <TagField label={s.offers} hint={s.offersHint} values={offers} onChange={setOffers} max={10} />
            <TagField label={s.advice} hint={s.adviceHint} values={advice} onChange={setAdvice} max={10} />
            <div className="row">
              <button className="btn primary" type="submit" disabled={busy}>{busy ? s.saving : s.save}</button>
              <span className="small muted">{s.free}</span>
            </div>
            {error ? <div className="error-box">{error}</div> : null}
            {justSaved ? <div className="badge ok wide">{fill(s.savedFor)} <Link to="/plans/new">{s.planLink}</Link></div> : null}
          </form>

          <div className="card stack">
            <div>
              <h3>{fill(s.ideasTitle)}</h3>
              <p className="small muted">{overview.ideas_generated ? s.ideasDone : s.ideasNone}</p>
            </div>
            {overview.ideas.length ? (
              <ol className="ideas">
                {overview.ideas.map((i, n) => (
                  <li key={n}>
                    <span className="idea-n">{n + 1}</span>
                    <span className="idea-t" dir="auto">{i.idea}</span>
                    {i.post_type ? <span className="badge">{i.post_type}</span> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <div><Link className="btn primary" to="/plans/new">{s.planBtn}</Link></div>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}
