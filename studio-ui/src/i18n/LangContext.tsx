import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { strings } from './strings'
import type { Lang, StringKey } from './strings'

const KEY = 'studio_lang'

interface LangValue {
  lang: Lang
  t: (key: StringKey) => string
  toggle: () => void
}

const Ctx = createContext<LangValue | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'))

  // English reads left to right, Arabic right to left. Layout uses logical CSS, so it flips by itself.
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem(KEY, lang)
  }, [lang])

  const value: LangValue = {
    lang,
    t: (key) => strings[lang][key],
    toggle: () => setLang((l) => (l === 'en' ? 'ar' : 'en')),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLang(): LangValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useLang must be used inside LangProvider')
  return v
}
