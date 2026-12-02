import { companiesRequest } from './client'

export interface ProfileRead {
  doctor_name: string
  doctor_specialization: string
  language: 'AR' | 'EN'
  designs_per_month: number
  audiences: string[]
  types_of_medical_procedures: string[]
  strengths: string[]
  picture_url: string | null
  logo_url: string | null
}

// Free, read-only.
export function getProfile(): Promise<ProfileRead> {
  return companiesRequest<ProfileRead>('/')
}

// Free. The backend replaces the whole profile with what is sent.
export function saveProfile(form: FormData): Promise<unknown> {
  return companiesRequest('/', { method: 'POST', body: form })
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
  ideas_generated: boolean
  ideas: GeneratedIdea[]
}

// Free, read-only.
export function getMonthlyOverview(): Promise<MonthlyOverview> {
  return companiesRequest<MonthlyOverview>('/monthly-ideas')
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
