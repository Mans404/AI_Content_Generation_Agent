import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import TopBar from './TopBar'

// Wrap every signed-in route except the two wizards (they use WizardShell, no bar).
export default function AppLayout() {
  const { signedIn } = useAuth()
  if (!signedIn) return <Navigate to="/login" replace />
  return (
    <>
      <TopBar />
      <main className="app-main"><Outlet /></main>
    </>
  )
}
