import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ApiError } from '../api/client'
import { listDesigns } from '../api/designs'
import type { DesignItem } from '../api/designs'
import { getMonthlyOverview, getProfile } from '../api/profile'
import type { MonthlyOverview, ProfileRead } from '../api/profile'
import { listRuns } from '../api/runs'
import type { RunSummary } from '../api/runs'
import { useLang } from '../i18n/LangContext'
import { dashboardStrings } from '../i18n/dashboardStrings'
import { runLabel } from '../i18n/planStrings'
import { specialties } from '../i18n/profileStrings'
import { formatLocal } from '../time'

type StepState = 'done' | 'current' | 'todo'

export default function DashboardPage() {
  const { lang } = useLang()
  const d = dashboardStrings[lang]
  const planned = (useLocation().state as { planned?: boolean } | null)?.planned === true
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [overview, setOverview] = useState<MonthlyOverview | null>(null)
  const [runs, setRuns] = useState<RunSummary[]>([])
  const [designs, setDesigns] = useState<DesignItem[]>([])
  const [totalDesigns, setTotalDesigns] = useState(0)
  const [noProfile, setNoProfile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setProfile(await getProfile())
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNoProfile(true)
      else setError(err instanceof ApiError ? err.message : d.loadFailed)
      setLoading(false)
      return
    }
    // The rest is secondary: one failing section must not blank the dashboard.
    const [o, r, g] = await Promise.allSettled([getMonthlyOverview(), listRuns(), listDesigns(4, 0)])
    if (o.status === 'fulfilled') setOverview(o.value)
    if (r.status === 'fulfilled') setRuns(r.value)
    if (g.status === 'fulfilled') { setDesigns(g.value.items); setTotalDesigns(g.value.total) }
    setLoading(false)
  }, [d.loadFailed])

  useEffect(() => { void load() }, [load])

  // First-time users go through profile setup, then the monthly questions.
  if (noProfile) return <Navigate to="/start" replace />

  if (loading) return <section className="page"><div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div></section>
  if (error || !profile) {
    return (
      <section className="page stack">
        <div className="error-box">{error ?? d.loadFailed}</div>
        <div><button className="btn" onClick={() => void load()}>{d.retry}</button></div>
      </section>
    )
  }

  const month = overview
    ? new Date(overview.month_start).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' })
    : ''
  const questionsDone = overview?.topics_saved === true
  const flags = [questionsDone, runs.length > 0, totalDesigns > 0]
  const firstOpen = flags.indexOf(false)
  const stateOf = (i: number): StepState => (flags[i] ? 'done' : i === firstOpen ? 'current' : 'todo')
  const steps: Array<[string, StepState]> = [[d.sQuestions, stateOf(0)], [d.sPlan, stateOf(1)], [d.sDesigns, stateOf(2)]]

  const spec = specialties.find(([k]) => k === profile.doctor_specialization)
  const specLabel = spec ? (lang === 'ar' ? spec[2] : spec[1]) : profile.doctor_specialization
  const chips = [...(overview?.doctor_offers ?? []), ...(overview?.advice_and_matters_that_most_people_find_confusing ?? [])]

  return (
    <section className="page dash">
      <div className="page-head">
        <h1>{d.hello}, <span dir="auto">{profile.doctor_name}</span></h1>
        <p>{d.sub.replace('{m}', month)}</p>
      </div>

      {planned ? <div className="notice">{d.planned}</div> : null}

      {!questionsDone ? (
        <div className="dash-banner">
          <div className="stack tight">
            <h3>{d.bannerTitle.replace('{m}', month)}</h3>
            <p>{d.bannerText}</p>
          </div>
          <Link className="btn" to="/intake">{d.bannerCta}</Link>
        </div>
      ) : null}

      <div className="dash-grid">
        <div className="dash-main">
          <div className="card stack">
            <h3>{d.progress}</h3>
            <ol className="dash-steps">
              {steps.map(([label, st], i) => (
                <li key={label} className={`dash-step ${st}`}>
                  <span className="dash-step-bar" />
                  <strong>{i + 1}. {label}</strong>
                  <span className="small muted">{st === 'done' ? d.done : st === 'current' ? d.current : d.todo}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card stack">
            <div className="row between"><h3>{d.latest}</h3><Link className="btn text tiny" to="/designs">{d.all}</Link></div>
            {designs.length ? (
              <div className="dash-thumbs">
                {designs.map((g) => (
                  <Link key={g.generation_id} to="/designs" className="dash-thumb">
                    <img src={g.image_url} alt={g.idea ?? ''} loading="lazy" />
                  </Link>
                ))}
              </div>
            ) : <p className="muted">{d.noDesigns}</p>}
          </div>
        </div>

        <aside className="dash-side">
          <div className="card stack">
            <div className="dash-who">
              {profile.picture_url
                ? <img src={profile.picture_url} alt="" />
                : <span className="dash-avatar">{profile.doctor_name.trim().charAt(0).toUpperCase()}</span>}
              <div><h3 dir="auto">{profile.doctor_name}</h3><p className="muted small">{specLabel}</p></div>
            </div>
            <p className="small muted"><strong>{profile.designs_per_month}</strong> {d.designsPerMonth}</p>
            <Link className="btn" to="/profile">{d.editProfile}</Link>
          </div>

          <div className="card stack">
            <div className="row between"><h3>{d.topics}</h3><Link className="btn text tiny" to="/topics">{d.editTopics}</Link></div>
            {chips.length
              ? <div className="chips">{chips.slice(0, 8).map((c) => <span className="chip view" dir="auto" key={c}>{c}</span>)}</div>
              : <p className="small muted">{d.noTopics}</p>}
          </div>

          <div className="card stack">
            <div className="row between"><h3>{d.plans}</h3><Link className="btn text tiny" to="/plans/new">{d.newPlan}</Link></div>
            {runs.length ? runs.slice(0, 3).map((r) => {
              const l = runLabel(r.status, lang)
              return (
                <Link key={r.run_id} to={`/plans/${r.run_id}`} className="dash-plan">
                  <span><strong>{r.planned_posts}</strong> {d.posts}<br /><span className="small muted">{formatLocal(r.created_at, lang)}</span></span>
                  <span className={`badge ${l.tone}`}>{l.text}</span>
                </Link>
              )
            }) : <p className="small muted">{d.noPlans}</p>}
          </div>
        </aside>
      </div>
    </section>
  )
}
