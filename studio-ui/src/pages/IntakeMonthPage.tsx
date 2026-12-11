import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getOccasions, saveMonthlyIntake, startPlanning } from '../api/intake'
import type { MonthlyIntakePayload, OccasionSuggestion } from '../api/intake'
import { getMonthlyOverview, getProfile } from '../api/profile'
import type { MonthlyOverview, ProfileRead } from '../api/profile'
import AddChip from '../components/AddChip'
import Chips from '../components/Chips'
import ConfirmDialog from '../components/ConfirmDialog'
import RefreshBanner from '../components/RefreshBanner'
import WizardShell from '../components/WizardShell'
import type { SaveState } from '../components/WizardShell'
import { useLang } from '../i18n/LangContext'
import { intakeStrings, serviceOptions } from '../i18n/intakeStrings'

const SAVE_DELAY = 900

const STEPS = [
  'repeated_cases',
  'standout_case',
  'focus_service',
  'new_offers',
  'seasonal_angle',
  'social_questions',
  'guidance_changes',
  'last_month_feedback',
  'story_to_tell',
] as const
type StepKey = (typeof STEPS)[number]

function previousMonth(): string {
  const now = new Date()
  const date = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export default function IntakeMonthPage() {
  const { lang } = useLang()
  const s = intakeStrings[lang]
  const navigate = useNavigate()
  const sep = lang === 'ar' ? '، ' : ', '

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [noProfile, setNoProfile] = useState(false)
  const [profile, setProfile] = useState<ProfileRead | null>(null)

  const [answers, setAnswers] = useState<Record<StepKey, string>>({
    repeated_cases: '',
    standout_case: '',
    focus_service: '',
    new_offers: '',
    seasonal_angle: '',
    social_questions: '',
    guidance_changes: '',
    last_month_feedback: '',
    story_to_tell: '',
  })
  const [occasions, setOccasions] = useState<string[] | null>(null)
  const [occOptions, setOccOptions] = useState<OccasionSuggestion[]>([])
  const [validUntil, setValidUntil] = useState('')
  const [last, setLast] = useState<MonthlyOverview | null>(null)
  const [hasLastMonth, setHasLastMonth] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const [step, setStep] = useState(0)
  const [ready, setReady] = useState(false)
  const [save, setSave] = useState<SaveState>('idle')
  const [planning, setPlanning] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [askPlan, setAskPlan] = useState(false)
  const busyRef = useRef(false)
  const timer = useRef<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setNoProfile(false)
    setReady(false)
    try {
      const me = await getProfile()
      setProfile(me)
      const [current, prev, occ] = await Promise.all([
        getMonthlyOverview(),
        getMonthlyOverview(previousMonth()),
        getOccasions(),
      ])
      setOccOptions(occ.occasions)
      setHasLastMonth(prev.topics_saved)
      setLast(prev.topics_saved ? prev : null)

      // This month's nine questions are always asked fresh. What carries over
      // is the standing part: the occasions the doctor picked and the offer date.
      const fromLastMonth = !current.topics_saved && prev.topics_saved
      setOccasions(current.occasions ?? (fromLastMonth ? prev.occasions : null))
      setValidUntil(current.offers_valid_until ?? '')
      setAnswers({
        repeated_cases: current.repeated_cases ?? '',
        standout_case: current.standout_case ?? '',
        focus_service: current.focus_service ?? '',
        new_offers: current.new_offers ?? '',
        seasonal_angle: current.seasonal_angle ?? '',
        social_questions: current.social_questions ?? '',
        guidance_changes: current.guidance_changes ?? '',
        last_month_feedback: current.last_month_feedback ?? '',
        story_to_tell: current.story_to_tell ?? '',
      })
      setNote(current.topics_saved ? s.resumed : fromLastMonth ? s.prefilled : null)
      setReady(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNoProfile(true)
      else setLoadError(err instanceof ApiError ? err.message : s.loadFailed)
    } finally {
      setLoading(false)
    }
  }, [s.loadFailed, s.prefilled, s.resumed])

  useEffect(() => {
    void load()
  }, [load])

  const payload = useMemo<MonthlyIntakePayload>(
    () => ({
      occasions,
      offers_valid_until: validUntil || null,
      ...answers,
    }),
    [answers, occasions, validUntil],
  )
  const latest = useRef(payload)
  latest.current = payload

  const push = useCallback(async (p: MonthlyIntakePayload) => {
    setSave('saving')
    try {
      await saveMonthlyIntake(p)
      setSave('saved')
    } catch {
      setSave('error')
    }
  }, [])

  // Autosave: he can close the tab and come back to the same answers.
  useEffect(() => {
    if (!ready) return
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void push(latest.current)
    }, SAVE_DELAY)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [payload, ready, push])

  const steps = useMemo<StepKey[]>(() => {
    const list: StepKey[] = []
    for (const key of STEPS) {
      if (key === 'last_month_feedback' && !hasLastMonth) continue
      list.push(key)
    }
    return list
  }, [hasLastMonth])

  const titles: Record<StepKey, { title: string; hint: string }> = {
    repeated_cases: { title: s.qRepeated, hint: s.qRepeatedHint },
    standout_case: { title: s.qStandout, hint: s.qStandoutHint },
    focus_service: { title: s.qFocus, hint: s.qFocusHint },
    new_offers: { title: s.qNewOffers, hint: s.qNewOffersHint },
    seasonal_angle: { title: s.qSeasonal, hint: s.qSeasonalHint },
    social_questions: { title: s.qSocial, hint: s.qSocialHint },
    guidance_changes: { title: s.qGuidance, hint: s.qGuidanceHint },
    last_month_feedback: { title: s.qFeedback, hint: s.qFeedbackHint },
    story_to_tell: { title: s.qStory, hint: s.qStoryHint },
  }

  const isSummary = step >= steps.length
  const current = steps[Math.min(step, steps.length - 1)]

  const serviceChips = useMemo(
    () =>
      (profile?.types_of_medical_procedures ?? []).map((v) => {
        const found = serviceOptions.find(([, en, ar]) => en === v || ar === v)
        return { value: found ? (lang === 'ar' ? found[2] : found[1]) : v, label: found ? (lang === 'ar' ? found[2] : found[1]) : v }
      }),
    [profile, lang],
  )

  const allOccasions = useMemo(() => occOptions.map((o) => o.value), [occOptions])
  const chosenOccasions = occasions ?? allOccasions
  const occasionLabel = (value: string): string => {
    const found = occOptions.find((o) => o.value === value)
    if (!found) return value
    const name = lang === 'ar' ? (found.name_ar ?? found.name) : found.name
    const day = new Date(`${found.date}T00:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
      day: 'numeric',
      month: 'long',
    })
    return `${day} · ${name}`
  }

  function setText(key: StepKey, value: string) {
    setAnswers((a) => ({ ...a, [key]: value }))
  }

  function goNext() {
    setPlanError(null)
    setStep((n) => Math.min(n + 1, steps.length))
  }
  function goBack() {
    setPlanError(null)
    setStep((n) => Math.max(n - 1, 0))
  }
  function skip() {
    setText(current, '')
    goNext()
  }

  function toggleOccasion(value: string) {
    const list = chosenOccasions
    setOccasions(list.includes(value) ? list.filter((v) => v !== value) : [...list, value])
  }

  async function plan() {
    if (busyRef.current) return
    busyRef.current = true
    setPlanning(true)
    setPlanError(null)
    try {
      await saveMonthlyIntake(latest.current)
      await startPlanning()
      navigate('/topics')
    } catch (err) {
      setPlanError(err instanceof ApiError ? err.message : s.planFailed)
    } finally {
      setPlanning(false)
      busyRef.current = false
    }
  }

  const lastValue = (key: StepKey): string => {
    if (!last) return ''
    const value = last[key]
    return typeof value === 'string' ? value : ''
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

  if (noProfile) {
    return (
      <section className="page">
        <div className="stack">
          <h1>{s.noProfileTitle}</h1>
          <p className="muted">{s.noProfileText}</p>
          <div>
            <button className="btn primary" onClick={() => navigate('/start')}>
              {s.goSetup}
            </button>
          </div>
        </div>
      </section>
    )
  }

  const banner = profile?.permanent_due ? <RefreshBanner /> : null

  if (isSummary) {
    const rows: Array<{ key: string; label: string; value: string; index: number }> = steps.map(
      (key) => ({
        key,
        label: titles[key].title,
        value:
          key === 'seasonal_angle'
            ? [answers.seasonal_angle, chosenOccasions.map(occasionLabel).join(sep)]
                .filter(Boolean)
                .join(' — ')
            : answers[key],
        index: steps.indexOf(key),
      }),
    )
    rows.push({
      key: 'valid',
      label: s.validUntil,
      value: validUntil,
      index: steps.indexOf('new_offers'),
    })
    return (
      <WizardShell
        total={steps.length + 1}
        index={steps.length}
        title={s.summaryTitle}
        hint={s.summaryText}
        save={save}
        onBack={goBack}
        footer={
          <div className="wizard-foot">
            <button type="button" className="btn" onClick={goBack}>
              {s.back}
            </button>
            <div className="row">
              <span className="small muted">{s.free}</span>
              <button
                type="button"
                className="btn primary"
                onClick={() => setAskPlan(true)}
                disabled={planning}
              >
                {planning ? s.planning : s.plan}
              </button>
            </div>
          </div>
        }
      >
        {banner}
        <div className="review-list">
          {rows.map((row) => (
            <div className="review-row" key={row.key}>
              <span className="review-label">{row.label}</span>
              <span className={row.value ? 'review-value' : 'review-value empty'}>
                {row.value || s.notAnswered}
              </span>
              <button
                type="button"
                className="btn text tiny"
                onClick={() => setStep(row.index < 0 ? 0 : row.index)}
              >
                {s.edit}
              </button>
            </div>
          ))}
        </div>
        {note ? <div className="notice">{note}</div> : null}
        {planning ? <div className="notice plan-wait">{s.planning}</div> : null}
        {planError ? <div className="error-box">{planError}</div> : null}
        {askPlan ? (
          <ConfirmDialog
            title={s.planConfirmTitle}
            confirmText={s.planConfirmYes}
            busy={planning}
            onConfirm={() => {
              setAskPlan(false)
              void plan()
            }}
            onCancel={() => setAskPlan(false)}
          >
            <p>{s.planConfirmText}</p>
          </ConfirmDialog>
        ) : null}
      </WizardShell>
    )
  }

  return (
    <WizardShell
      total={steps.length + 1}
      index={step}
      title={titles[current].title}
      hint={titles[current].hint}
      note={note}
      save={save}
      onBack={step === 0 ? undefined : goBack}
      onNext={goNext}
      onSkip={skip}
      skipLabel={s.skipMonth}
    >
      {step === 0 ? banner : null}

      <textarea
        dir="auto"
        className="big-text"
        rows={
          current === 'repeated_cases' || current === 'social_questions'
            ? 6
            : current === 'seasonal_angle'
              ? 3
              : 4
        }
        maxLength={4000}
        value={answers[current]}
        placeholder={titles[current].hint}
        onChange={(e) => setText(current, e.target.value)}
      />

      {lastValue(current) ? (
        <p className="small muted">
          {s.lastMonth} {lastValue(current)}
        </p>
      ) : null}

      {current === 'focus_service' ? (
        serviceChips.length ? (
          <Chips
            options={serviceChips}
            selected={[answers.focus_service]}
            label={s.qFocus}
            onToggle={(v) => setText('focus_service', answers.focus_service === v ? '' : v)}
          />
        ) : null
      ) : null}

      {current === 'new_offers' ? (
        <label className="field">
          <span className="field-label">{s.validUntil}</span>
          <input
            type="date"
            className="big-input"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </label>
      ) : null}

      {current === 'seasonal_angle' ? (
        <>
          {occOptions.length ? (
            <>
              <span className="field-label">{s.qOccasions}</span>
              <p className="small muted">{s.qOccasionsHint}</p>
              <Chips
                options={occOptions.map((o) => ({ value: o.value, label: occasionLabel(o.value) }))}
                selected={chosenOccasions}
                label={s.qOccasions}
                onToggle={toggleOccasion}
              />
              <AddChip placeholder={s.occasionAdd} onAdd={(v) => setOccasions([...chosenOccasions, v])} />
              {chosenOccasions.length === 0 ? (
                <div className="row">
                  <button type="button" className="btn" onClick={() => setOccasions([])}>
                    {s.occasionsNone}
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="notice">{s.occasionsSkipped}</div>
          )}
        </>
      ) : null}

      {save === 'error' ? (
        <button type="button" className="btn text tiny" onClick={() => void push(latest.current)}>
          {s.retry}
        </button>
      ) : null}
    </WizardShell>
  )
}
