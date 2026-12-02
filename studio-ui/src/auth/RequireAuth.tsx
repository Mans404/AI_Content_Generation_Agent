import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function RequireAuth() {
  const { signedIn } = useAuth()
  return signedIn ? <Outlet /> : <Navigate to="/login" replace />
}
