import { clearToken, getToken } from '../auth/token'

// The dev server forwards these paths to your backend (see vite.config.ts).
const COMPANIES = '/api/v1/companies'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const ar = () => localStorage.getItem('studio_lang') === 'ar'

export const UNAUTHORIZED_EVENT = 'studio:unauthorized'

function describe(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : JSON.stringify(d)))
        .join('; ')
    }
    if (detail && typeof detail === 'object') {
      const o = detail as { code?: unknown; detail?: unknown }
      const inner = typeof o.detail === 'string' ? o.detail : JSON.stringify(o.detail ?? detail)
      return o.code ? `${String(o.code)}: ${inner}` : inner
    }
  }
  return fallback
}

async function send<T>(url: string, init: RequestInit, auth: boolean): Promise<T> {
  const headers = new Headers(init.headers)
  if (auth) {
    const token = getToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  let res: Response
  try {
    res = await fetch(url, { ...init, headers })
  } catch {
    throw new ApiError(0, ar() ? 'مش قادر أوصل للسيرفر دلوقتي. اتأكد إن الباك اند شغال.' : 'We cannot reach the service right now. Is the backend running?')
  }
  if (res.status === 401 && auth) {
    clearToken()
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
  }
  const text = await res.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }
  if (!res.ok) {
    if (res.status === 429) throw new ApiError(429, ar() ? 'طلبات كتير في وقت قصير. استنى شوية وجرب تاني.' : 'Too many requests. Wait a moment and try again.')
    if (res.status >= 500 && !(body && typeof body === 'object' && 'detail' in body))
      throw new ApiError(res.status, ar() ? 'حصلت مشكلة في السيرفر. جرب تاني بعد دقيقة.' : 'Something went wrong on the server. Try again in a minute.')
    throw new ApiError(res.status, describe(body, `HTTP ${res.status}`))
  }
  return body as T
}

export function companiesRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return send<T>(`${COMPANIES}${path}`, init, true)
}

export function authRequest<T>(path: string, init: RequestInit): Promise<T> {
  return send<T>(path, init, false)
}
