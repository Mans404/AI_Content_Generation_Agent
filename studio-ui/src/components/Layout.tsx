import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useLang } from '../i18n/LangContext'
import BrandMark from './BrandMark'

export default function Layout() {
  const { logout } = useAuth()
  const { t, toggle } = useLang()
  return (
    <div className="app">
      <aside className="sidebar">
        <BrandMark />
        <nav className="nav">
          <NavLink to="/profile">{t('navProfile')}</NavLink>
          <NavLink to="/intake">{t('navIntake')}</NavLink>
          <NavLink to="/topics">{t('navTopics')}</NavLink>
          <NavLink to="/plans/new">{t('navPlan')}</NavLink>
          <NavLink to="/plans" end>{t('navPlans')}</NavLink>
          <NavLink to="/designs">{t('navDesigns')}</NavLink>
        </nav>
        <div className="side-foot">
          <button className="btn text" onClick={toggle}>{t('switchLang')}</button>
          <button className="btn text" onClick={logout}>{t('signOut')}</button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
