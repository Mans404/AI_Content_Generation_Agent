import { companiesRequest } from './client'

export interface ProfileRead {
  doctor_name: string
  city: string | null
  doctor_specialization: string
  language: 'AR' | 'EN'
  designs_per_month: number
  audiences: string[]
  types_of_medical_procedures: string[]
  strengths: string[]
  picture_url: string | null
  logo_url: string | null
  // The permanent answers, and whether they are old enough to be asked again.
  cases_seen: string | null
  ideal_patient: string | null
  common_questions: string | null
  misconceptions: string | null
  off_limits: string | null
  tone: string | null
  on_camera: string | null
  admired_doctors: string | null
  address: string | null
  opening_hours: string | null
  prices: string | null
  booking_channels: string | null
  credentials: string | null
  permanent_answered_at: string | null
  permanent_due: boolean
}

// Free, read-only.
export function getProfile(): Promise<ProfileRead> {
  return companiesRequest<ProfileRead>('/')
}

// Free. The backend replaces the whole profile with what is sent.
export function saveProfile(form: FormData): Promise<unknown> {
  return companiesRequest('/', { method: 'POST', body: form })
}

export interface PermanentDetails {
  cases_seen?: string
  ideal_patient?: string
  common_questions?: string
  misconceptions?: string
  off_limits?: string
  tone?: 'formal_scientific' | 'simple_friendly' | ''
  on_camera?: 'yes' | 'no' | 'sometimes' | ''
  admired_doctors?: string
  address?: string
  opening_hours?: string
  prices?: string
  booking_channels?: string
  credentials?: string
}

// Free. Sends only the questions that were touched, so an answer left alone
// keeps what is stored. Every save stamps permanent_answered_at.
export function savePermanentDetails(
  details: PermanentDetails,
): Promise<PermanentDetails & { permanent_answered_at: string | null }> {
  return companiesRequest('/details', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  })
}

export interface GeneratedIdea {
  idea: string
  post_type?: string | null
}

export interface MonthlyOverview {
  month_start: string
  topics_saved: boolean
  doctor_offers: string[]
  advice_and_matters_that_most_people_find_confusing: string[]
  occasions: string[] | null
  offers_valid_until: string | null
  repeated_cases: string | null
  standout_case: string | null
  focus_service: string | null
  new_offers: string | null
  seasonal_angle: string | null
  social_questions: string | null
  guidance_changes: string | null
  last_month_feedback: string | null
  story_to_tell: string | null
  ideas_generated: boolean
  ideas: GeneratedIdea[]
}

// Free, read-only. No month = this month; "YYYY-MM" reads another month.
export function getMonthlyOverview(month?: string): Promise<MonthlyOverview> {
  const q = month ? `?month=${encodeURIComponent(month)}` : ''
  return companiesRequest<MonthlyOverview>(`/monthly-ideas${q}`)
}

// Free. Replaces this month's two lists. No images or captions are created.
export function saveMonthlyIdeas(offers: string[], advice: string[]): Promise<unknown> {
  return companiesRequest('/monthly-ideas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      doctor_offers: offers,
      advice_and_matters_that_most_people_find_confusing: advice,
    }),
  })
}
