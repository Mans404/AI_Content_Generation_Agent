import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import RequireAuth from './auth/RequireAuth'
import AppLayout from './components/AppLayout'
import { LangProvider } from './i18n/LangContext'
import DashboardPage from './pages/DashboardPage'
import DesignsPage from './pages/DesignsPage'
import IntakeMonthPage from './pages/IntakeMonthPage'
import IntakeProfilePage from './pages/IntakeProfilePage'
import LoginPage from './pages/LoginPage'
import PlanPage from './pages/PlanPage'
import PlanDetailPage from './pages/PlanDetailPage'
import PlansPage from './pages/PlansPage'
import ProfileEditPage from './pages/ProfileEditPage'
import ProfilePage from './pages/ProfilePage'
import TopicsPage from './pages/TopicsPage'

export default function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            {/* Wizards: own shell, no top bar, still need a session. */}
            <Route element={<RequireAuth />}>
              <Route path="/start" element={<IntakeProfilePage />} />
              <Route path="/intake" element={<IntakeMonthPage />} />
            </Route>

            {/* Everything else: top bar + dashboard chrome. */}
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/edit" element={<ProfileEditPage />} />
              <Route path="/topics" element={<TopicsPage />} />
              <Route path="/plans" element={<PlansPage />} />
              <Route path="/plans/new" element={<PlanPage />} />
              <Route path="/plans/:runId" element={<PlanDetailPage />} />
              <Route path="/designs" element={<DesignsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LangProvider>
  )
}
