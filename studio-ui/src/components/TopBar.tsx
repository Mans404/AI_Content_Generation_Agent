import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import BrandMark from './BrandMark'
import { useLang } from '../i18n/LangContext'
import { dashboardStrings } from '../i18n/dashboardStrings'

export default function TopBar() {
  const { lang, t, toggle } = useLang()
  const { logout } = useAuth() // assumes AuthContext exposes logout()
  const d = dashboardStrings[lang]
  const items: Array<[string, string]> = [
    ['/', d.navHome],
    ['/plans', d.navPlans],
    ['/designs', d.navDesigns],
    ['/profile', d.navProfile],
  ]
  return (
    <header className="topbar">
      <BrandMark />
      <nav className="topbar-nav" aria-label="Main">
        {items.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
            {label}
          </NavLink>
        ))}
      </nav>
      <button className="btn text" type="button" onClick={toggle}>{t('switchLang')}</button>
      <button className="btn text" type="button" onClick={() => void logout()}>{d.signOut}</button>
    </header>
  )
}
