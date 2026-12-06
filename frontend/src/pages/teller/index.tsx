import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { StaffShell, PageHead, type NavItem } from '../../components/Shell'
import { Button, EmptyState, ErrorState, Glass, Icon, Kpi, Pagination, SkeletonBlock, StatusBadge, Tabs, useToast } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useLive } from '../../lib/live'
import { useI18n } from '../../i18n'
import { CAT_NAME, DEPTS, Dept, fmtDate, svcName } from '../../lib/labels'
import { RequestDrawer } from './Drawer'

const NAV: NavItem[] = [
  { to: '/teller', icon: 'LayoutDashboard', en: 'Overview', ar: 'نظرة عامة' },
  { to: '/teller/queue', icon: 'ListOrdered', en: 'Requests queue', ar: 'طابور الطلبات' },
  { to: '/teller/pickup', icon: 'PackageCheck', en: 'Pickup desk', ar: 'مكتب الاستلام' },
  { to: '/teller/windows', icon: 'MonitorSmartphone', en: 'Windows', ar: 'الشبابيك' },
  { to: '/teller/alerts', icon: 'BellRing', en: 'Alert log', ar: 'سجل الإشعارات' },
]

export function Spark({ data, color = 'var(--blue)' }: { data: number[]; color?: string }) {
  const max = Math.max(1, ...data), w = 160, h = 40
  const pts = data.map((v, i) => `${(i / Math.max(1, data.length - 1)) * w},${h - 3 - (v / max) * (h - 6)}`).join(' ')
  return <svg width={w} height={h} aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function useWindows() {
  const [w, setW] = useState<any[]>([]); const load = useCallback(() => api.get('/api/teller/windows').then(setW).catch(() => {}), [])
  useEffect(() => { load() }, [load]); return { windows: w, reloadWindows: load }
}

function Overview({ tick, goto }: { tick: number; goto: (s: string) => void }) {
  const { tr, num } = useI18n(); const [d, setD] = useState<any>(null); const [err, setErr] = useState(false)
  const load = useCallback(async () => { try { setD(await api.get('/api/teller/overview')); setErr(false) } catch { setErr(true) } }, [])
  useEffect(() => { load() }, [load, tick])
  if (err && !d) return <ErrorState onRetry={load} />
  if (!d) return <SkeletonBlock rows={3} />
  return <>
    <PageHead title={tr('Overview', 'نظرة عامة')} sub={d.window ? `${tr('My window', 'شباكي')}: ${tr(d.window, d.window_ar)}` : undefined} />
    <div className="row g16 wrap">
      <Kpi icon="Inbox" label={tr('Awaiting review', 'بانتظار المراجعة')} value={num(d.awaiting)} tone="pk" /><Kpi icon="Cog" label={tr('Processing', 'قيد المعالجة')} value={num(d.processing)} />
      <Kpi icon="PackageCheck" label={tr('Ready for pickup', 'جاهز للاستلام')} value={num(d.ready)} tone="pk" /><Kpi icon="CheckCircle2" label={tr('Picked up today', 'استُلم اليوم')} value={num(d.picked_up_today)} tone="ok" />
      <Kpi icon="AlertTriangle" label={tr('Needs student action', 'ينتظر الطالب')} value={num(d.needs_action)} tone="wn" /><Kpi icon="AlarmClock" label={tr('SLA overdue', 'متأخر عن المهلة')} value={num(d.overdue)} tone="er" />
    </div>
    <div className="row g16 top-a wrap">
      <Glass className="p20 col f1"><span className="lbl">{tr('Requests created (7 days)', 'الطلبات المنشأة (٧ أيام)')}</span><Spark data={d.spark.created} /></Glass>
      <Glass className="p20 col f1"><span className="lbl">{tr('Completed (7 days)', 'المكتملة (٧ أيام)')}</span><Spark data={d.spark.completed} color="var(--ok)" /></Glass>
      <Glass className="p20 col f1"><span className="lbl">{tr('Pending by department', 'المعلق حسب القسم')}</span><div className="row wrap g12">{Object.entries(d.by_dept).map(([k, v]) => <span key={k} className="badge bl">{k === 'General' ? tr('General', 'عام') : k}: {num(v as number)}</span>)}</div></Glass></div>
    <div className="row g12"><Button icon="ListOrdered" onClick={() => goto('queue')}>{tr('Open requests queue', 'فتح طابور الطلبات')}</Button><Button variant="gl" icon="PackageCheck" onClick={() => goto('pickup')}>{tr('Pickup desk', 'مكتب الاستلام')}</Button></div>
  </>
}

export function RequestList({ tick, windows, onChanged, forced, title, sub, empty }: { tick: number; windows: any[]; onChanged: () => void; forced?: string; title: string; sub?: string; empty?: string }) {
  const { tr, num, lang } = useI18n()
  const [status, setStatus] = useState(forced ?? 'SUBMITTED,PROCESSING'); const [category, setCategory] = useState(''); const [dept, setDept] = useState(''); const [search, setSearch] = useState(''); const [page, setPage] = useState(1)
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(false); const [open, setOpen] = useState<number | null>(null)
  const load = useCallback(async () => { try { setD(await api.get('/api/teller/requests' + qs({ status, category, dept, search, page }))); setErr(false) } catch { setErr(true) } }, [status, category, dept, search, page])
  useEffect(() => { load() }, [load, tick])
  const STAT = [['SUBMITTED,PROCESSING', tr('To review', 'للمراجعة')], ['PENDING_PAYMENT', tr('Pending payment', 'بانتظار السداد')], ['NEEDS_ACTION', tr('Needs action', 'يحتاج إجراء')], ['READY', tr('Ready', 'جاهز')], ['COMPLETED', tr('Completed', 'مكتمل')], ['REJECTED,CANCELLED', tr('Closed', 'مغلق')]]
  return <>
    <PageHead title={title} sub={sub ?? (d ? tr(`${d.total} requests`, `${num(d.total)} طلب`) : '')} />
    <div className="row g12 wrap">
      {!forced && <Tabs value={status} onChange={v => { setStatus(v); setPage(1) }} items={STAT.map(([id, label]) => ({ id, label }))} />}
      <div className="inp" style={{ width: 230 }}><Icon name="Search" className="i16" /><input aria-label="Search" placeholder={tr('Number, student ID or name…', 'الرقم أو الرقم الجامعي أو الاسم…')} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></div>
      <div className="inp" style={{ width: 200 }}><select aria-label="Service" value={category} onChange={e => { setCategory(e.target.value); setPage(1) }}><option value="">{tr('All services', 'كل الخدمات')}</option>{Object.entries(CAT_NAME).map(([k, v]) => <option key={k} value={k}>{v[lang === 'ar' ? 1 : 0]}</option>)}</select></div>
      <div className="inp" style={{ width: 160 }}><select aria-label="Department" value={dept} onChange={e => { setDept(e.target.value); setPage(1) }}><option value="">{tr('All departments', 'كل الأقسام')}</option>{[...DEPTS, 'General'].map(x => <option key={x} value={x}>{x === 'General' ? tr('General', 'عام') : x}</option>)}</select></div>
    </div>
    <Glass className="p16 col">{err && !d ? <ErrorState onRetry={load} /> : !d ? <SkeletonBlock /> : d.items.length === 0 ? <EmptyState icon="ListChecks" title={empty ?? tr('No requests match', 'لا توجد طلبات مطابقة')} /> :
      <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Number', 'الرقم')}</th><th>{tr('Student', 'الطالب')}</th><th>{tr('Dept', 'القسم')}</th><th>{tr('Service', 'الخدمة')}</th><th>{tr('Created', 'أنشئ')}</th><th>{tr('Status', 'الحالة')}</th></tr></thead>
        <tbody>{d.items.map((r: any) => <tr key={r.id} className={`clk ${r.status === 'READY' ? 'hl' : ''}`} tabIndex={0} onClick={() => setOpen(r.id)} onKeyDown={e => { if (e.key === 'Enter') setOpen(r.id) }}>
          <td className="b">{r.number}{r.overdue && <Icon name="AlarmClock" className="i16 erc" />}</td><td><div>{lang === 'ar' && r.student.name_ar ? r.student.name_ar : r.student.name}</div><div className="sec t12" dir="ltr">{r.student.student_id}</div></td><td><Dept d={r.department} /></td>
          <td>{svcName(r, lang)}</td><td className="sec">{fmtDate(r.created_at, lang)}</td><td><StatusBadge status={r.status} />{r.status === 'READY' && r.window && <span className="sec t12"> · {lang === 'ar' ? r.window_ar : r.window}</span>}</td></tr>)}</tbody></table></div>}
      {d && <Pagination page={page} pageSize={d.page_size} total={d.total} onPage={setPage} />}</Glass>
    {open && <RequestDrawer id={open} windows={windows} onClose={() => setOpen(null)} onChanged={() => { load(); onChanged() }} />}
  </>
}

function Windows({ tick, onChanged }: { tick: number; onChanged: () => void }) {
  const { tr, pick, num } = useI18n(); const toast = useToast(); const { windows, reloadWindows } = useWindows()
  useEffect(() => { reloadWindows() }, [tick, reloadWindows])
  const set = async (id: number, status: string) => { try { await api.post(`/api/teller/windows/${id}/status`, { status }); toast('ok', tr('Window updated', 'تم تحديث الشباك')); reloadWindows(); onChanged() } catch (e: any) { toast('er', e.message) } }
  return <>
    <PageHead title={tr('Pickup windows', 'شبابيك الاستلام')} sub={tr('Window status is shown on the public pickup board.', 'تظهر حالة الشباك على شاشة الاستلام العامة.')} />
    <div className="cardrow">{windows.map(w => <Glass key={w.id} className="p20 col g12" style={{ borderColor: w.mine ? 'var(--blue)' : undefined }}>
      <div className="row sp"><b className="t20">{pick(w, 'name')}</b><StatusBadge status={w.status} /></div>
      <span className="sec">{tr('Ready for pickup here', 'جاهز للاستلام هنا')}: <b>{num(w.ready)}</b>{w.mine && <span className="badge bl" style={{ marginInlineStart: 8 }}>{tr('Mine', 'شباكي')}</span>}</span>
      <div className="row g12 wrap">{(['ONLINE', 'BUSY', 'BREAK', 'OFFLINE'] as const).map(s => <button key={s} className={`chip ${w.status === s ? 'on' : ''}`} onClick={() => set(w.id, s)}>{{ ONLINE: tr('Open', 'مفتوح'), BUSY: tr('Busy', 'مشغول'), BREAK: tr('Break', 'استراحة'), OFFLINE: tr('Closed', 'مغلق') }[s]}</button>)}</div></Glass>)}</div></>
}

function Alerts({ tick }: { tick: number }) {
  const { tr, lang } = useI18n(); const [d, setD] = useState<any[] | null>(null)
  useEffect(() => { api.get('/api/teller/alerts').then(setD).catch(() => setD([])) }, [tick])
  return <>
    <PageHead title={tr('Ready-for-pickup alert log', 'سجل إشعارات الجاهزية للاستلام')} sub={tr('In-app, SMS and email deliveries (SMS/email are logged — no gateway in the demo).', 'الإشعارات داخل التطبيق والرسائل والبريد (تُسجل الرسائل — لا توجد بوابة إرسال في النسخة التجريبية).')} />
    <Glass className="p16">{!d ? <SkeletonBlock /> : d.length === 0 ? <EmptyState icon="BellOff" title={tr('No alerts sent yet', 'لم تُرسل إشعارات بعد')} /> :
      <table className="tbl"><thead><tr><th>{tr('Request', 'الطلب')}</th><th>{tr('Student', 'الطالب')}</th><th>{tr('Channel', 'القناة')}</th><th>{tr('Window', 'الشباك')}</th><th>{tr('Code', 'الكود')}</th><th>{tr('Sent', 'أُرسل')}</th></tr></thead>
        <tbody>{d.map(a => <tr key={a.id}><td className="b">{a.meta.request_number}</td><td dir="ltr">{a.student}</td><td><span className="badge bl"><Icon name={a.channel === 'IN_APP' ? 'Bell' : a.channel === 'SMS' ? 'MessageSquare' : 'Mail'} className="i16" />{a.channel}</span></td><td>{lang === 'ar' ? a.meta.window_ar : a.meta.window}</td><td dir="ltr">{a.meta.pickup_code}</td><td className="sec">{fmtDate(a.at, lang)}</td></tr>)}</tbody></table>}</Glass></>
}

export default function TellerApp() {
  const { user } = useAuth(); const { tr } = useI18n(); const { windows, reloadWindows } = useWindows(); const [tick, setTick] = useState(0)
  const [ready, setReady] = useState(0); const go = useNavigate()
  const load = useCallback(async () => { const o = await api.get('/api/teller/overview'); setReady(o.ready); setTick(t => t + 1) }, [])
  const live = useLive('affairs', load)
  const bump = () => { live.refresh(); reloadWindows() }
  return <StaffShell nav={NAV} title={tr('Student Affairs workspace', 'مساحة عمل شئون الطلاب')} live={live} notifDot={ready > 0} scope={user?.window ?? undefined}>
    <Routes>
      <Route index element={<Overview tick={tick} goto={(x: string) => go(`/teller/${x}`)} />} />
      <Route path="queue" element={<RequestList tick={tick} windows={windows} onChanged={bump} title={tr('Requests queue', 'طابور الطلبات')} />} />
      <Route path="pickup" element={<RequestList tick={tick} windows={windows} onChanged={bump} forced="READY" title={tr('Pickup desk', 'مكتب الاستلام')} sub={tr('Open a request, ask for the student ID and pickup code, then confirm.', 'افتح الطلب واطلب الكارنيه وكود الاستلام ثم أكد التسليم.')} empty={tr('Nothing is waiting for pickup', 'لا يوجد ما ينتظر الاستلام')} />} />
      <Route path="windows" element={<Windows tick={tick} onChanged={bump} />} /><Route path="alerts" element={<Alerts tick={tick} />} />
      <Route path="*" element={<Navigate to="/teller" replace />} />
    </Routes>
  </StaffShell>
}
