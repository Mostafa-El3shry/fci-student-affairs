import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { StaffShell, PageHead, type NavItem } from '../../components/Shell'
import { EmptyState, ErrorState, Glass, Kpi, Pagination, SkeletonBlock, StatusBadge } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { useLive } from '../../lib/live'
import { useI18n } from '../../i18n'
import { COMPLAINT_CATS, DEPT_NAME, fmtDate } from '../../lib/labels'
import { RequestList } from '../officer'

const NAV: NavItem[] = [
  { to: '/manager', icon: 'LayoutDashboard', en: 'Dashboard', ar: 'لوحة التحكم' },
  { to: '/manager/requests', icon: 'ListOrdered', en: 'All requests', ar: 'كل الطلبات' },
  { to: '/manager/complaints', icon: 'MessageSquareWarning', en: 'Complaints & SLA', ar: 'الشكاوى والمهلة' },
  { to: '/manager/officers', icon: 'Users', en: 'Officers', ar: 'الموظفون' },
  { to: '/manager/audit', icon: 'ScrollText', en: 'Audit log', ar: 'سجل التدقيق' },
]
const hrs = (h: number | null | undefined, lang: string) => h == null ? '—' : h >= 48 ? (lang === 'ar' ? `${Math.round(h / 24)} يوم` : `${Math.round(h / 24)} d`) : (lang === 'ar' ? `${h} س` : `${h} h`)

function Chart({ data }: { data: { day: string; created: number; completed: number }[] }) {
  const max = Math.max(1, ...data.flatMap(d => [d.created, d.completed])); const w = 100 / data.length
  return <svg viewBox="0 0 100 44" width="100%" height={190} preserveAspectRatio="none" role="img" aria-label="Daily requests">
    {[0, .5, 1].map(f => <line key={f} className="gridl" x1="0" x2="100" y1={36 * (1 - f)} y2={36 * (1 - f)} vectorEffect="non-scaling-stroke" />)}
    {data.map((d, i) => <g key={i}><rect x={i * w + w * .12} y={36 - d.created / max * 36} width={w * .36} height={d.created / max * 36} fill="#3B8EF0"><title>{`${d.day}: ${d.created}`}</title></rect>
      <rect x={i * w + w * .5} y={36 - d.completed / max * 36} width={w * .36} height={d.completed / max * 36} fill="#4FE3B5"><title>{`${d.day}: ${d.completed}`}</title></rect>
      <text x={i * w + w / 2} y="42" textAnchor="middle" fontSize="2.6" fill="#C9E2F0">{d.day}</text></g>)}</svg>
}

