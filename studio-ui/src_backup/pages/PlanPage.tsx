import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { createRun, dryRun } from '../api/runs'
import type { PreviewResponse } from '../api/runs'
import ConfirmDialog from '../components/ConfirmDialog'
import { useLang } from '../i18n/LangContext'
import { planStrings } from '../i18n/planStrings'
import { formatLocal, isoToLocalInput, localInputToIso } from '../time'

const MAX_TIMES = 10

interface Previewed {
  result: PreviewResponse
  times: string[]
}

// Spread posts evenly over the next 28 days at 10:00 local time.
function spread(count: number): string[] {
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date()
    d.setDate(d.getDate() + 1 + Math.floor((i * 27) / Math.max(count - 1, 1)))
    d.setHours(10, 0, 0, 0)
    out.push(isoToLocalInput(d.toISOString()))
  }
  return out
}

export default function PlanPage() {
  const { t, lang } = useLang()
  const p = planStrings[lang]
  const navigate = useNavigate()
  const [slots, setSlots] = useState<string[]>([''])
  const [preview, setPreview] = useState<Previewed | null>(null)
  const [busy, setBusy] = useState<'check' | 'create' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [askCreate, setAskCreate] = useState(false)
  const keyRef = useRef('')

  function changeSlots(next: string[]) {
    setSlots(next)
    setPreview(null) // any change needs a new free check before creating
    setError(null)
  }
  function setCount(n: number) {
    const c = Math.min(MAX_TIMES, Math.max(1, n))
    changeSlots(c > slots.length ? [...slots, ...Array<string>(c - slots.length).fill('')] : slots.slice(0, c))
  }

  async function onCheck() {
    setError(null)
    const filled = slots.filter((s) => s !== '')
    if (filled.length === 0) return setError(p.needOne)
    if (filled.length < slots.length) return setError(p.needAll)
    const times = filled.map(localInputToIso)
    setBusy('check')
    try {
      const result = await dryRun(times)
      keyRef.current = crypto.randomUUID() // one key per check: a double click cannot create two plans
      setPreview({ result, times })
    } catch (err) {
      setPreview(null)
      setError(err instanceof ApiError ? err.message : p.checkFailed)
    } finally {
      setBusy(null)
    }
  }

  // The only action that spends credits. It runs only from the confirmation dialog.
  async function onCreate() {
    if (!preview || !preview.result.valid) return
    setBusy('create')
    try {
      await createRun(preview.times, keyRef.current)
      navigate('/plans', { state: { created: true } })
    } catch (err) {
      setAskCreate(false)
      setError(err instanceof ApiError ? err.message : p.createFailed)
      setBusy(null)
    }
  }

  function friendly(text: string) {
    const x = text.toLowerCase()
    if (x.includes('budget')) return { msg: p.errBudget }
    if (x.includes('produces only')) return { msg: p.errIdeas, link: <Link to="/profile">{p.goProfile}</Link> }
    if (x.includes('monthly ideas') || x.includes('topics')) return { msg: text, link: <Link to="/topics">{p.goTopics}</Link> }
    if (x.includes('ideas')) return { msg: p.errIdeas, link: <Link to="/profile">{p.goProfile}</Link> }
    if (x.includes('create a company profile first')) return { msg: p.errProfile, link: <Link to="/profile">{p.goProfile}</Link> }
    return { msg: text }
  }

  const result = preview?.result
  const n = result?.planned_images ?? 0
  const word = (k: 'post' | 'credit') => (n === 1 ? (k === 'post' ? p.wPost : p.wCredit) : k === 'post' ? p.wPosts : p.wCredits)
  const fill = (s: string, extra: Record<string, string> = {}) =>
    Object.entries({ n: String(n), ...extra }).reduce((a, [k, v]) => a.split(`{${k}}`).join(v), s)
  const left = result?.budget ? result.budget.available : null

  return (
    <section className="page">
      <div className="page-head">
        <h1>{t('planTitle')}</h1>
        <p>{t('planText')}</p>
      </div>

      <div className="card stack">
        <h3><span className="num">1</span> {p.step1}</h3>
        <div className="row between">
          <div className="stepper">
            <span className="field-label">{p.count}</span>
            <button type="button" className="btn" aria-label={p.fewer} onClick={() => setCount(slots.length - 1)} disabled={slots.length <= 1}>−</button>
            <output>{slots.length}</output>
            <button type="button" className="btn" aria-label={p.morePosts} onClick={() => setCount(slots.length + 1)} disabled={slots.length >= MAX_TIMES}>+</button>
          </div>
          <button type="button" className="btn text" onClick={() => changeSlots(spread(slots.length))}>{p.spread}</button>
        </div>
        <div className="times">
          {slots.map((value, i) => (
            <label className="time-row" key={i}>
              <span className="muted small">{p.post} {i + 1}</span>
              <input type="datetime-local" className="dt" value={value} aria-label={`${p.post} ${i + 1}`}
                onChange={(e) => changeSlots(slots.map((s, j) => (j === i ? e.target.value : s)))} />
            </label>
          ))}
        </div>
        <p className="small muted">{p.limits}</p>
        <div><button className="btn primary" onClick={() => void onCheck()} disabled={busy !== null}>{busy === 'check' ? p.checking : p.check}</button></div>
        {error ? <div className="error-box">{error}</div> : null}
      </div>

      {result ? (
        <div className="card stack">
          <h3><span className="num">2</span> {p.step2}</h3>
          {result.valid ? <div className="notice">{p.good}</div> : <div className="error-box">{p.bad}</div>}
          <div className="summary">
            <div className="stat"><div className="small muted">{p.posts}</div><div className="big">{result.planned_posts}</div></div>
            <div className="stat"><div className="small muted">{p.willUse}</div><div className="big">{result.planned_images}</div></div>
            {result.budget ? (
              <div className="stat">
                <div className="small muted">{p.left}</div>
                <div className="big">{result.budget.available} <span className="small muted">{p.of} {result.budget.cap}</span></div>
              </div>
            ) : null}
          </div>
          {result.times_utc.length ? (
            <div>
              <div className="small muted">{p.scheduledFor}</div>
              <ul className="tlist">{result.times_utc.map((x) => <li key={x}>{formatLocal(x, lang)}</li>)}</ul>
            </div>
          ) : null}
          {result.errors.length ? (
            <ul className="error-box tlist">
              {result.errors.map((e, i) => {
                const f = friendly(String(e[1]))
                return <li key={i}>{e[0] !== null && e[0] !== undefined ? `${p.post} ${Number(e[0]) + 1}: ` : ''}{f.msg} {f.link ?? null}</li>
              })}
            </ul>
          ) : null}
          {result.valid ? (
            <div><button className="btn primary" onClick={() => setAskCreate(true)} disabled={busy !== null}>{fill(p.createBtn, { w: word('post') })}</button></div>
          ) : null}
        </div>
      ) : null}

      {askCreate ? (
        <ConfirmDialog
          title={fill(p.confirmTitle, { w: word('post') })}
          confirmText={fill(p.confirmYes, { w: word('credit') })}
          busy={busy === 'create'}
          onConfirm={() => void onCreate()}
          onCancel={() => setAskCreate(false)}
        >
          <p>{left !== null ? fill(p.confirmBody, { l: String(left) }) : fill(p.confirmBodyNoLeft)}</p>
          <p className="small muted">{p.confirmNote}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  )
}
