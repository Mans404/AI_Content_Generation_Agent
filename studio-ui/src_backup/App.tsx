import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import RequireAuth from './auth/RequireAuth'
import Layout from './components/Layout'
import { LangProvider } from './i18n/LangContext'
import DesignsPage from './pages/DesignsPage'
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
            <Route element={<RequireAuth />}>
              <Route element={<Layout />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/profile/edit" element={<ProfileEditPage />} />
                <Route path="/topics" element={<TopicsPage />} />
                <Route path="/plans/new" element={<PlanPage />} />
                <Route path="/plans" element={<PlansPage />} />
                <Route path="/plans/:runId" element={<PlanDetailPage />} />
                <Route path="/designs" element={<DesignsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/profile" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LangProvider>
  )
}
