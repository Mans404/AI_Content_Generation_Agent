import { brand } from '../brand'
import { useLang } from '../i18n/LangContext'

export default function BrandMark() {
  const { t } = useLang()
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true" />
      <span>{brand.name}</span>
      <small>{t('tagline')}</small>
    </div>
  )
}
