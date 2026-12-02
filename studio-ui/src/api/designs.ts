import { companiesRequest } from './client'

export interface DesignItem {
  generation_id: string
  image_url: string
  prompt_index: number
  idea: string | null
  caption: string | null
  approved: boolean
  created_at: string
}

export interface DesignList {
  total: number
  items: DesignItem[]
}

// FREE, read-only. Needs the "design gallery" backend patch from step 6.
export function listDesigns(limit: number, offset: number): Promise<DesignList> {
  return companiesRequest(`/design-images?limit=${limit}&offset=${offset}`)
}
