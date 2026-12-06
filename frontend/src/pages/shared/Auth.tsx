import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Button, Field, Glass, Icon } from '../../components/ui'
import { Brand, LangToggle } from '../../components/Shell'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../i18n'

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="sky"><div className="lay" style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
    <div style={{ position: 'absolute', top: 20, insetInlineEnd: 20 }}><LangToggle /></div>{children}</div></div>
}

export function Login() {
  const { user, login } = useAuth(); const { tr } = useI18n(); const go = useNavigate()
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [show, setShow] = useState(false)
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={user.home} replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr('')
    if (!u.trim() || !p) { setErr(tr('Enter your student ID / username and password.', 'أدخل رقمك الجامعي / اسم المستخدم وكلمة المرور.')); return }
    setBusy(true)
    try { go((await login(u.trim(), p)).home) } catch (x: any) {
      setErr(x.status === 423 ? tr('Account locked after too many failed attempts. Try again in 15 minutes.', 'تم قفل الحساب بعد محاولات فاشلة كثيرة. حاول بعد ١٥ دقيقة.')
        : x.status === 401 ? tr('Invalid ID or password.', 'الرقم أو كلمة المرور غير صحيحة.')
        : x.status === 0 ? tr('Cannot reach the server. Check your connection.', 'تعذر الوصول إلى الخادم. تحقق من الاتصال.') : x.message)
      setBusy(false)
    }
  }
  return <Frame><Glass className="p28 col" style={{ width: 460, maxWidth: '100%', gap: 18 }}>
    <Brand /><div><h1 className="t28 b" style={{ margin: 0 }}>{tr('Sign in', 'تسجيل الدخول')}</h1><p className="sec" style={{ margin: '6px 0 0' }}>{tr('Students use their university ID. Affairs officers, managers and administrators use their staff username.', 'الطلاب يستخدمون الرقم الجامعي. موظفو الشئون والمديرون يستخدمون اسم المستخدم.')}</p></div>
    <form className="col g16" onSubmit={submit} noValidate>
      <Field label={tr('Student ID / username', 'الرقم الجامعي / اسم المستخدم')} icon="User"><input autoFocus autoComplete="username" inputMode="text" value={u} onChange={e => setU(e.target.value)} placeholder="20260115" dir="ltr" /></Field>
      <Field label={tr('Password', 'كلمة المرور')} icon="Lock"><input type={show ? 'text' : 'password'} autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} dir="ltr" />
        <button type="button" className="ib sm" aria-label={tr('Show password', 'إظهار كلمة المرور')} onClick={() => setShow(s => !s)} style={{ background: 'none', border: 0 }}><Icon name={show ? 'EyeOff' : 'Eye'} className="i16" /></button></Field>
      {err && <div className="row erc t14" role="alert" style={{ alignItems: 'flex-start' }}><Icon name="AlertCircle" className="i16" />{err}</div>}
      <Button type="submit" size="lg" block loading={busy}>{tr('Sign in', 'دخول')}</Button>
    </form>
    <div className="glass p12 t12 sec col" style={{ gap: 2, borderRadius: 18 }}>
      <b>{tr('Demo accounts (password Affairs@2026Demo)', 'حسابات تجريبية (كلمة المرور Affairs@2026Demo)')}</b>
      <span dir="ltr">20260115 (CS · L3) · 20260122 (SE · L2) · 20250410 (IS · hold) · 20260201 (General)</span>
      <span dir="ltr">omar.hassan · sara.nabil · mona.adel (manager) · karim.salah (admin)</span></div>
  </Glass></Frame>
}

export function Forbidden() {
  const { tr } = useI18n(); const { user } = useAuth()
  return <Frame><Glass className="p28 col tc" style={{ width: 460, maxWidth: '100%', alignItems: 'center', gap: 14 }}><Icon name="ShieldAlert" className="i48 wnc" />
    <h1 className="t28 b" style={{ margin: 0 }}>403</h1><div className="t20 b">{tr('You do not have access to this page', 'ليس لديك صلاحية الوصول لهذه الصفحة')}</div>
    <p className="sec" style={{ margin: 0 }}>{tr('Your role does not include this area. Return to your own workspace.', 'دورك لا يشمل هذه المنطقة. ارجع إلى مساحة عملك.')}</p>
    <Link className="btn pri" to={user?.home || '/login'}>{tr('Go to my workspace', 'الذهاب إلى مساحة عملي')}</Link></Glass></Frame>
}

export function NotFound() {
  const { tr } = useI18n()
  return <Frame><Glass className="p28 col tc" style={{ width: 460, maxWidth: '100%', alignItems: 'center', gap: 14 }}><Icon name="Compass" className="i48" />
    <h1 className="t28 b" style={{ margin: 0 }}>404</h1><div className="sec">{tr('This page does not exist.', 'هذه الصفحة غير موجودة.')}</div>
    <Link className="btn pri" to="/">{tr('Home', 'الرئيسية')}</Link></Glass></Frame>
}

export function Home() {
  const { tr } = useI18n(); const { user } = useAuth()
  const items = [['/customer', 'GraduationCap', tr('Student portal', 'بوابة الطالب'), tr('Registration, certificates, complaints, fees and pickup alerts', 'تسجيل المواد والإفادات والشكاوى والمصاريف وإشعارات الاستلام')],
    ['/login', 'Users', tr('Staff', 'العاملون'), tr('Affairs officer · Affairs manager · Admin', 'موظف شئون · مدير شئون · مدير النظام')],
    ['/display', 'Tv', tr('Live pickup board', 'شاشة الاستلام المباشرة'), tr('Requests ready for collection', 'الطلبات الجاهزة للاستلام')]] as const
  return <Frame><div className="col g20" style={{ width: 580, maxWidth: '100%' }}><Brand /><h1 className="t28 b" style={{ margin: 0 }}>{tr('Student Affairs Online Services', 'خدمات شئون الطلاب الإلكترونية')}</h1>
    <p className="sec" style={{ margin: 0 }}>{tr('Faculty of Computers & Information · 144 credit hours · CS · SE · IT · IS', 'كلية الحاسبات والمعلومات · ١٤٤ ساعة معتمدة · CS · SE · IT · IS')}{user ? ` · ${user.full_name}` : ''}</p>
    {items.map(([to, ic, t, d]) => <Link key={to} to={to} className="glass p20 row g16"><Icon name={ic as any} className="i32" /><div className="f1"><div className="t20 b">{t}</div><div className="sec">{d}</div></div><Icon name="ChevronRight" className="rtl-flip" /></Link>)}</div></Frame>
}
