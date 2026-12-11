import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getProfile, savePermanentDetails, saveProfile } from '../api/profile'
import type { PermanentDetails, ProfileRead } from '../api/profile'
import AddChip from '../components/AddChip'
import Chips from '../components/Chips'
import FilePick from '../components/FilePick'
import WizardShell from '../components/WizardShell'
import type { SaveState } from '../components/WizardShell'
import { useLang } from '../i18n/LangContext'
import {
  audienceOptions,
  cityOptions,
  intakeStrings,
  serviceOptions,
  strengthOptions,
} from '../i18n/intakeStrings'
import { specialties } from '../i18n/profileStrings'

const DRAFT_KEY = 'studio_intake_profile_draft'
const MAX_PHOTO = 5 * 1024 * 1024
const MAX_LOGO = 2 * 1024 * 1024

const STEPS = [
  'specialty',
  'cases',
  'strengths',
  'services',
  'idealPatient',
  'questions',
  'misconceptions',
  'offLimits',
  'tone',
  'onCamera',
  'admired',
  'clinic',
  'hours',
  'prices',
  'booking',
  'credentials',
  'designs',
  'photo',
] as const
type Step = (typeof STEPS)[number]

// The answers that live in the permanent details endpoint. A question the
// doctor leaves alone is never sent, so it keeps whatever is stored.
const DETAIL_KEYS = [
  'cases_seen',
  'ideal_patient',
  'common_questions',
  'misconceptions',
  'off_limits',
  'tone',
  'on_camera',
  'admired_doctors',
  'address',
  'opening_hours',
  'prices',
  'booking_channels',
  'credentials',
] as const
type DetailKey = (typeof DETAIL_KEYS)[number]

interface Answers {
  specialty: string
  cases_seen: string
  strengths: string[]
  services: string[]
  audiences: string[]
  ideal_patient: string
  common_questions: string
  misconceptions: string
  off_limits: string
  tone: string
  on_camera: string
  admired_doctors: string
  name: string
  city: string
  address: string
  opening_hours: string
  prices: string
  booking_channels: string
  credentials: string
  designs: number
}

const EMPTY: Answers = {
  specialty: 'other',
  cases_seen: '',
  strengths: [],
  services: [],
  audiences: [],
  ideal_patient: '',
  common_questions: '',
  misconceptions: '',
  off_limits: '',
  tone: '',
  on_camera: '',
  admired_doctors: '',
  name: '',
  city: '',
  address: '',
  opening_hours: '',
  prices: '',
  booking_channels: '',
  credentials: '',
  designs: 10,
}

interface Draft {
  answers: Answers
  touched: string[]
}

type Options = Array<[string, string, string]>

// Values go to the backend as readable text, so the plan prompt reads
// "Teeth cleaning" and not "teeth_cleaning".
function labelFor(options: Options, value: string, lang: 'en' | 'ar'): string {
  const found = options.find(([v]) => v === value)
  return found ? (lang === 'ar' ? found[2] : found[1]) : value
}

function valueFor(options: Options, label: string): string {
  const found = options.find(([, en, ar]) => en === label || ar === label)
  return found ? found[0] : label
}

function readDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Draft>
    return {
      answers: { ...EMPTY, ...(parsed.answers ?? {}) },
      touched: parsed.touched ?? [],
    }
  } catch {
    return null
  }
}

