import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProfile } from '../api/profile'
import { useLang } from '../i18n/LangContext'
import { intakeStrings } from '../i18n/intakeStrings'

// The six-month re-ask. It reads the profile itself so any page can drop it in.
export default function RefreshBanner() {
  const { lang } = useLang()
  const s = intakeStrings[lang]
  const [due, setDue] = useState(false)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let alive = true
    getProfile()
      .then((profile) => {
        if (alive) setDue(profile.permanent_due)
      })
      .catch(() => {
        // A missing profile is the setup screen's business, not the banner's.
      })
    return () => {
      alive = false
    }
  }, [])

  if (!due || hidden) return null

  return (
    <div className="notice banner">
      <div>
        <strong>{s.bannerTitle}</strong>
        <p className="small">{s.bannerText}</p>
      </div>
      <div className="row">
        <Link className="btn primary" to="/start?refresh=1">
          {s.bannerAction}
        </Link>
        <button type="button" className="btn text" onClick={() => setHidden(true)}>
          {s.bannerLater}
        </button>
      </div>
    </div>
  )
}
