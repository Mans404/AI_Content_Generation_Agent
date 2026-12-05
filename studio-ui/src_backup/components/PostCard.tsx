import { useState } from 'react'
import { ApiError } from '../api/client'
import { regenerateImage, reschedulePost } from '../api/runs'
import type { PostStatus } from '../api/runs'
import { useLang } from '../i18n/LangContext'
import { detailStrings, imageLabel, postLabel, reviewLabel } from '../i18n/detailStrings'
import { formatLocal, localInputToIso } from '../time'
import ConfirmDialog from './ConfirmDialog'

interface Props {
  runId: string
  post: PostStatus
  finished: boolean
  redosLeft: number | null
  onChanged: () => void
}

function Badge({ l }: { l: { text: string; tone: string } }) {
  return l.text ? <span className={`badge ${l.tone}`}>{l.text}</span> : null
}

export default function PostCard({ runId, post, finished, redosLeft, onChanged }: Props) {
  const { lang } = useLang()
  const d = detailStrings[lang]
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askRedo, setAskRedo] = useState(false)
  const [feedback, setFeedback] = useState('')
  const expired = post.post_state === 'slot_expired'
  const canRedo = post.image_state === 'done' && post.generation_id !== null && post.review_status !== 'approved' && redosLeft !== 0

  async function changeTime() {
    if (!when) return
    setBusy(true)
    setError(null)
    try {
      await reschedulePost(runId, post.position, localInputToIso(when))
      setWhen('')
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : d.actionFailed)
    } finally {
      setBusy(false)
    }
  }

  // Paid action. Runs only from the confirmation dialog.
  async function redo() {
    if (!post.generation_id) return
    setBusy(true)
    setError(null)
    try {
      await regenerateImage(post.generation_id, feedback)
      setFeedback('')
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : d.actionFailed)
    } finally {
      setBusy(false)
      setAskRedo(false)
    }
  }

  return (
    <article className="card post">
      {post.image_url ? <img className="photo" src={post.image_url} alt={`${d.post} ${post.position + 1}`} /> : <div className="photo none">{d.imageSoon}</div>}
      <div className="pbody">
        <div className="when">{d.post} {post.position + 1} · {formatLocal(post.scheduled_for, lang)}</div>
        <p className="caption" dir="auto">{post.caption ?? d.captionSoon}</p>
        <div className="chips">
          <Badge l={postLabel(post.post_state, lang)} />
          <Badge l={imageLabel(post.image_state, lang)} />
          <Badge l={reviewLabel(post.review_status, lang)} />
        </div>
        {post.error ? <div className="error-box">{post.error}</div> : null}
        {canRedo ? (
          <div className="stack tight">
            <div><button className="btn" disabled={busy} onClick={() => setAskRedo(true)}>{d.redo}</button></div>
            <span className="small muted">{d.redoOnce}</span>
          </div>
        ) : null}
        {expired && finished ? (
          <div className="stack tight">
            <span className="small muted">{d.expired}</span>
            <div className="row">
              <input className="dt" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              <button className="btn" disabled={busy || !when} onClick={() => void changeTime()}>{busy ? d.saving : d.changeTime}</button>
            </div>
          </div>
        ) : null}
        {expired && !finished ? <span className="small muted">{d.expiredWait}</span> : null}
        {error ? <div className="error-box">{error}</div> : null}
      </div>
      {askRedo ? (
        <ConfirmDialog title={d.redoTitle.replace('{n}', String(post.position + 1))} confirmText={d.redoYes} busy={busy}
          onConfirm={() => void redo()} onCancel={() => setAskRedo(false)}>
          <p>{d.redoBody.replace('{l}', redosLeft === null ? '?' : String(redosLeft))}</p>
          <label className="field">{d.redoFeedback}
            <input dir="auto" value={feedback} maxLength={1000} onChange={(e) => setFeedback(e.target.value)} />
          </label>
        </ConfirmDialog>
      ) : null}
    </article>
  )
}
