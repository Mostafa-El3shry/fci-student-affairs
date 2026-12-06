import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { StaffShell, PageHead, type NavItem } from '../../components/Shell'
import { Button, EmptyState, ErrorState, Field, Glass, Icon, Modal, Pagination, SkeletonBlock, StatusBadge, Toggle, useToast, ConfirmModal } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { useAsync } from '../../lib/live'
import { useI18n } from '../../i18n'
import { DEPT_NAME, money } from '../../lib/labels'
import { AuditTable } from '../manager'

const NAV: NavItem[] = [
  { to: '/admin', icon: 'BookMarked', en: 'Course catalogue', ar: 'كتالوج المواد' },
  { to: '/admin/fees', icon: 'Coins', en: 'Fees & services', ar: 'الرسوم والخدمات' },
  { to: '/admin/staff', icon: 'Users', en: 'Staff & roles', ar: 'الموظفون والأدوار' },
  { to: '/admin/students', icon: 'GraduationCap', en: 'Student records', ar: 'سجلات الطلاب' },
  { to: '/admin/audit', icon: 'ScrollText', en: 'Audit log', ar: 'سجل التدقيق' },
]
const DEPT5 = ['GEN', 'CS', 'SE', 'IT', 'IS']

/* ------------------------------------------------------------ courses */
const blank = { code: '', name: '', name_ar: '', credits: 3, level: 2, department: 'CS', elective: false, prerequisites: '', active: true }
function Courses() {
  const { tr, num, lang, pick } = useI18n(); const toast = useToast()
  const [dept, setDept] = useState(''); const [level, setLevel] = useState(0); const [q, setQ] = useState(''); const [edit, setEdit] = useState<any>(null)
  const { data, error, loading, reload } = useAsync(() => api.get(`/api/admin/courses${qs({ dept, level, q })}`), [dept, level, q])
  const save = async (f: any) => {
    const body = { ...f, credits: +f.credits, level: +f.level, prerequisites: String(f.prerequisites).split(/[,\s]+/).filter(Boolean) }
    if (f.id) await api.patch(`/api/admin/courses/${f.id}`, body); else await api.post('/api/admin/courses', body)
    toast('ok', tr('Course saved', 'تم حفظ المادة')); reload()
  }
  if (error && !data) return <ErrorState text={error} onRetry={reload} />
  return <>
    <PageHead title={tr('Course catalogue & prerequisites', 'كتالوج المواد والمتطلبات السابقة')} sub={tr('144 credit hours · 4 levels · CS, SE, IT, IS. The seeded catalogue is a representative sample — complete it here.', '١٤٤ ساعة معتمدة · ٤ مستويات · CS وSE وIT وIS. الكتالوج المبدئي عينة تمثيلية — أكمله من هنا.')} right={<Button icon="Plus" onClick={() => setEdit({ ...blank })}>{tr('New course', 'مادة جديدة')}</Button>} />
    {data && <div className="row g12 wrap">{DEPT5.map(d => <span key={d} className="badge bl">{d}: {num(data.credit_totals[d] ?? 0)} {tr('cr.', 'س')}</span>)}<span className="sec t12">{tr(`Graduation requires ${data.required_total} credits in total.`, `التخرج يتطلب ${num(data.required_total)} ساعة إجمالًا.`)}</span></div>}
    <div className="row g12 wrap"><div className="inp" style={{ width: 230 }}><Icon name="Search" className="i16" /><input aria-label="Search" placeholder={tr('Code or name…', 'الكود أو الاسم…')} value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="inp" style={{ width: 200 }}><select aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}><option value="">{tr('All departments', 'كل الأقسام')}</option>{DEPT5.map(d => <option key={d} value={d}>{d} · {DEPT_NAME[d][lang === 'ar' ? 1 : 0]}</option>)}</select></div>
      <div className="inp" style={{ width: 150 }}><select aria-label="Level" value={level} onChange={e => setLevel(+e.target.value)}><option value={0}>{tr('All levels', 'كل المستويات')}</option>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{tr(`Level ${l}`, `المستوى ${num(l)}`)}</option>)}</select></div></div>
    <Glass className="p16">{loading ? <SkeletonBlock /> : !data?.items.length ? <EmptyState title={tr('No courses', 'لا توجد مواد')} /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Code', 'الكود')}</th><th>{tr('Course', 'المادة')}</th><th>{tr('Cr.', 'س')}</th><th>{tr('Lvl', 'م')}</th><th>{tr('Dept', 'القسم')}</th><th>{tr('Prerequisites', 'المتطلبات')}</th><th>{tr('Status', 'الحالة')}</th><th /></tr></thead>
      <tbody>{data.items.map((c: any) => <tr key={c.id}><td className="b" dir="ltr">{c.code}</td><td className="wrapc">{pick(c, 'name')}{c.elective && <span className="badge" style={{ marginInlineStart: 6 }}>{tr('Elective', 'اختياري')}</span>}</td><td>{num(c.credits)}</td><td>{num(c.level)}</td><td><span className="badge bl">{c.department}</span></td><td dir="ltr" className="sec t12">{c.prerequisites.join(', ') || '—'}</td><td><StatusBadge status={c.active ? 'ACTIVE' : 'INACTIVE'} /></td>
        <td><Button size="sm" variant="gl" icon="Pencil" onClick={() => setEdit({ ...c, prerequisites: c.prerequisites.join(', ') })}>{tr('Edit', 'تعديل')}</Button></td></tr>)}</tbody></table></div>}</Glass>
    {edit && <CourseForm init={edit} onSave={save} onClose={() => setEdit(null)} />}
  </>
}
function CourseForm({ init, onSave, onClose }: { init: any; onSave: (f: any) => Promise<void>; onClose: () => void }) {
  const { tr } = useI18n(); const [f, setF] = useState(init); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }))
  const go = async () => { setBusy(true); try { await onSave(f); onClose() } catch (e: any) { setErr(e.message); setBusy(false) } }
  return <Modal title={f.id ? tr('Edit course', 'تعديل المادة') : tr('New course', 'مادة جديدة')} onClose={onClose} footer={<><Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button><Button loading={busy} onClick={go}>{tr('Save', 'حفظ')}</Button></>}>
    <div className="row g12"><Field label={tr('Code', 'الكود')}><input dir="ltr" disabled={!!f.id} value={f.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="CS306" /></Field><Field label={tr('Credits', 'الساعات')}><input type="number" min={1} max={6} value={f.credits} onChange={e => set('credits', e.target.value)} /></Field></div>
    <Field label="Name (EN)"><input value={f.name} onChange={e => set('name', e.target.value)} /></Field><Field label="الاسم (AR)"><input dir="rtl" value={f.name_ar} onChange={e => set('name_ar', e.target.value)} /></Field>
    <div className="row g12"><Field label={tr('Level', 'المستوى')}><select value={f.level} onChange={e => set('level', e.target.value)}>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{l}</option>)}</select></Field><Field label={tr('Department', 'القسم')}><select value={f.department} onChange={e => set('department', e.target.value)}>{DEPT5.map(d => <option key={d}>{d}</option>)}</select></Field></div>
    <Field label={tr('Prerequisites (codes, comma separated)', 'المتطلبات السابقة (أكواد مفصولة بفواصل)')}><input dir="ltr" value={f.prerequisites} onChange={e => set('prerequisites', e.target.value.toUpperCase())} /></Field>
    <div className="row g16"><label className="row"><Toggle on={f.elective} onChange={v => set('elective', v)} label="Elective" />{tr('Elective', 'اختياري')}</label><label className="row"><Toggle on={f.active} onChange={v => set('active', v)} label="Active" />{tr('Active', 'نشط')}</label></div>
    {err && <div className="erc t14" role="alert">{err}</div>}</Modal>
}

