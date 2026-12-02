import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ApiError } from '../api/client'
import { listRuns } from '../api/runs'
import type { RunSummary } from '../api/runs'
import { useLang } from '../i18n/LangContext'
import { planStrings, runLabel } from '../i18n/planStrings'
import { formatLocal } from '../time'

export default function PlansPage() {
  const { t, lang } = useLang()
  const p = planStrings[lang]
  const created = (useLocation().state as { created?: boolean } | null)?.created === true
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    listRuns()
      .then((r) => alive && (setError(null), setRuns(r)))
      .catch((err: unknown) => alive && setError(err instanceof ApiError ? err.message : p.loadFailed))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  return (
    <section className="page">
      <div className="row between">
        <div className="page-head">
          <h1>{t('plansTitle')}</h1>
          <p>{t('plansText')}</p>
        </div>
        <Link className="btn primary" to="/plans/new">{p.planNew}</Link>
      </div>
      {created ? <div className="notice">{p.created}</div> : null}
      {error ? (
        <div className="stack">
          <div className="error-box">{error}</div>
          <div><button className="btn" onClick={() => setTick((x) => x + 1)}>{p.retry}</button></div>
        </div>
      ) : null}
      {runs === null && !error ? <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div> : null}
      {runs !== null && runs.length === 0 ? (
        <div className="card empty-card">
          <h3>{p.plansEmptyTitle}</h3>
          <p className="muted">{p.plansEmptyText}</p>
          <div><Link className="btn primary" to="/plans/new">{p.planNew}</Link></div>
        </div>
      ) : null}
      {runs !== null && runs.length > 0 ? (
        <div className="stack">
          {runs.map((r) => {
            const l = runLabel(r.status, lang)
            return (
              <Link key={r.run_id} to={`/plans/${r.run_id}`} className="card plan-item">
                <div className="stack tight">
                  <h3>{r.planned_posts} {r.planned_posts === 1 ? p.wPost : p.wPosts}</h3>
                  <span className="muted small">{p.planned} {formatLocal(r.created_at, lang)}</span>
                </div>
                <span className={`badge ${l.tone}`}>{l.text}</span>
              </Link>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