export default function IntakeProfilePage() {
  const { lang } = useLang()
  const s = intakeStrings[lang]
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const refresh = params.get('refresh') === '1'
  const sep = lang === 'ar' ? '، ' : ', '

  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [touched, setTouched] = useState<Set<string>>(new Set())
  const [existing, setExisting] = useState<ProfileRead | null>(null)
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [logo, setLogo] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [save, setSave] = useState<SaveState>('idle')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const profile = await getProfile()
      setExisting(profile)
      setAnswers({
        specialty: profile.doctor_specialization,
        cases_seen: profile.cases_seen ?? '',
        strengths: (profile.strengths ?? []).map((v) => valueFor(strengthOptions, v)),
        services: (profile.types_of_medical_procedures ?? []).map((v) =>
          valueFor(serviceOptions, v),
        ),
        audiences: (profile.audiences ?? []).map((v) => valueFor(audienceOptions, v)),
        ideal_patient: profile.ideal_patient ?? '',
        common_questions: profile.common_questions ?? '',
        misconceptions: profile.misconceptions ?? '',
        off_limits: profile.off_limits ?? '',
        tone: profile.tone ?? '',
        on_camera: profile.on_camera ?? '',
        admired_doctors: profile.admired_doctors ?? '',
        name: profile.doctor_name,
        city: profile.city ?? '',
        address: profile.address ?? '',
        opening_hours: profile.opening_hours ?? '',
        prices: profile.prices ?? '',
        booking_channels: profile.booking_channels ?? '',
        credentials: profile.credentials ?? '',
        designs: profile.designs_per_month,
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setExisting(null)
        setAnswers(EMPTY)
      } else {
        setLoadError(err instanceof ApiError ? err.message : s.loadFailed)
      }
    } finally {
      const draft = readDraft()
      if (draft) {
        setAnswers(draft.answers)
        setTouched(new Set(draft.touched))
        setRestored(true)
      }
      setLoading(false)
    }
  }, [s.loadFailed])

  useEffect(() => {
    void load()
  }, [load])

  // The photo cannot be stored before the profile exists, so the answers wait
  // in the browser and the review screen saves everything in one go.
  useEffect(() => {
    if (loading || loadError) return
    const draft: Draft = { answers, touched: [...touched] }
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [answers, touched, loading, loadError])

  const photoPreview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  const logoPreview = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo])

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    }
  }, [photoPreview, logoPreview])

  const specialtyChips = useMemo(
    () => specialties.map(([value, en, ar]) => ({ value, label: lang === 'ar' ? ar : en })),
    [lang],
  )
  const serviceChips = useMemo(
    () => serviceOptions.map(([value, en, ar]) => ({ value, label: lang === 'ar' ? ar : en })),
    [lang],
  )
  const audienceChips = useMemo(
    () => audienceOptions.map(([value, en, ar]) => ({ value, label: lang === 'ar' ? ar : en })),
    [lang],
  )
  const strengthChips = useMemo(
    () => strengthOptions.map(([value, en, ar]) => ({ value, label: lang === 'ar' ? ar : en })),
    [lang],
  )
  const cityChips = useMemo(
    () => cityOptions.map(([value, en, ar]) => ({ value, label: lang === 'ar' ? ar : en })),
    [lang],
  )

  function patch(next: Partial<Answers>, detail?: DetailKey) {
    setAnswers((a) => ({ ...a, ...next }))
    if (detail) {
      setTouched((t) => {
        const copy = new Set(t)
        copy.add(detail)
        return copy
      })
    }
  }

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
  }

  const titles: Record<Step, { title: string; hint: string; section: string }> = {
    specialty: { title: s.qSpecialty, hint: s.qSpecialtyHint, section: s.sectionSpecialty },
    cases: { title: s.qCases, hint: s.qCasesHint, section: s.sectionSpecialty },
    strengths: { title: s.qStrengths, hint: s.qStrengthsHint, section: s.sectionSpecialty },
    services: { title: s.qServices, hint: s.qServicesHint, section: s.sectionSpecialty },
    idealPatient: {
      title: s.qIdealPatient,
      hint: s.qIdealPatientHint,
      section: s.sectionAudience,
    },
    questions: { title: s.qQuestions, hint: s.qQuestionsHint, section: s.sectionAudience },
    misconceptions: {
      title: s.qMisconceptions,
      hint: s.qMisconceptionsHint,
      section: s.sectionAudience,
    },
    offLimits: { title: s.qOffLimits, hint: s.qOffLimitsHint, section: s.sectionTone },
    tone: { title: s.qTone, hint: s.qToneHint, section: s.sectionTone },
    onCamera: { title: s.qOnCamera, hint: s.qOnCameraHint, section: s.sectionTone },
    admired: { title: s.qAdmired, hint: s.qAdmiredHint, section: s.sectionTone },
    clinic: { title: s.qClinic, hint: s.qClinicHint, section: s.sectionDetails },
    hours: { title: s.qHours, hint: s.qHoursHint, section: s.sectionDetails },
    prices: { title: s.qPrices, hint: s.qPricesHint, section: s.sectionDetails },
    booking: { title: s.qBooking, hint: s.qBookingHint, section: s.sectionDetails },
    credentials: {
      title: s.qCredentials,
      hint: s.qCredentialsHint,
      section: s.sectionDetails,
    },
    designs: { title: s.qDesigns, hint: s.qDesignsHint, section: s.sectionSetup },
    photo: { title: s.photo, hint: s.photoHint, section: s.sectionSetup },
  }

  const current = STEPS[Math.min(step, STEPS.length - 1)]
  const isReview = step >= STEPS.length
  const canNext =
    current === 'specialty'
      ? answers.specialty !== ''
      : current === 'clinic'
        ? answers.name.trim().length > 0
        : true

  function goNext() {
    setError(null)
    setStep((n) => Math.min(n + 1, STEPS.length))
  }
  function goBack() {
    setError(null)
    setStep((n) => Math.max(n - 1, 0))
  }
  function skip() {
    const cleared: Partial<Answers> = {}
    if (current === 'cases') cleared.cases_seen = ''
    if (current === 'strengths') cleared.strengths = []
    if (current === 'services') cleared.services = []
    if (current === 'idealPatient') {
      cleared.ideal_patient = ''
      cleared.audiences = []
    }
    if (current === 'questions') cleared.common_questions = ''
    if (current === 'misconceptions') cleared.misconceptions = ''
    if (current === 'offLimits') cleared.off_limits = ''
    if (current === 'tone') cleared.tone = ''
    if (current === 'onCamera') cleared.on_camera = ''
    if (current === 'admired') cleared.admired_doctors = ''
    if (current === 'hours') cleared.opening_hours = ''
    if (current === 'prices') cleared.prices = ''
    if (current === 'booking') cleared.booking_channels = ''
    if (current === 'credentials') cleared.credentials = ''
    if (current === 'photo') {
      setPhoto(null)
      setLogo(null)
    }
    setAnswers((a) => ({ ...a, ...cleared }))
    goNext()
  }

  function pickPhoto(f: File | null) {
    setError(null)
    if (!f) return
    if (!/\.jpe?g$/i.test(f.name)) return setError(s.badPhoto)
    if (f.size > MAX_PHOTO) return setError(s.bigPhoto)
    setPhoto(f)
  }
  function pickLogo(f: File | null) {
    setError(null)
    if (!f) return
    if (!/\.png$/i.test(f.name) || f.type !== 'image/png') return setError(s.badLogo)
    if (f.size > MAX_LOGO) return setError(s.bigLogo)
    setLogo(f)
  }

  function details(): PermanentDetails {
    const out: Record<string, string> = {}
    for (const key of DETAIL_KEYS) {
      if (!touched.has(key)) continue
      out[key] = String(answers[key] ?? '').trim()
    }
    return out as PermanentDetails
  }

  async function saveAll() {
    setError(null)
    if (!existing?.picture_url && !photo) return setError(s.needPhoto)
    const form = new FormData()
    form.append('doctor_name', answers.name.trim())
    form.append('doctor_specialization', answers.specialty)
    form.append('city', answers.city.trim())
    form.append('designs_per_month', String(answers.designs))
    // Not asked by these questions, so the stored values are carried over.
    form.append('language', existing?.language ?? 'EN')
    answers.services.forEach((v) => form.append('types_of_medical_procedures', labelFor(serviceOptions, v, lang)))
    answers.audiences.forEach((v) => form.append('audiences', labelFor(audienceOptions, v, lang)))
    answers.strengths.forEach((v) => form.append('strengths', labelFor(strengthOptions, v, lang)))
    if (photo) form.append('yourPicture', photo)
    if (logo) form.append('logo', logo)

    setBusy(true)
    setSave('saving')
    try {
      await saveProfile(form)
      const payload = details()
      if (Object.keys(payload).length > 0) {
        await savePermanentDetails(payload)
      }
      localStorage.removeItem(DRAFT_KEY)
      setSave('saved')
      navigate('/intake', { replace: true })
    } catch (err) {
      setSave('error')
      setError(err instanceof ApiError ? err.message : s.profileSaveFailed)
    } finally {
      setBusy(false)
    }
  }

  function valueOf(key: Step): string {
    switch (key) {
      case 'specialty': {
        const found = specialties.find(([v]) => v === answers.specialty)
        return found ? (lang === 'ar' ? found[2] : found[1]) : answers.specialty
      }
      case 'cases':
        return answers.cases_seen
      case 'strengths':
        return answers.strengths.map((v) => labelFor(strengthOptions, v, lang)).join(sep)
      case 'services':
        return answers.services.map((v) => labelFor(serviceOptions, v, lang)).join(sep)
      case 'idealPatient':
        return [answers.audiences.map((v) => labelFor(audienceOptions, v, lang)).join(sep), answers.ideal_patient]
          .filter(Boolean)
          .join(' — ')
      case 'questions':
        return answers.common_questions
      case 'misconceptions':
        return answers.misconceptions
      case 'offLimits':
        return answers.off_limits
      case 'tone':
        return answers.tone === 'formal_scientific'
          ? s.toneFormal
          : answers.tone === 'simple_friendly'
            ? s.toneSimple
            : ''
      case 'onCamera':
        return answers.on_camera === 'yes'
          ? s.cameraYes
          : answers.on_camera === 'sometimes'
            ? s.cameraSometimes
            : answers.on_camera === 'no'
              ? s.cameraNo
              : ''
      case 'admired':
        return answers.admired_doctors
      case 'clinic':
        return [answers.name, answers.city, answers.address].filter(Boolean).join(sep)
      case 'hours':
        return answers.opening_hours
      case 'prices':
        return answers.prices
      case 'booking':
        return answers.booking_channels
      case 'credentials':
        return answers.credentials
      case 'designs':
        return String(answers.designs)
      case 'photo':
        return photo ? photo.name : existing?.picture_url ? s.notAnswered : ''
      default:
        return ''
    }
  }

  if (loading) {
    return (
      <section className="page">
        <div className="stack">
          <div className="skeleton tall" />
          <div className="skeleton tall" />
        </div>
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="page">
        <div className="stack">
          <div className="error-box">{loadError}</div>
          <div>
            <button className="btn" onClick={() => void load()}>
              {s.retry}
            </button>
          </div>
        </div>
      </section>
    )
  }

  if (isReview) {
    return (
      <WizardShell
        total={STEPS.length + 1}
        index={STEPS.length}
        title={refresh ? s.refreshTitle : s.reviewTitle}
        hint={refresh ? s.refreshText : s.reviewText}
        save={save}
        onBack={goBack}
        onNext={() => void saveAll()}
        nextLabel={s.saveProfile}
        nextDisabled={busy}
      >
        <div className="review-list">
          {STEPS.map((key, index) => {
            const value = valueOf(key)
            return (
              <div className="review-row" key={key}>
                <span className="review-label">{titles[key].title}</span>
                <span className={value ? 'review-value' : 'review-value empty'}>
                  {value || s.notAnswered}
                </span>
                <button type="button" className="btn text tiny" onClick={() => setStep(index)}>
                  {s.edit}
                </button>
              </div>
            )
          })}
        </div>
        <FilePick
          label={s.photo}
          hint={s.photoHint}
          accept="image/jpeg"
          currentUrl={existing?.picture_url ?? null}
          previewUrl={photoPreview}
          round
          onFile={pickPhoto}
        />
        <FilePick
          label={s.logo}
          hint={s.logoHint}
          accept="image/png"
          currentUrl={existing?.logo_url ?? null}
          previewUrl={logoPreview}
          onFile={pickLogo}
        />
        {restored ? <div className="notice">{s.draftRestored}</div> : null}
        {error ? <div className="error-box">{error}</div> : null}
      </WizardShell>
    )
  }

  return (
    <WizardShell
      total={STEPS.length + 1}
      index={step}
      title={titles[current].title}
      hint={titles[current].hint}
      note={titles[current].section}
      onBack={step === 0 ? undefined : goBack}
      onNext={goNext}
      nextDisabled={!canNext}
      onSkip={current === 'clinic' || current === 'designs' ? undefined : skip}
      save={save === 'idle' ? undefined : save}
    >
      {current === 'specialty' ? (
        <Chips
          options={specialtyChips}
          selected={[answers.specialty]}
          label={s.qSpecialty}
          onToggle={(v) => patch({ specialty: v })}
        />
      ) : null}

      {current === 'cases' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={4}
          maxLength={2000}
          value={answers.cases_seen}
          placeholder={s.qCasesHint}
          onChange={(e) => patch({ cases_seen: e.target.value }, 'cases_seen')}
        />
      ) : null}

      {current === 'strengths' ? (
        <>
          <Chips
            options={strengthChips}
            selected={answers.strengths}
            label={s.qStrengths}
            onToggle={(v) => patch({ strengths: toggle(answers.strengths, v) })}
          />
          <AddChip
            placeholder={s.addOwn}
            onAdd={(v) => patch({ strengths: [...answers.strengths, v] })}
          />
        </>
      ) : null}

      {current === 'services' ? (
        <>
          <Chips
            options={serviceChips}
            selected={answers.services}
            label={s.qServices}
            onToggle={(v) => patch({ services: toggle(answers.services, v) })}
          />
          <AddChip
            placeholder={s.addOwn}
            onAdd={(v) => patch({ services: [...answers.services, v] })}
          />
        </>
      ) : null}

      {current === 'idealPatient' ? (
        <>
          <Chips
            options={audienceChips}
            selected={answers.audiences}
            label={s.qIdealPatient}
            onToggle={(v) => patch({ audiences: toggle(answers.audiences, v) })}
          />
          <textarea
            dir="auto"
            className="big-text"
            rows={3}
            maxLength={2000}
            value={answers.ideal_patient}
            placeholder={s.idealPatientPlaceholder}
            onChange={(e) => patch({ ideal_patient: e.target.value }, 'ideal_patient')}
          />
        </>
      ) : null}

      {current === 'questions' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={6}
          maxLength={4000}
          value={answers.common_questions}
          placeholder={s.qQuestionsHint}
          onChange={(e) => patch({ common_questions: e.target.value }, 'common_questions')}
        />
      ) : null}

      {current === 'misconceptions' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={5}
          maxLength={2000}
          value={answers.misconceptions}
          placeholder={s.qMisconceptionsHint}
          onChange={(e) => patch({ misconceptions: e.target.value }, 'misconceptions')}
        />
      ) : null}

      {current === 'offLimits' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={4}
          maxLength={2000}
          value={answers.off_limits}
          placeholder={s.qOffLimitsHint}
          onChange={(e) => patch({ off_limits: e.target.value }, 'off_limits')}
        />
      ) : null}

      {current === 'tone' ? (
        <div className="card-grid two">
          {[
            { value: 'formal_scientific', label: s.toneFormal, hint: s.toneFormalHint },
            { value: 'simple_friendly', label: s.toneSimple, hint: s.toneSimpleHint },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              className={answers.tone === option.value ? 'pick on' : 'pick'}
              aria-pressed={answers.tone === option.value}
              onClick={() => patch({ tone: option.value }, 'tone')}
            >
              <strong>{option.label}</strong>
              <span className="small">{option.hint}</span>
            </button>
          ))}
        </div>
      ) : null}

      {current === 'onCamera' ? (
        <div className="card-grid three">
          {[
            { value: 'yes', label: s.cameraYes },
            { value: 'sometimes', label: s.cameraSometimes },
            { value: 'no', label: s.cameraNo },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              className={answers.on_camera === option.value ? 'pick on' : 'pick'}
              aria-pressed={answers.on_camera === option.value}
              onClick={() => patch({ on_camera: option.value }, 'on_camera')}
            >
              <strong>{option.label}</strong>
            </button>
          ))}
        </div>
      ) : null}

      {current === 'admired' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={4}
          maxLength={2000}
          value={answers.admired_doctors}
          placeholder={s.qAdmiredHint}
          onChange={(e) => patch({ admired_doctors: e.target.value }, 'admired_doctors')}
        />
      ) : null}

      {current === 'clinic' ? (
        <div className="stack">
          <label className="field">
            <span className="field-label">{s.qName}</span>
            <input
              dir="auto"
              className="big-input"
              maxLength={200}
              value={answers.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">{s.qCity}</span>
            <input
              dir="auto"
              className="big-input"
              maxLength={200}
              value={answers.city}
              onChange={(e) => patch({ city: e.target.value })}
            />
          </label>
          <Chips
            options={cityChips}
            selected={[answers.city]}
            label={s.qCity}
            onToggle={(v) => patch({ city: answers.city === v ? '' : v })}
          />
          <label className="field">
            <span className="field-label">{s.qAddress}</span>
            <input
              dir="auto"
              className="big-input"
              maxLength={500}
              value={answers.address}
              placeholder={s.addressPlaceholder}
              onChange={(e) => patch({ address: e.target.value }, 'address')}
            />
          </label>
        </div>
      ) : null}

      {current === 'hours' ? (
        <input
          dir="auto"
          className="big-input"
          maxLength={500}
          value={answers.opening_hours}
          placeholder={s.hoursPlaceholder}
          onChange={(e) => patch({ opening_hours: e.target.value }, 'opening_hours')}
        />
      ) : null}

      {current === 'prices' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={3}
          maxLength={1000}
          value={answers.prices}
          placeholder={s.pricesPlaceholder}
          onChange={(e) => patch({ prices: e.target.value }, 'prices')}
        />
      ) : null}

      {current === 'booking' ? (
        <input
          dir="auto"
          className="big-input"
          maxLength={500}
          value={answers.booking_channels}
          placeholder={s.bookingPlaceholder}
          onChange={(e) => patch({ booking_channels: e.target.value }, 'booking_channels')}
        />
      ) : null}

      {current === 'credentials' ? (
        <textarea
          dir="auto"
          className="big-text"
          rows={5}
          maxLength={2000}
          value={answers.credentials}
          placeholder={s.qCredentialsHint}
          onChange={(e) => patch({ credentials: e.target.value }, 'credentials')}
        />
      ) : null}

      {current === 'designs' ? (
        <Chips
          options={Array.from({ length: 10 }, (_, n) => ({
            value: String(n + 1),
            label: String(n + 1),
          }))}
          selected={[String(answers.designs)]}
          label={s.qDesigns}
          onToggle={(v) => patch({ designs: Number(v) })}
        />
      ) : null}

      {current === 'photo' ? (
        <FilePick
          label={s.photo}
          hint={s.photoHint}
          accept="image/jpeg"
          currentUrl={existing?.picture_url ?? null}
          previewUrl={photoPreview}
          round
          onFile={pickPhoto}
        />
      ) : null}

      {error ? <div className="error-box">{error}</div> : null}
      {restored && step === 0 ? <div className="notice">{s.draftRestored}</div> : null}
    </WizardShell>
  )
}