function Dashboard({ tick }: { tick: number }) {
  const { tr, num, lang } = useI18n(); const [d, setD] = useState<any>(null); const [err, setErr] = useState(false)
  const load = useCallback(async () => { try { setD(await api.get('/api/manager/overview')); setErr(false) } catch { setErr(true) } }, [])
  useEffect(() => { load() }, [load, tick])
  if (err && !d) return <ErrorState onRetry={load} />
  if (!d) return <SkeletonBlock rows={4} />
  const k = d.kpis; const maxT = Math.max(1, ...d.per_dept.map((x: any) => x.total))
  return <>
    <PageHead title={tr('Student Affairs dashboard', 'لوحة شئون الطلاب')} sub={tr('Last 14 days', 'آخر ١٤ يومًا')} />
    <div className="row g16 wrap">
      <Kpi icon="Inbox" label={tr('Pending review', 'بانتظار المراجعة')} value={num(k.pending)} tone="pk" /><Kpi icon="PackageCheck" label={tr('Ready for pickup', 'جاهز للاستلام')} value={num(k.ready)} sub={tr(`${k.stuck_ready} waiting over 24h`, `${num(k.stuck_ready)} ينتظر أكثر من ٢٤ ساعة`)} />
      <Kpi icon="Wallet" label={tr('Awaiting payment', 'بانتظار السداد')} value={num(k.pending_payment)} tone="wn" /><Kpi icon="AlarmClock" label={tr('SLA overdue', 'متأخر عن المهلة')} value={num(k.overdue)} tone="er" />
      <Kpi icon="Gauge" label={tr('On-time completion', 'الإنجاز في الموعد')} value={k.sla_pct == null ? '—' : `${num(k.sla_pct)}%`} tone="ok" /><Kpi icon="MessageSquareWarning" label={tr('Open complaints', 'شكاوى مفتوحة')} value={num(k.complaints_open)} sub={`${tr('SLA', 'المهلة')} ${k.complaint_sla_pct == null ? '—' : num(k.complaint_sla_pct) + '%'}`} />
    </div>
    <div className="row g16 top-a wrap">
      <Glass className="p20 col f1" style={{ minWidth: 420 }}><span className="t16 b">{tr('Department analytics', 'تحليلات الأقسام')}</span>
        <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Dept', 'القسم')}</th><th>{tr('Total', 'الإجمالي')}</th><th>{tr('Pending', 'معلق')}</th><th>{tr('Ready', 'جاهز')}</th><th>{tr('Done', 'مكتمل')}</th><th>{tr('Avg turnaround', 'متوسط الإنجاز')}</th></tr></thead>
          <tbody>{d.per_dept.map((x: any) => <tr key={x.dept}><td className="b" title={DEPT_NAME[x.dept][lang === 'ar' ? 1 : 0]}>{x.dept === 'General' ? tr('General', 'عام') : x.dept}<div className="bar" style={{ width: 90, marginTop: 4 }}><i style={{ width: `${x.total / maxT * 100}%` }} /></div></td><td>{num(x.total)}</td><td className="wnc">{num(x.pending)}</td><td className="pk">{num(x.ready)}</td><td className="okc">{num(x.completed)}</td><td>{hrs(x.avg_hours, lang)}</td></tr>)}</tbody></table></div></Glass>
      <Glass className="p20 col f1" style={{ minWidth: 380 }}><div className="row sp"><span className="t16 b">{tr('Created vs completed', 'المنشأ مقابل المكتمل')}</span><span className="row t12 sec"><span className="dot" style={{ background: '#3B8EF0', animation: 'none' }} />{tr('Created', 'منشأ')}<span className="dot" style={{ animation: 'none' }} />{tr('Completed', 'مكتمل')}</span></div><Chart data={d.daily} /></Glass></div>
    <Glass className="p20 col"><span className="t16 b">{tr('Bottleneck monitor', 'مراقبة الاختناقات')}</span>
      {d.bottlenecks.length === 0 ? <EmptyState title={tr('No open work', 'لا يوجد عمل مفتوح')} /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Service', 'الخدمة')}</th><th>{tr('Open', 'مفتوح')}</th><th>{tr('Overdue', 'متأخر')}</th><th>{tr('Ready >24h', 'جاهز >٢٤س')}</th><th>{tr('Oldest', 'الأقدم')}</th></tr></thead>
        <tbody>{d.bottlenecks.map((b: any) => <tr key={b.service}><td className="b">{lang === 'ar' ? b.service_ar : b.service}</td><td>{num(b.open)}</td><td className={b.overdue ? 'erc b' : ''}>{num(b.overdue)}</td><td className={b.stuck_ready ? 'wnc b' : ''}>{num(b.stuck_ready)}</td><td>{hrs(b.oldest_hours, lang)}</td></tr>)}</tbody></table></div>}</Glass>
  </>
}

function Complaints({ tick }: { tick: number }) {
  const { tr, num, lang } = useI18n(); const [d, setD] = useState<any>(null)
  useEffect(() => { api.get('/api/manager/complaints').then(setD).catch(() => setD({ items: [], by_category: {} })) }, [tick])
  if (!d) return <SkeletonBlock />
  return <>
    <PageHead title={tr('Complaints & resolution SLA', 'الشكاوى ومهلة الحل')} />
    <div className="row g12 wrap">{COMPLAINT_CATS.map(([k, en, ar]) => <span key={k} className="badge bl">{lang === 'ar' ? ar : en}: {num(d.by_category[k] ?? 0)}</span>)}</div>
    <Glass className="p16">{d.items.length === 0 ? <EmptyState title={tr('No complaints', 'لا توجد شكاوى')} /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Number', 'الرقم')}</th><th>{tr('Subject', 'الموضوع')}</th><th>{tr('Dept', 'القسم')}</th><th>{tr('Student', 'الطالب')}</th><th>{tr('Age', 'العمر')}</th><th>SLA</th><th>{tr('Status', 'الحالة')}</th></tr></thead>
      <tbody>{d.items.map((c: any) => <tr key={c.id}><td className="b">{c.number}</td><td className="wrapc">{c.subject}</td><td>{c.department}</td><td dir="ltr">{c.student_id}</td><td>{hrs(c.age_hours, lang)}</td><td><StatusBadge status={c.breached ? 'REJECTED' : 'COMPLETED'} label={c.breached ? tr('Breached', 'تجاوز') : tr('Within SLA', 'ضمن المهلة')} /></td><td><StatusBadge status={c.status} /></td></tr>)}</tbody></table></div>}</Glass></>
}

