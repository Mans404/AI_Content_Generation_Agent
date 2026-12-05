import { authRequest } from './client'

interface TokenResponse {
  access_token: string
  token_type: string
}

// The backend login takes form data (not JSON).
export function login(username: string, password: string): Promise<TokenResponse> {
  const body = new URLSearchParams({ username, password })
  return authRequest<TokenResponse>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
}
