import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'ar'
interface Ctx {
  lang: Lang; dir: 'ltr' | 'rtl'; setLang: (l: Lang) => void
  /** Inline bilingual string: tr('Call next', 'نداء التالي') */
  tr: (en: string, ar: string) => string
  /** Pick a localized field from an API object, e.g. pick(svc,'name') -> name_ar when Arabic. */
  pick: (o: any, key: string) => string
  num: (n: number | string) => string
  time: (iso: string | null | undefined) => string
}
const I18n = createContext<Ctx>(null as unknown as Ctx)
export const useI18n = () => useContext(I18n)

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export function I18nProvider({ children, forced }: { children: ReactNode; forced?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => {
    if (forced) return forced
    try { return (localStorage.getItem('fci.lang') as Lang) || 'en' } catch { return 'en' }
  })
  useEffect(() => { if (forced) setLangState(forced) }, [forced])
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
  }, [lang, dir])
  const setLang = useCallback((l: Lang) => { setLangState(l); try { localStorage.setItem('fci.lang', l) } catch { /* ignore */ } }, [])
  const tr = useCallback((en: string, ar: string) => (lang === 'ar' ? ar : en), [lang])
  const pick = useCallback((o: any, key: string) => (lang === 'ar' && o?.[key + '_ar']) || o?.[key] || '', [lang])
  const num = useCallback((n: number | string) => (lang === 'ar' ? String(n).replace(/\d/g, d => AR_DIGITS[+d]) : String(n)), [lang])
  const time = useCallback((iso?: string | null) => {
    if (!iso) return '—'
    const d = new Date(iso)
    return d.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
  }, [lang])
  return <I18n.Provider value={{ lang, dir, setLang, tr, pick, num, time }}>{children}</I18n.Provider>
}
