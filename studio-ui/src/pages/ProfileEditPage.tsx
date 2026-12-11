import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import { getProfile, saveProfile } from '../api/profile'
import type { ProfileRead } from '../api/profile'
import ConfirmDialog from '../components/ConfirmDialog'
import FilePick from '../components/FilePick'
import TagField from '../components/TagField'
import { useLang } from '../i18n/LangContext'
import { profileStrings, specialties } from '../i18n/profileStrings'

const MAX_PHOTO = 5 * 1024 * 1024
const MAX_LOGO = 2 * 1024 * 1024

function usePreview(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) { setUrl(null); return }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url
}

export default function ProfileEditPage() {
  const { lang } = useLang()
  const navigate = useNavigate()
  const p = profileStrings[lang]
  const [existing, setExisting] = useState<ProfileRead | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [specialty, setSpecialty] = useState('other')
  const [postLang, setPostLang] = useState<'EN' | 'AR'>('EN')
  const [designs, setDesigns] = useState(10)
  const [audiences, setAudiences] = useState<string[]>([])
  const [procedures, setProcedures] = useState<string[]>([])
  const [strengths, setStrengths] = useState<string[]>([])
  const [photo, setPhoto] = useState<File | null>(null)
  const [logo, setLogo] = useState<File | null>(null)
  const photoPreview = usePreview(photo)
  const logoPreview = usePreview(logo)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askDiscard, setAskDiscard] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const r = await getProfile()
      setExisting(r)
      setName(r.doctor_name)
      setCity(r.city ?? '')
      setSpecialty(r.doctor_specialization)
      setPostLang(r.language)
      setDesigns(r.designs_per_month)
      setAudiences(r.audiences)
      setProcedures(r.types_of_medical_procedures)
      setStrengths(r.strengths)
    } catch (err) {
      // 404 = no profile yet: show the empty first-time form.
      if (!(err instanceof ApiError && err.status === 404)) {
        setLoadError(err instanceof ApiError ? err.message : p.loadFailed)
      }
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void load() }, [load])

  function pickPhoto(f: File | null) {
    setError(null)
    if (!f) return
    if (!/\.jpe?g$/i.test(f.name)) return setError(p.badPhoto)
    if (f.size > MAX_PHOTO) return setError(p.bigPhoto)
    setPhoto(f)
  }
  function pickLogo(f: File | null) {
    setError(null)
    if (!f) return
    if (!/\.png$/i.test(f.name) || f.type !== 'image/png') return setError(p.badLogo)
    if (f.size > MAX_LOGO) return setError(p.bigLogo)
    setLogo(f)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!existing?.picture_url && !photo) return setError(p.needPhoto)
    const form = new FormData()
    form.append('doctor_name', name.trim())
    form.append('city', city.trim())
    form.append('doctor_specialization', specialty)
    form.append('language', postLang)
    form.append('designs_per_month', String(designs))
    audiences.forEach((v) => form.append('audiences', v))
    procedures.forEach((v) => form.append('types_of_medical_procedures', v))
    strengths.forEach((v) => form.append('strengths', v))
    if (photo) form.append('yourPicture', photo)
    if (logo) form.append('logo', logo)
    setBusy(true)
    try {
      await saveProfile(form)
      setPhoto(null)
      setLogo(null)
      navigate('/profile', { state: { saved: true } })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : p.saveFailed)
    } finally {
      setBusy(false)
    }
  }

  const same = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b)
  const dirty = existing
    ? name.trim() !== existing.doctor_name || specialty !== existing.doctor_specialization || postLang !== existing.language ||
      designs !== existing.designs_per_month || city.trim() !== (existing.city ?? '') ||
      !same(audiences, existing.audiences) ||
      !same(procedures, existing.types_of_medical_procedures) || !same(strengths, existing.strengths) || !!photo || !!logo
    : !!(name.trim() || audiences.length || procedures.length || strengths.length || photo || logo)
  function cancel() {
    if (dirty) setAskDiscard(true)
    else navigate('/profile')
  }

  return (
    <section className="page">
      <div className="page-head">
        <h1>{p.editTitle}</h1>
        <p>{p.editText}</p>
      </div>

      {loading ? <div className="stack"><div className="skeleton tall" /><div className="skeleton tall" /></div> : null}
      {loadError ? (
        <div className="stack">
          <div className="error-box">{loadError}</div>
          <div><button className="btn" onClick={() => void load()}>{p.retry}</button></div>
        </div>
      ) : null}

      {!loading && !loadError ? (
        <>
          {existing ? null : <div className="notice">{p.firstTime}</div>}

          <form className="card stack" onSubmit={onSubmit}>
            <div>
              <h3>{p.formTitle}</h3>
              <p className="small muted">{p.formHint}</p>
            </div>
            <div className="form-grid">
              <label className="field">{p.name}
                <input value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">{p.city}
                <input value={city} maxLength={200} onChange={(e) => setCity(e.target.value)} />
              </label>
              <label className="field">{p.specialty}
                <select value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                  {specialties.map(([v, en, ar]) => <option key={v} value={v}>{lang === 'ar' ? ar : en}</option>)}
                </select>
              </label>
              <label className="field">{p.postLang}
                <select value={postLang} onChange={(e) => setPostLang(e.target.value as 'EN' | 'AR')}>
                  <option value="EN">{p.langEN}</option>
                  <option value="AR">{p.langAR}</option>
                </select>
              </label>
              <div className="field">
                <span className="field-label">{p.designs}</span>
                <div className="stepper">
                  <button type="button" className="btn" aria-label={p.less} disabled={designs <= 1} onClick={() => setDesigns((d) => Math.max(1, d - 1))}>−</button>
                  <output>{designs}</output>
                  <button type="button" className="btn" aria-label={p.more} disabled={designs >= 10} onClick={() => setDesigns((d) => Math.min(10, d + 1))}>+</button>
                </div>
                <span className="small">{p.designsHint}</span>
              </div>
            </div>
            <div className="form-grid">
              <FilePick label={p.photo} hint={existing?.picture_url ? p.photoHint : p.photoFirst} accept=".jpg,.jpeg,image/jpeg" round
                currentUrl={existing?.picture_url ?? null} previewUrl={photoPreview} onFile={pickPhoto} />
              <FilePick label={p.logo} hint={p.logoHint} accept=".png,image/png"
                currentUrl={existing?.logo_url ?? null} previewUrl={logoPreview} onFile={pickLogo} />
            </div>
            <TagField label={p.audiences} hint={p.audiencesHint} values={audiences} onChange={setAudiences} />
            <TagField label={p.procedures} hint={p.proceduresHint} values={procedures} onChange={setProcedures} />
            <TagField label={p.strengths} hint={p.strengthsHint} values={strengths} onChange={setStrengths} />
            <div className="row">
              <button className="btn primary" type="submit" disabled={busy || !name.trim()}>{busy ? p.saving : p.save}</button>
              <button className="btn" type="button" onClick={cancel} disabled={busy}>{p.cancel}</button>
              <span className="small muted">{p.free}</span>
            </div>
            {error ? <div className="error-box">{error}</div> : null}
          </form>
        </>
      ) : null}
      {askDiscard ? (
        <ConfirmDialog title={p.discardTitle} confirmText={p.discardYes} onConfirm={() => navigate('/profile')} onCancel={() => setAskDiscard(false)}>
          <p>{p.discardText}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  )
}