/* ------------------------------------------------------------ fees + services */
function Fees() {
  const { tr, lang, pick, num } = useI18n(); const toast = useToast()
  const fees = useAsync(() => api.get('/api/admin/fees')); const svcs = useAsync(() => api.get<any[]>('/api/admin/services'))
  const [f, setF] = useState<any>(null); const [edit, setEdit] = useState<any>(null)
  const cur = f ?? fees.data
  const saveFees = async () => { try { await api.put('/api/admin/fees', { credit_hour_rate: +cur.credit_hour_rate, admin_fee: +cur.admin_fee, add_drop_open: cur.add_drop_open }); toast('ok', tr('Fees saved', 'تم حفظ الرسوم')); setF(null); fees.reload() } catch (e: any) { toast('er', e.message) } }
  if (!cur) return <SkeletonBlock />
  return <>
    <PageHead title={tr('Credit-hour fees & service catalogue', 'رسوم الساعات المعتمدة وكتالوج الخدمات')} />
    <Glass className="p20 col g16"><span className="t16 b">{tr('Tuition rates', 'مصروفات الدراسة')}</span>
      <div className="row g16 wrap"><div style={{ width: 220 }}><Field label={tr('Fee per credit hour (EGP)', 'سعر الساعة المعتمدة (جنيه)')}><input type="number" min={1} value={cur.credit_hour_rate} onChange={e => setF({ ...cur, credit_hour_rate: e.target.value })} /></Field></div>
        <div style={{ width: 220 }}><Field label={tr('Administrative & service fee (EGP)', 'المصروفات الإدارية (جنيه)')}><input type="number" min={0} value={cur.admin_fee} onChange={e => setF({ ...cur, admin_fee: e.target.value })} /></Field></div>
        <label className="row" style={{ alignSelf: 'flex-end', height: 48 }}><Toggle on={cur.add_drop_open} onChange={v => setF({ ...cur, add_drop_open: v })} label="Add/Drop" />{tr('Add / Drop window open', 'فترة الحذف والإضافة مفتوحة')}</label></div>
      <div className="sec t12">{tr(`Example: 18 credits = ${money(18 * cur.credit_hour_rate + +cur.admin_fee, lang)}`, `مثال: ١٨ ساعة = ${money(18 * cur.credit_hour_rate + +cur.admin_fee, lang)}`)}</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Button icon="Save" disabledReason={f ? undefined : tr('No changes to save.', 'لا توجد تغييرات للحفظ.')} onClick={saveFees}>{tr('Save changes', 'حفظ التغييرات')}</Button></div></Glass>
    <Glass className="p16"><div className="t16 b" style={{ padding: '4px 8px' }}>{tr('Service catalogue', 'كتالوج الخدمات')}</div>
      {!svcs.data ? <SkeletonBlock /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Service', 'الخدمة')}</th><th>{tr('Type', 'النوع')}</th><th>{tr('Fee', 'الرسوم')}</th><th>SLA</th><th>{tr('Pickup', 'استلام')}</th><th>{tr('Status', 'الحالة')}</th><th /></tr></thead>
        <tbody>{svcs.data.map(s => <tr key={s.id}><td className="b">{pick(s, 'name')}</td><td>{s.category}</td><td>{money(s.fee, lang)}</td><td>{num(s.sla_hours)}h</td><td>{s.requires_pickup ? <Icon name="PackageCheck" className="i16" /> : '—'}</td><td><StatusBadge status={s.active ? 'ACTIVE' : 'INACTIVE'} /></td><td><Button size="sm" variant="gl" icon="Pencil" onClick={() => setEdit(s)}>{tr('Edit', 'تعديل')}</Button></td></tr>)}</tbody></table></div>}</Glass>
    {edit && <SvcForm init={edit} onClose={() => setEdit(null)} onSaved={() => { svcs.reload(); setEdit(null); toast('ok', tr('Service saved', 'تم حفظ الخدمة')) }} />}
  </>
}
function SvcForm({ init, onClose, onSaved }: { init: any; onClose: () => void; onSaved: () => void }) {
  const { tr } = useI18n(); const [f, setF] = useState(init); const [err, setErr] = useState(''); const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }))
  const go = async () => { try { await api.patch(`/api/admin/services/${f.id}`, { name: f.name, name_ar: f.name_ar, fee: +f.fee, sla_hours: +f.sla_hours, active: f.active }); onSaved() } catch (e: any) { setErr(e.message) } }
  return <Modal title={f.code} onClose={onClose} footer={<><Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button><Button onClick={go}>{tr('Save', 'حفظ')}</Button></>}>
    <Field label="Name (EN)"><input value={f.name} onChange={e => set('name', e.target.value)} /></Field><Field label="الاسم (AR)"><input dir="rtl" value={f.name_ar} onChange={e => set('name_ar', e.target.value)} /></Field>
    <div className="row g12"><Field label={tr('Fee (EGP)', 'الرسوم (جنيه)')}><input type="number" min={0} value={f.fee} onChange={e => set('fee', e.target.value)} /></Field><Field label={tr('SLA (hours)', 'المهلة (ساعات)')}><input type="number" min={1} value={f.sla_hours} onChange={e => set('sla_hours', e.target.value)} /></Field></div>
    <label className="row"><Toggle on={f.active} onChange={v => set('active', v)} label="Active" />{tr('Available to students', 'متاحة للطلاب')}</label>{err && <div className="erc t14" role="alert">{err}</div>}</Modal>
}

