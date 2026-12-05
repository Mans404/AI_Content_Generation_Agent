import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { listDesigns } from '../api/designs'
import type { DesignItem } from '../api/designs'
import { useLang } from '../i18n/LangContext'
import { designStrings } from '../i18n/designStrings'
import { planStrings } from '../i18n/planStrings'
import { formatLocal } from '../time'

const PAGE = 24

export default function DesignsPage() {
  const { t, lang } = useLang()
  const s = designStrings[lang]
  const [items, setItems] = useState<DesignItem[]>([])
  const [total, setTotal] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<DesignItem | null>(null)

  const load = useCallback(async (offset: number) => {
    setBusy(true)
    setError(null)
    try {
      const r = await listDesigns(PAGE, offset)
      setItems((prev) => (offset === 0 ? r.items : [...prev, ...r.items]))
      setTotal(r.total)
      setLoaded(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && err.message === 'Not Found') setError(s.oldBackend)
      else setError(err instanceof ApiError ? err.message : s.loadFailed)
    } finally {
      setBusy(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void load(0) }, [load])

  return (
    <section className="page">
      <div className="page-head">
        <h1>{t('designsTitle')}</h1>
        <p>{t('designsText')}</p>
      </div>

      {error ? (
        <div className="stack">
          <div className="error-box">{error}</div>
          <div><button className="btn" onClick={() => void load(items.length)}>{s.retry}</button></div>
        </div>
      ) : null}
      {!loaded && !error ? <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div> : null}

      {loaded && items.length === 0 ? (
        <div className="card empty-card">
          <h3>{s.emptyTitle}</h3>
          <p className="muted">{s.emptyText}</p>
          <div><Link className="btn primary" to="/plans/new">{planStrings[lang].planNew}</Link></div>
        </div>
      ) : null}

      {items.length > 0 ? (
        <>
          <p className="small muted">{s.count.replace('{n}', String(total))}</p>
          <div className="design-grid">
            {items.map((d) => (
              <article className="card post" key={d.generation_id}>
                <button className="photo-btn" onClick={() => setOpen(d)} aria-label={d.idea ?? s.idea}>
                  <img className="photo" src={d.image_url} alt={d.idea ?? ''} loading="lazy" />
                </button>
                <div className="pbody">
                  <div className="row between">
                    <span className={`badge ${d.approved ? 'ok' : 'warn'}`}>{d.approved ? s.approved : s.waiting}</span>
                    <span className="small muted">{formatLocal(d.created_at, lang)}</span>
                  </div>
                  {d.idea ? <strong dir="auto">{d.idea}</strong> : null}
                  {d.caption ? <p className="caption clamp" dir="auto">{d.caption}</p> : null}
                </div>
              </article>
            ))}
          </div>
          {items.length < total ? (
            <div><button className="btn" disabled={busy} onClick={() => void load(items.length)}>{busy ? s.loading : s.more}</button></div>
          ) : null}
        </>
      ) : null}

      {open ? (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
          <div className="lightbox card" onClick={(e) => e.stopPropagation()}>
            <img src={open.image_url} alt={open.idea ?? ''} />
            <div className="stack tight">
              {open.idea ? <strong dir="auto">{open.idea}</strong> : null}
              {open.caption ? <p className="caption" dir="auto">{open.caption}</p> : null}
            </div>
            <div className="row end"><button className="btn" onClick={() => setOpen(null)}>{s.close}</button></div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