function Officers({ tick }: { tick: number }) {
  const { tr, num, pick, lang } = useI18n(); const [d, setD] = useState<any[] | null>(null)
  useEffect(() => { api.get('/api/manager/officers').then(setD).catch(() => setD([])) }, [tick])
  return <><PageHead title={tr('Affairs officers', 'موظفو شئون الطلاب')} />
    <Glass className="p16">{!d ? <SkeletonBlock /> : <table className="tbl"><thead><tr><th>{tr('Officer', 'الموظف')}</th><th>{tr('Window', 'الشباك')}</th><th>{tr('Handled', 'تم التعامل')}</th><th>{tr('In progress', 'جارٍ')}</th><th>{tr('Completed', 'مكتمل')}</th><th>{tr('Avg turnaround', 'متوسط الإنجاز')}</th></tr></thead>
      <tbody>{d.map(o => <tr key={o.id}><td className="b">{pick(o, 'name')}</td><td>{o.window ?? '—'}</td><td>{num(o.handled)}</td><td>{num(o.open)}</td><td>{num(o.completed)}</td><td>{hrs(o.avg_hours, lang)}</td></tr>)}</tbody></table>}</Glass></>
}

export function AuditTable({ path }: { path: string }) {
  const { tr, lang } = useI18n(); const [page, setPage] = useState(1); const [actor, setActor] = useState(''); const [action, setAction] = useState(''); const [d, setD] = useState<any>(null)
  useEffect(() => { api.get(`${path}${qs({ page, actor, action })}`).then(setD).catch(() => setD({ items: [], total: 0, page: 1, page_size: 15 })) }, [path, page, actor, action])
  return <><PageHead title={tr('Audit log', 'سجل التدقيق')} sub={tr('Every status change, payment and configuration change is recorded.', 'يتم تسجيل كل تغيير في الحالة وكل سداد وكل تعديل في الإعدادات.')} />
    <div className="row g12 wrap"><div className="inp" style={{ width: 200 }}><input aria-label="Actor" placeholder={tr('Actor…', 'المستخدم…')} value={actor} onChange={e => { setActor(e.target.value); setPage(1) }} /></div><div className="inp" style={{ width: 200 }}><input aria-label="Action" placeholder={tr('Action (e.g. request.ready)…', 'الإجراء (مثل request.ready)…')} value={action} onChange={e => { setAction(e.target.value); setPage(1) }} /></div></div>
    <Glass className="p16 col">{!d ? <SkeletonBlock /> : d.items.length === 0 ? <EmptyState title={tr('No entries', 'لا توجد سجلات')} /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('When', 'الوقت')}</th><th>{tr('Actor', 'المستخدم')}</th><th>{tr('Action', 'الإجراء')}</th><th>{tr('Target', 'الهدف')}</th><th>{tr('Detail', 'التفاصيل')}</th></tr></thead>
      <tbody>{d.items.map((a: any) => <tr key={a.id}><td className="sec">{fmtDate(a.at, lang)}</td><td>{a.actor}</td><td><span className="badge">{a.action}</span></td><td>{a.target}</td><td className="wrapc sec">{a.detail}</td></tr>)}</tbody></table></div>}
      {d && <Pagination page={page} pageSize={d.page_size} total={d.total} onPage={setPage} />}</Glass></>
}

export default function ManagerApp() {
  const { tr } = useI18n(); const [tick, setTick] = useState(0); const [windows, setWindows] = useState<any[]>([])
  const load = useCallback(async () => { setWindows(await api.get('/api/officer/windows')); setTick(t => t + 1) }, [])
  const live = useLive('affairs', load)
  return <StaffShell nav={NAV} title={tr('Student Affairs management', 'إدارة شئون الطلاب')} live={live}>
    <Routes>
      <Route index element={<Dashboard tick={tick} />} />
      <Route path="requests" element={<RequestList tick={tick} windows={windows} onChanged={live.refresh} title={tr('All requests', 'كل الطلبات')} />} />
      <Route path="complaints" element={<Complaints tick={tick} />} /><Route path="officers" element={<Officers tick={tick} />} />
      <Route path="audit" element={<AuditTable path="/api/manager/audit" />} /><Route path="*" element={<Navigate to="/manager" replace />} />
    </Routes>
  </StaffShell>
}
