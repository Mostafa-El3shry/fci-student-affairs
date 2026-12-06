import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Icon, IconButton, LiveIndicator } from './ui'
import { useAuth } from '../lib/auth'
import { useI18n } from '../i18n'
import type * as L from 'lucide-react'

export interface NavItem { to: string; icon: keyof typeof L; en: string; ar: string }

export function LangToggle() {
  const { lang, setLang } = useI18n()
  return <button className="chip" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label="Switch language"><Icon name="Languages" className="i16" />{lang === 'en' ? 'العربية' : 'English'}</button>
}

export function Brand({ small }: { small?: boolean }) {
  const { tr } = useI18n()
  return <div className="row" style={{ gap: 10 }}><span className="logo"><Icon name="GraduationCap" /></span>
    {!small && <span className="col brand-t" style={{ gap: 0 }}><span className="b t16">{tr('FCI Student Affairs', 'شئون طلاب الحاسبات والمعلومات')}</span><span className="sec t12">{tr('Faculty of Computers & Information', 'كلية الحاسبات والمعلومات')}</span></span>}</div>
}

const ROLE_LABEL = { STUDENT: ['STUDENT', 'طالب'], OFFICER: ['AFFAIRS OFFICER', 'موظف شئون الطلاب'], MANAGER: ['AFFAIRS MANAGER', 'مدير شئون الطلاب'], ADMIN: ['ADMIN', 'مدير النظام'] } as const

export function StaffShell({ nav, title, children, live, notifDot, onBell, bellPanel, scope }: {
  nav: NavItem[]; title: string; children: ReactNode; live?: { connected: boolean; updatedAt: Date | null }; notifDot?: boolean
  onBell?: () => void; bellPanel?: (close: () => void) => ReactNode; scope?: string
}) {
  const { user, logout } = useAuth(); const { lang, tr } = useI18n(); const go = useNavigate()
  const [menu, setMenu] = useState(false); const [bell, setBell] = useState(false)
  if (!user) return null
  const name = lang === 'ar' && user.full_name_ar ? user.full_name_ar : user.full_name
  const initials = user.full_name.split(' ').map(w => w[0]).join('').slice(0, 2)
  const out = () => { logout(); go('/login') }
  return (
    <div className="sky"><div className="app lay resp">
      <header className="glass top">
        <Brand />
        <span className="chip role">{ROLE_LABEL[user.role][lang === 'ar' ? 1 : 0]}</span>
        {scope && <span className="sec">{scope}</span>}
        <h1 className="t16 b f1" style={{ margin: 0, textAlign: 'center' }}>{title}</h1>
        {live && <LiveIndicator {...live} />}
        <LangToggle />
        <div style={{ position: 'relative' }}>
          <IconButton icon="Bell" label={tr('Notifications', 'الإشعارات')} dot={notifDot} onClick={() => { if (bellPanel) setBell(b => !b); onBell?.() }} />
          {bell && bellPanel && <div className="glass bellpanel" role="dialog" aria-label={tr('Notifications', 'الإشعارات')}>{bellPanel(() => setBell(false))}</div>}
        </div>
        <div style={{ position: 'relative' }}>
          <button className="row" style={{ background: 'none', border: 0, cursor: 'pointer', gap: 8 }} onClick={() => setMenu(m => !m)} aria-haspopup="menu" aria-expanded={menu}>
            <span className="avatar">{initials}</span><span className="sb">{name}</span><Icon name="ChevronDown" className="i16" /></button>
          {menu && <div className="glass menu" role="menu">
            <div className="p12 col" style={{ gap: 2 }}><span className="b">{name}</span><span className="sec t12">{user.employee_id || user.username} · {user.username}</span></div><div className="hr" />
            <button className="nav" role="menuitem" onClick={out}><Icon name="LogOut" />{tr('Sign out', 'تسجيل الخروج')}</button></div>}
        </div>
      </header>
      <div className="body">
        <nav className="glass side" aria-label="Main">
          {nav.map(n => <NavLink key={n.to} to={n.to} end className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}><Icon name={n.icon} />{lang === 'ar' ? n.ar : n.en}</NavLink>)}
          <button className="nav out" onClick={out}><Icon name="LogOut" />{tr('Sign out', 'تسجيل الخروج')}</button>
        </nav>
        <main className="main">{children}</main>
      </div>
    </div></div>
  )
}

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return <div className="row sp wrap" style={{ gap: 12 }}><div className="col" style={{ gap: 2 }}><h2 className="t28 b" style={{ margin: 0 }}>{title}</h2>{sub && <span className="sec">{sub}</span>}</div><div className="row wrap g12">{right}</div></div>
}
