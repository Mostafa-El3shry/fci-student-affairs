import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { StaffShell, PageHead, type NavItem } from '../../components/Shell'
import { Glass, Icon, Kpi, StatusBadge, useToast } from '../../components/ui'
import { PickupCard } from '../../components/RequestParts'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useLive } from '../../lib/live'
import { useI18n } from '../../i18n'
import { DEPT_NAME, fmtDate, money } from '../../lib/labels'
import { RequestModal, RequestTable, StudentCtx, useStudent, type Student } from './common'
import { Register } from './Register'
import { Complaints, Documents, FileSubmission, Withdrawal } from './Services'
import { Payments, Requests } from './Pages'

const NAV: NavItem[] = [
  { to: '/customer', icon: 'LayoutDashboard', en: 'Dashboard', ar: 'الرئيسية' },
  { to: '/customer/register', icon: 'BookOpenCheck', en: 'Course registration', ar: 'تسجيل المواد' },
  { to: '/customer/file', icon: 'FolderInput', en: 'File submission', ar: 'تقديم ملف' },
  { to: '/customer/withdrawal', icon: 'FolderOutput', en: 'File withdrawal', ar: 'سحب ملف' },
  { to: '/customer/complaints', icon: 'MessageSquareWarning', en: 'Complaints', ar: 'الشكاوى' },
  { to: '/customer/documents', icon: 'FileText', en: 'Statements & certificates', ar: 'الإفادات والشهادات' },
  { to: '/customer/payments', icon: 'Wallet', en: 'Fees & payments', ar: 'دفع المصاريف' },
  { to: '/customer/requests', icon: 'History', en: 'My requests', ar: 'طلباتي' },
]

function Dashboard() {
  const { tr, lang, num } = useI18n(); const { sum, tick } = useStudent()
  const [recent, setRecent] = useState<any[] | null>(null); const [open, setOpen] = useState<number | null>(null)
  useEffect(() => { api.get('/api/student/requests').then(r => setRecent(r.slice(0, 5))).catch(() => setRecent([])) }, [tick])
  if (!sum) return <div className="sk" style={{ height: 200 }} />
  const pct = Math.min(100, Math.round(sum.completed_credits / sum.total_credits * 100))
  const tiles = [['/customer/register', 'BookOpenCheck', tr('Register courses', 'تسجيل المواد')], ['/customer/documents', 'FileText', tr('Request a statement', 'طلب إفادة')], ['/customer/complaints', 'MessageSquareWarning', tr('Submit a complaint', 'تقديم شكوى')],
    ['/customer/file', 'FolderInput', tr('Submit admission file', 'تقديم ملف القبول')], ['/customer/withdrawal', 'FolderOutput', tr('Withdraw / transfer file', 'سحب / تحويل الملف')], ['/customer/payments', 'Wallet', tr('Pay fees', 'دفع المصاريف')]]
  return <>
    <PageHead title={tr(`Welcome, ${sum.name.split(' ')[0]}`, `أهلًا، ${sum.name_ar.split(' ')[0] || sum.name}`)} sub={`${tr('Student ID', 'الرقم الجامعي')} ${sum.student_id}`} />
    {sum.ready.map(r => <PickupCard key={r.id} r={r} />)}
    {!sum.financial_clearance && <Glass className="p16 row sp wrap" style={{ borderColor: 'var(--err)' }} role="alert"><div className="row erc b"><Icon name="Lock" />{tr('Registration and document requests are locked until your outstanding balance is paid.', 'التسجيل وطلبات الإفادات متوقفة حتى سداد الرصيد المستحق.')}</div><Link to="/customer/payments" className="btn sm pri">{tr('Pay now', 'ادفع الآن')} · {money(sum.unpaid_total, lang)}</Link></Glass>}
    <div className="row g16 wrap">
      <Kpi icon="Building2" label={tr('Department', 'القسم')} value={sum.department === 'General' ? tr('General', 'عام') : sum.department} sub={DEPT_NAME[sum.department]?.[lang === 'ar' ? 1 : 0]} />
      <Kpi icon="Layers" label={tr('Level', 'المستوى')} value={num(sum.level)} sub={tr('of 4 levels', 'من ٤ مستويات')} />
      <Kpi icon="Award" label={tr('Completed credits', 'الساعات المنجزة')} value={<>{num(sum.completed_credits)}<span className="sec t16"> / {num(sum.total_credits)}</span></>} sub={tr(`${sum.remaining_credits} to graduate`, `متبقي ${num(sum.remaining_credits)} للتخرج`)} />
      <Kpi icon="TrendingUp" label="GPA" value={num(sum.gpa.toFixed(2))} tone={sum.gpa < 2 ? 'er' : sum.gpa >= 3 ? 'ok' : undefined} sub={<></> as any} />
    </div>
    <Glass className="p20 col g12">
      <div className="row sp wrap"><span className="t16 b">{tr('Degree progress', 'التقدم نحو التخرج')}</span><div className="row g12 wrap"><StatusBadge status={sum.standing} /><StatusBadge status={sum.financial_clearance ? 'PAID' : 'UNPAID'} label={sum.financial_clearance ? tr('Financially cleared', 'مخلى ماليًا') : tr('Financial hold', 'إيقاف مالي')} /></div></div>
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ height: 10 }}><i style={{ width: `${pct}%` }} /></div>
      <div className="row sp t12 sec" dir="ltr">{[['L1', '0–35'], ['L2', '36–71'], ['L3', '72–107'], ['L4', '108–144']].map(([l, r], i) => <span key={l} className={sum.level === i + 1 ? 'b' : ''} style={{ color: sum.level === i + 1 ? '#fff' : undefined }}>{l} · {r}</span>)}</div>
      <div className="t14 sec">{tr(`This semester: ${sum.registered_credits} credits registered · allowed load ${sum.limits.min}–${sum.limits.max} credits`, `هذا الفصل: ${num(sum.registered_credits)} ساعة مسجلة · العبء المسموح ${num(sum.limits.min)}–${num(sum.limits.max)} ساعة`)}{sum.standing === 'ACADEMIC_WARNING' && <span className="erc"> · {tr('Academic warning limits you to 12 credits.', 'الإنذار الأكاديمي يحدد العبء بـ ١٢ ساعة.')}</span>}</div>
    </Glass>
    <div className="cardrow">{tiles.map(([to, ic, t]) => <Link key={to} to={to} className="glass p16 row g12"><Icon name={ic as any} className="i24" /><span className="b f1">{t}</span><Icon name="ChevronRight" className="rtl-flip i16" /></Link>)}</div>
    <Glass className="p20 col g12"><div className="row sp"><span className="t16 b">{tr('Recent requests', 'أحدث الطلبات')}</span><Link to="/customer/requests" className="sb t14" style={{ textDecoration: 'underline' }}>{tr('View all', 'عرض الكل')}</Link></div>
      <RequestTable rows={recent} onOpen={setOpen} /></Glass>
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
    <span className="sr">{fmtDate(null, lang)}</span>
  </>
}

