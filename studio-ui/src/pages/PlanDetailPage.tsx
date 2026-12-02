import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { cancelRun, getRun, resumeRun } from '../api/runs'
import type { RunDetail } from '../api/runs'
import ConfirmDialog from '../components/ConfirmDialog'
import PostCard from '../components/PostCard'
import { useLang } from '../i18n/LangContext'
import { detailStrings } from '../i18n/detailStrings'
import { planStrings, runLabel } from '../i18n/planStrings'

const FINISHED = ['completed', 'partial', 'failed']
const CANCELLABLE = ['queued', 'needs_attention']
const IN_PROGRESS = ['queued', 'running']

export default function PlanDetailPage() {
  const { runId = '' } = useParams()
  const { lang } = useLang()
  const d = detailStrings[lang]
  const p = planStrings[lang]
  const [run, setRun] = useState<RunDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<'cancel' | 'resume' | null>(null)

  const load = useCallback(async () => {
    try {
      setRun(await getRun(runId))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : d.loadFailed)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId])

  useEffect(() => { void load() }, [load])

  // Checking progress is free: refresh every 5 seconds while the plan is being created.
  const inProgress = run !== null && IN_PROGRESS.includes(run.status)
  useEffect(() => {
    if (!inProgress) return
    const id = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(id)
  }, [inProgress, load])

  async function act(kind: 'cancel' | 'resume') {
    setBusy(true)
    try {
      setRun(await (kind === 'cancel' ? cancelRun(runId) : resumeRun(runId)))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : d.actionFailed)
    } finally {
      setBusy(false)
      setAsk(null)
    }
  }

  if (!run) {
    return (
      <section className="page">
        <Link to="/plans">{d.back}</Link>
        {error ? (
          <div className="stack">
            <div className="error-box">{error}</div>
            <div><button className="btn" onClick={() => void load()}>{d.retry}</button></div>
          </div>
        ) : <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div>}
      </section>
    )
  }

  const b = run.budget
  const usedPct = Math.min(100, Math.round(((b.used + b.reserved) / b.cap) * 100))
  const hasRegen = b.regen_cap !== undefined && b.regens !== undefined
  const redosLeft = hasRegen ? Math.max(0, (b.regen_cap ?? 0) - (b.regens ?? 0)) : null
  const l = runLabel(run.status, lang)
  const stage = (d as Record<string, string>)[`stage_${run.stage}`] ?? run.stage

  return (
    <section className="page">
      <Link to="/plans">{d.back}</Link>
      <div className="row between">
        <div className="page-head">
          <h1>{run.planned_posts} {run.planned_posts === 1 ? p.wPost : p.wPosts}</h1>
          <p>{stage}</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => void load()}>{d.refresh}</button>
          {run.status === 'needs_attention' ? <button className="btn primary" disabled={busy} onClick={() => setAsk('resume')}>{d.resume}</button> : null}
          {CANCELLABLE.includes(run.status) ? <button className="btn danger" disabled={busy} onClick={() => setAsk('cancel')}>{d.cancel}</button> : null}
        </div>
      </div>
      {error ? <div className="error-box">{error}</div> : null}
      {run.status === 'running' ? <div className="notice">{d.creatingNow}</div> : null}
      {run.status === 'needs_attention' ? <div className="notice">{d.needsAttention}</div> : null}
      {run.last_error ? <div className="error-box">{run.last_error}</div> : null}

      <div className="summary">
        <div className="stat"><div className="small muted">{d.status}</div><div className="big"><span className={`badge ${l.tone}`}>{l.text}</span></div></div>
        <div className="stat"><div className="small muted">{d.images}</div><div className="big">{run.planned_images}</div></div>
        <div className="stat">
          <div className="small muted">{d.credits}</div>
          <div className="big">{b.available} <span className="small muted">{d.leftOf} {b.cap}</span></div>
          <div className="bar"><span style={{ width: `${usedPct}%` }} /></div>
        </div>
        {hasRegen ? (
          <div className="stat">
            <div className="small muted">{d.redos}</div>
            <div className="big">{redosLeft} <span className="small muted">{d.leftOf} {b.regen_cap}</span></div>
            <div className="bar"><span style={{ width: `${Math.min(100, Math.round(((b.regens ?? 0) / (b.regen_cap ?? 1)) * 100))}%` }} /></div>
          </div>
        ) : null}
      </div>
      <p className="small muted">{d.approvalNote}</p>

      <div className="post-grid">
        {run.posts.map((po) => (
          <PostCard key={po.position} runId={run.run_id} post={po} finished={FINISHED.includes(run.status)} redosLeft={redosLeft} onChanged={() => void load()} />
        ))}
      </div>

      {ask === 'cancel' ? (
        <ConfirmDialog title={d.cancelTitle} confirmText={d.cancelYes} busy={busy} onConfirm={() => void act('cancel')} onCancel={() => setAsk(null)}>
          <p>{d.cancelBody}</p>
        </ConfirmDialog>
      ) : null}
      {ask === 'resume' ? (
        <ConfirmDialog title={d.resumeTitle} confirmText={d.resumeYes} busy={busy} onConfirm={() => void act('resume')} onCancel={() => setAsk(null)}>
          <p>{d.resumeBody}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  )
}