/* ------------------------------------------------------------ staff */
const ROLES: [string, string, string][] = [['OFFICER', 'Affairs officer', 'موظف شئون'], ['MANAGER', 'Affairs manager', 'مدير شئون'], ['ADMIN', 'Admin', 'مدير النظام']]
function Staff() {
  const { tr, lang, pick } = useI18n(); const toast = useToast(); const { data, error, loading, reload } = useAsync(() => api.get('/api/admin/staff'))
  const [add, setAdd] = useState(false); const [act, setAct] = useState<any>(null)
  if (error && !data) return <ErrorState text={error} onRetry={reload} />
  const rl = (r: string) => { const x = ROLES.find(y => y[0] === r); return x ? x[lang === 'ar' ? 2 : 1] : r }
  return <>
    <PageHead title={tr('Staff & roles', 'الموظفون والأدوار')} right={<Button icon="UserPlus" onClick={() => setAdd(true)}>{tr('New staff account', 'حساب موظف جديد')}</Button>} />
    <Glass className="p16">{loading ? <SkeletonBlock /> : <table className="tbl"><thead><tr><th>{tr('Name', 'الاسم')}</th><th>{tr('Username', 'المستخدم')}</th><th>{tr('Role', 'الدور')}</th><th>{tr('Window', 'الشباك')}</th><th>{tr('Status', 'الحالة')}</th><th /></tr></thead>
      <tbody>{data.items.map((s: any) => <tr key={s.id}><td className="b">{pick(s, 'full_name')}</td><td dir="ltr">{s.username}</td><td>{rl(s.role)}</td><td>{s.window ?? '—'}</td><td><StatusBadge status={s.locked ? 'LOCKED' : s.active ? 'ACTIVE' : 'INACTIVE'} /></td>
        <td><div className="row g4">{s.locked && <Button size="sm" variant="gl" onClick={() => setAct({ s, patch: { unlock: true }, title: tr('Unlock account?', 'فتح الحساب؟') })}>{tr('Unlock', 'فتح')}</Button>}<Button size="sm" variant={s.active ? 'dng' : 'gl'} onClick={() => setAct({ s, patch: { active: !s.active }, title: s.active ? tr('Deactivate account?', 'إيقاف الحساب؟') : tr('Activate account?', 'تفعيل الحساب؟') })}>{s.active ? tr('Deactivate', 'إيقاف') : tr('Activate', 'تفعيل')}</Button></div></td></tr>)}</tbody></table>}</Glass>
    {add && data && <NewStaff windows={data.windows} onClose={() => setAdd(false)} onSaved={() => { setAdd(false); reload(); toast('ok', tr('Account created', 'تم إنشاء الحساب')) }} />}
    {act && <ConfirmModal needReason title={act.title} confirmLabel={tr('Confirm', 'تأكيد')} onClose={() => setAct(null)} onConfirm={async reason => { await api.patch(`/api/admin/staff/${act.s.id}`, { ...act.patch, reason }); toast('ok', tr('Updated', 'تم التحديث')); reload() }} />}
  </>
}
function NewStaff({ windows, onClose, onSaved }: { windows: any[]; onClose: () => void; onSaved: () => void }) {
  const { tr, lang, pick } = useI18n(); const [f, setF] = useState<any>({ username: '', full_name: '', full_name_ar: '', role: 'OFFICER', employee_id: '', window_id: '', password: '' }); const [err, setErr] = useState('')
  const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }))
  const go = async () => { try { await api.post('/api/admin/staff', { ...f, window_id: f.window_id ? +f.window_id : null }); onSaved() } catch (e: any) { setErr(e.message) } }
  return <Modal title={tr('New staff account', 'حساب موظف جديد')} onClose={onClose} footer={<><Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button><Button onClick={go}>{tr('Create', 'إنشاء')}</Button></>}>
    <Field label={tr('Username', 'اسم المستخدم')}><input dir="ltr" value={f.username} onChange={e => set('username', e.target.value.toLowerCase())} placeholder="first.last" /></Field>
    <Field label="Full name (EN)"><input value={f.full_name} onChange={e => set('full_name', e.target.value)} /></Field><Field label="الاسم (AR)"><input dir="rtl" value={f.full_name_ar} onChange={e => set('full_name_ar', e.target.value)} /></Field>
    <div className="row g12"><Field label={tr('Role', 'الدور')}><select value={f.role} onChange={e => set('role', e.target.value)}>{ROLES.map(r => <option key={r[0]} value={r[0]}>{r[lang === 'ar' ? 2 : 1]}</option>)}</select></Field>
      {f.role === 'OFFICER' && <Field label={tr('Window', 'الشباك')}><select value={f.window_id} onChange={e => set('window_id', e.target.value)}><option value="">—</option>{windows.map(w => <option key={w.id} value={w.id}>{pick(w, 'name')}</option>)}</select></Field>}</div>
    <Field label={tr('Initial password', 'كلمة المرور المبدئية')} icon="Lock"><input type="password" autoComplete="new-password" value={f.password} onChange={e => set('password', e.target.value)} /></Field>
    <span className="sec t12">{tr('10+ characters with upper and lower case, a number and a symbol.', '١٠ أحرف أو أكثر بحروف كبيرة وصغيرة ورقم ورمز.')}</span>{err && <div className="erc t14" role="alert">{err}</div>}</Modal>
}