export default function StudentApp() {
  const { user } = useAuth(); const { tr, lang } = useI18n(); const toast = useToast()
  const [sum, setSum] = useState<Student | null>(null); const [notifs, setN] = useState<{ items: any[]; unread: number }>({ items: [], unread: 0 }); const [tick, setTick] = useState(0)
  const seen = useRef<number | null>(null)
  const load = useCallback(async () => {
    const [s, n] = await Promise.all([api.get<Student>('/api/student/summary'), api.get('/api/student/notifications')])
    setSum(s); setN(n); setTick(t => t + 1)
    const maxId = Math.max(0, ...n.items.map((x: any) => x.id))
    if (seen.current !== null) n.items.filter((x: any) => x.id > seen.current! && !x.read).forEach((x: any) => {
      toast(x.kind === 'READY' ? 'bl' : 'ok', lang === 'ar' ? x.title_ar : x.title)
      if (x.kind === 'READY') { try { navigator.vibrate?.([300, 150, 300]) } catch { /* */ } }
    })
    seen.current = maxId
  }, [toast, lang])
  const live = useLive('student', load, 8000)
  const markRead = async () => { if (notifs.unread) { await api.post('/api/student/notifications/read'); setN(n => ({ ...n, unread: 0, items: n.items.map(i => ({ ...i, read: true })) })) } }
  const panel = (close: () => void) => <div className="col g12">
    <div className="row sp"><b>{tr('Notifications', 'الإشعارات')}</b>{notifs.unread > 0 && <button className="chip" onClick={markRead}>{tr('Mark all read', 'تعليم الكل كمقروء')}</button>}</div>
    {notifs.items.length === 0 && <span className="sec">{tr('No notifications', 'لا توجد إشعارات')}</span>}
    {notifs.items.slice(0, 12).map(n => <Link key={n.id} to="/customer/requests" onClick={close} className="pv col" style={{ gap: 4, borderColor: n.kind === 'READY' ? 'var(--pink)' : undefined, opacity: n.read ? .75 : 1 }}>
      <span className="row b t14"><Icon name={n.kind === 'READY' ? 'PackageCheck' : n.kind === 'PAYMENT' ? 'Wallet' : 'Bell'} className="i16" />{lang === 'ar' ? n.title_ar : n.title}</span>
      {(n.body || n.body_ar) && <span className="sec t12">{lang === 'ar' ? n.body_ar : n.body}</span>}<span className="sec t12">{fmtDate(n.created_at, lang)}</span></Link>)}
    <Link to="/customer/requests" onClick={close} className="sb t14 tc" style={{ textDecoration: 'underline' }}>{tr('Open my requests', 'فتح طلباتي')}</Link></div>
  return <StudentCtx.Provider value={{ sum, reload: live.refresh, tick, notifs }}>
    <StaffShell nav={NAV} live={live} title={tr('Student portal', 'بوابة الطالب')} notifDot={notifs.unread > 0} bellPanel={panel} onBell={markRead}
      scope={user?.username}>
      <Routes>
        <Route index element={<Dashboard />} /><Route path="register" element={<Register />} /><Route path="file" element={<FileSubmission />} />
        <Route path="withdrawal" element={<Withdrawal />} /><Route path="complaints" element={<Complaints />} /><Route path="documents" element={<Documents />} />
        <Route path="payments" element={<Payments />} /><Route path="requests" element={<Requests />} /><Route path="*" element={<Navigate to="/customer" replace />} />
      </Routes>
    </StaffShell></StudentCtx.Provider>
}
