import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { UNAUTHORIZED_EVENT } from '../api/client'
import { login as apiLogin } from '../api/auth'
import { clearToken, getToken, setToken } from './token'

interface AuthValue {
  signedIn: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const Ctx = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(getToken() !== null)

  useEffect(() => {
    const onUnauthorized = () => setSignedIn(false)
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const value: AuthValue = {
    signedIn,
    async login(username, password) {
      const res = await apiLogin(username, password)
      setToken(res.access_token)
      setSignedIn(true)
    },
    logout() {
      clearToken()
      setSignedIn(false)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