/* ------------------------------------------------------------ students */
function Students() {
  const { tr, num, lang } = useI18n(); const toast = useToast(); const [page, setPage] = useState(1); const [dept, setDept] = useState(''); const [search, setSearch] = useState(''); const [edit, setEdit] = useState<any>(null)
  const { data, error, loading, reload } = useAsync(() => api.get(`/api/admin/students${qs({ page, dept, search })}`), [page, dept, search])
  if (error && !data) return <ErrorState text={error} onRetry={reload} />
  return <>
    <PageHead title={tr('Student records', 'سجلات الطلاب')} sub={tr('Declare departments at Level 2, adjust credits/GPA and clear financial holds (reason required, audited).', 'تحديد القسم عند المستوى ٢ وتعديل الساعات والمعدل ورفع الإيقاف المالي (السبب مطلوب ويُسجل).')} />
    <div className="row g12 wrap"><div className="inp" style={{ width: 240 }}><Icon name="Search" className="i16" /><input aria-label="Search" placeholder={tr('ID or name…', 'الرقم أو الاسم…')} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></div>
      <div className="inp" style={{ width: 170 }}><select aria-label="Department" value={dept} onChange={e => { setDept(e.target.value); setPage(1) }}><option value="">{tr('All departments', 'كل الأقسام')}</option>{['General', 'CS', 'SE', 'IT', 'IS'].map(d => <option key={d} value={d}>{d}</option>)}</select></div></div>
    <Glass className="p16 col">{loading ? <SkeletonBlock /> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>ID</th><th>{tr('Name', 'الاسم')}</th><th>{tr('Dept', 'القسم')}</th><th>{tr('Level', 'المستوى')}</th><th>{tr('Credits', 'الساعات')}</th><th>GPA</th><th>{tr('Standing', 'الوضع')}</th><th>{tr('Finance', 'المالية')}</th><th /></tr></thead>
      <tbody>{data.items.map((s: any) => <tr key={s.id}><td dir="ltr">{s.student_id}</td><td className="b">{lang === 'ar' && s.name_ar ? s.name_ar : s.name}</td><td>{s.department}</td><td>{num(s.level)}</td><td>{num(s.completed_credits)}/144</td><td>{num(s.gpa.toFixed(2))}</td><td><StatusBadge status={s.standing} /></td><td><StatusBadge status={s.financial_clearance ? 'PAID' : 'UNPAID'} label={s.financial_clearance ? tr('Cleared', 'مخلى') : tr('Hold', 'إيقاف')} /></td><td><Button size="sm" variant="gl" icon="Pencil" onClick={() => setEdit(s)}>{tr('Edit', 'تعديل')}</Button></td></tr>)}</tbody></table></div>}
      {data && <Pagination page={page} pageSize={data.page_size} total={data.total} onPage={setPage} />}</Glass>
    {edit && <StudentForm init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast('ok', tr('Record updated', 'تم تحديث السجل')) }} />}</>
}
function StudentForm({ init, onClose, onSaved }: { init: any; onClose: () => void; onSaved: () => void }) {
  const { tr } = useI18n(); const [f, setF] = useState({ department: init.department, completed_credits: init.completed_credits, gpa: init.gpa, financial_clearance: init.financial_clearance, reason: '' }); const [err, setErr] = useState('')
  const go = async () => { try { await api.patch(`/api/admin/students/${init.id}`, { ...f, completed_credits: +f.completed_credits, gpa: +f.gpa }); onSaved() } catch (e: any) { setErr(e.message) } }
  return <Modal title={`${init.student_id} · ${init.name}`} onClose={onClose} footer={<><Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button><Button onClick={go}>{tr('Save', 'حفظ')}</Button></>}>
    <div className="row g12"><Field label={tr('Department', 'القسم')}><select value={f.department} onChange={e => setF({ ...f, department: e.target.value })}>{['General', 'CS', 'SE', 'IT', 'IS'].map(d => <option key={d}>{d}</option>)}</select></Field>
      <Field label={tr('Completed credits (0–144)', 'الساعات المنجزة (٠–١٤٤)')}><input type="number" min={0} max={144} value={f.completed_credits} onChange={e => setF({ ...f, completed_credits: e.target.value as any })} /></Field></div>
    <Field label="GPA (0–4)"><input type="number" step="0.01" min={0} max={4} value={f.gpa} onChange={e => setF({ ...f, gpa: e.target.value as any })} /></Field>
    <label className="row"><Toggle on={f.financial_clearance} onChange={v => setF({ ...f, financial_clearance: v })} label="Financial clearance" />{tr('Financially cleared', 'مخلى ماليًا')}</label>
    <Field label={tr('Reason (required)', 'السبب (مطلوب)')}><input value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>{err && <div className="erc t14" role="alert">{err}</div>}</Modal>
}

export default function AdminApp() {
  const { tr } = useI18n()
  return <StaffShell nav={NAV} title={tr('System administration', 'إدارة النظام')}>
    <Routes><Route index element={<Courses />} /><Route path="fees" element={<Fees />} /><Route path="staff" element={<Staff />} /><Route path="students" element={<Students />} />
      <Route path="audit" element={<AuditTable path="/api/admin/audit" />} /><Route path="*" element={<Navigate to="/admin" replace />} /></Routes></StaffShell>
}
