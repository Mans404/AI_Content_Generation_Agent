import { companiesRequest } from './client'

export interface Budget {
  cap: number
  used: number
  reserved: number
  available: number
  month: string
}

export interface PreviewResponse {
  valid: boolean
  errors: Array<Array<number | string | null>>
  planned_posts: number
  planned_images: number
  times_utc: string[]
  budget: Budget | null
}

export interface RunCreated {
  run_id: string
  status: string
  created: boolean
  planned_posts: number
  planned_images: number
}

export interface RunSummary {
  run_id: string
  status: string
  stage: string
  planned_posts: number
  planned_images: number
  last_error: string | null
  created_at: string | null
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

// FREE: validates only, writes nothing, spends nothing.
export function dryRun(times: string[]): Promise<PreviewResponse> {
  return companiesRequest('/autopilot/runs/dry-run', json({ scheduled_for: times }))
}

// PAID: starts the run, the worker then creates the images. Only call after the user confirmed.
export function createRun(times: string[], idempotencyKey: string): Promise<RunCreated> {
  return companiesRequest('/autopilot/runs', json({ scheduled_for: times, idempotency_key: idempotencyKey }))
}

// FREE, read-only.
export function listRuns(limit = 30): Promise<RunSummary[]> {
  return companiesRequest(`/autopilot/runs?limit=${limit}`)
}

export interface PostStatus {
  position: number
  scheduled_for: string
  image_state: string
  post_state: string
  error: string | null
  generation_id: string | null
  schedule_id: string | null
  review_status: string | null
  image_url: string | null
  caption: string | null
}

export interface RunBudget extends Budget {
  regens?: number
  regen_cap?: number
}

export interface RunDetail extends RunSummary {
  posts: PostStatus[]
  budget: RunBudget
}

const post = (): RequestInit => ({ method: 'POST' })

// FREE, read-only.
export function getRun(runId: string): Promise<RunDetail> {
  return companiesRequest(`/autopilot/runs/${runId}`)
}

// FREE. Gives reserved credits back.
export function cancelRun(runId: string): Promise<RunDetail> {
  return companiesRequest(`/autopilot/runs/${runId}/cancel`, post())
}

// Continues a run that needs attention. Only after the user confirmed.
export function resumeRun(runId: string): Promise<RunDetail> {
  return companiesRequest(`/autopilot/runs/${runId}/resume`, post())
}

// FREE. Moves an expired post to a new future time (goes to Telegram review, never published directly).
export function reschedulePost(runId: string, position: number, time: string): Promise<PostStatus> {
  return companiesRequest(`/autopilot/runs/${runId}/posts/${position}/reschedule`, json({ scheduled_for: time }))
}

// PAID: one new image (1 per image, 10 per month). Only after the user confirmed.
export function regenerateImage(generationId: string, feedback: string): Promise<unknown> {
  return companiesRequest(`/design-images/${generationId}/regenerate`, json(feedback.trim() ? { feedback: feedback.trim() } : {}))
}
