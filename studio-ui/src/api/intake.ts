import { companiesRequest } from './client'

export interface OccasionSuggestion {
  date: string
  name: string
  name_ar: string | null
  value: string
}

export interface OccasionsResponse {
  month_start: string
  occasions: OccasionSuggestion[]
}

// Free, read-only: the Egyptian occasions of one month (default: this month).
export function getOccasions(month?: string): Promise<OccasionsResponse> {
  const q = month ? `?month=${encodeURIComponent(month)}` : ''
  return companiesRequest<OccasionsResponse>(`/occasions${q}`)
}

export interface MonthlyIntake {
  month_start: string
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
}

// The nine monthly questions, plus the two standing answers that ride along.
export interface MonthlyIntakePayload {
  occasions: string[] | null
  offers_valid_until: string | null
  repeated_cases: string
  standout_case: string
  focus_service: string
  new_offers: string
  seasonal_angle: string
  social_questions: string
  guidance_changes: string
  last_month_feedback: string
  story_to_tell: string
}

// Free. Writes only the keys it is given; anything left out keeps its value.
export function saveMonthlyIntake(payload: MonthlyIntakePayload): Promise<MonthlyIntake> {
  return companiesRequest<MonthlyIntake>('/monthly-ideas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export interface PlannedIdea {
  idea: string
  post_type: string
}

export interface StartPlanningResponse {
  month_start: string
  agent_output: { ideas: string[]; post_types: string[] }
  novelty_note: string | null
}

// PAID: this one LLM call writes the plan. Only from the summary button.
export function startPlanning(): Promise<StartPlanningResponse> {
  return companiesRequest<StartPlanningResponse>('/start_planning', { method: 'POST' })
}
