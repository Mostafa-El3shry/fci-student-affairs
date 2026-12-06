import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead } from '../../components/Shell'
import { Button, ConfirmModal, EmptyState, Glass, Icon, StatusBadge, useToast } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../i18n'
import { DEPT_NAME, money, useRule } from '../../lib/labels'
import { RequestModal, useStudent } from './common'

export function Register() {
  const { tr, lang, pick, num } = useI18n(); const toast = useToast(); const rule = useRule(); const { sum, reload, tick } = useStudent()
  const [courses, setCourses] = useState<any[] | null>(null); const [reg, setReg] = useState<any>(null)
  const [dept, setDept] = useState(''); const [level, setLevel] = useState(0); const [q, setQ] = useState('')
  const [cart, setCart] = useState<string[]>([]); const [report, setReport] = useState<any>(null); const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<number | null>(null); const [drop, setDrop] = useState<any>(null); const [addDrop, setAddDrop] = useState<any>(null)
  const initial = useRef(false)

  const load = useCallback(async () => {
    const [c, r] = await Promise.all([api.get('/api/student/courses'), api.get('/api/student/registration')])
    setCourses(c); setReg(r)
    if (!initial.current) { initial.current = true; setCart(r.draft); setReport(r.report) }
  }, [])
  useEffect(() => { load().catch(e => toast('er', e.message)) }, [load, tick, toast])

  const registered: any[] = reg?.registered ?? []; const pending: any[] = reg?.pending ?? []
  const held = registered.length + pending.length > 0
  const byCode = useMemo(() => Object.fromEntries((courses ?? []).map(c => [c.code, c])), [courses])
  const cartCredits = cart.reduce((a, c) => a + (byCode[c]?.credits ?? 0), 0)
  const heldCredits = [...registered, ...pending].reduce((a, c) => a + c.credits, 0)
  const lim = sum?.limits ?? { min: 12, max: 18 }
  const total = held ? heldCredits : cartCredits
  const rates = reg?.rates ?? { credit_hour_rate: 350, admin_fee: 150 }

  const save = async (codes: string[]) => {
    setCart(codes)
    try { setReport(await api.put('/api/student/registration/draft', { codes })) } catch (e: any) { toast('er', e.message) }
  }
  const toggle = (code: string) => save(cart.includes(code) ? cart.filter(c => c !== code) : [...cart, code])
  const submit = async () => {
    setBusy(true)
    try { const r = await api.post('/api/student/registration/submit'); toast('ok', tr('Registration submitted — pay the invoice to send it for approval.', 'تم تقديم التسجيل — سدد الفاتورة لإرساله للاعتماد.')); await reload(); await load(); setOpen(r.id) }
    catch (e: any) { toast('er', e.message) } finally { setBusy(false) }
  }
  const sendAddDrop = async (action: 'ADD' | 'DROP', code: string, reason: string) => { const r = await api.post('/api/student/requests/add-drop', { action, code, reason }); toast('ok', tr('Request sent to Student Affairs', 'تم إرسال الطلب لشئون الطلاب')); await reload(); setOpen(r.id) }

  const rows = (courses ?? []).filter(c => (!dept || c.department === dept) && (!level || c.level === level) && (!q || (c.code + c.name + c.name_ar).toLowerCase().includes(q.toLowerCase())))
  const completePct = sum ? Math.min(100, Math.round((sum.completed_credits + total) / sum.total_credits * 100)) : 0
  const errs: any[] = held ? [] : (report?.errors ?? [])
  const financial = errs.some(e => e.rule === 'FINANCIAL_HOLD')

  const action = (c: any) => {
    const why = c.blocked?.length ? c.blocked.map(rule).join(' · ') : undefined
    if (['PASSED'].includes(c.status)) return <StatusBadge status="PASSED" />
    if (c.status === 'PENDING') return <StatusBadge status="PENDING" />
    if (c.status === 'REGISTERED') return <Button size="sm" variant="gl" icon="Minus" disabledReason={!sum?.add_drop_open ? tr('The Add / Drop window is closed.', 'فترة الحذف والإضافة مغلقة.') : undefined} onClick={() => setDrop(c)}>{tr('Request drop', 'طلب حذف')}</Button>
    if (held) return <Button size="sm" variant="gl" icon="Plus" disabledReason={!sum?.add_drop_open ? tr('The Add / Drop window is closed.', 'فترة الحذف والإضافة مغلقة.') : why} onClick={() => setAddDrop(c)}>{tr('Request add', 'طلب إضافة')}</Button>
    const inCart = cart.includes(c.code)
    return <Button size="sm" variant={inCart ? 'pri' : 'gl'} icon={inCart ? 'Check' : 'Plus'} disabledReason={!inCart ? why : undefined} onClick={() => toggle(c.code)}>{inCart ? tr('In cart', 'في السلة') : tr('Add', 'إضافة')}</Button>
  }

  return <>
    <PageHead title={tr('Course registration', 'تسجيل المواد')} sub={tr('Prerequisites, department, level and credit-hour limits are checked automatically.', 'يتم التحقق تلقائيًا من المتطلبات السابقة والقسم والمستوى وحدود الساعات.')} />
    <Glass className="p20 col g12">
      <div className="row sp wrap"><div className="row g16 wrap"><div className="stat"><span className="lbl">{tr('This semester', 'هذا الفصل')}</span><span className="t28 b" style={{ color: total > lim.max || (total < lim.min && total > 0) ? 'var(--err)' : total >= lim.min ? 'var(--ok)' : undefined }}>{num(total)} <span className="sec t16">{tr('credits', 'ساعة')}</span></span></div>
        <div className="stat"><span className="lbl">{tr('Allowed load', 'العبء المسموح')}</span><span className="t20 b">{num(lim.min)}–{num(lim.max)}</span></div>
        <div className="stat"><span className="lbl">{tr('Degree', 'الدرجة')}</span><span className="t20 b">{num((sum?.completed_credits ?? 0) + total)} / {num(sum?.total_credits ?? 144)}</span></div></div>
        <div className="row g12 wrap">{sum && <StatusBadge status={sum.standing} />}{sum?.standing === 'ACADEMIC_WARNING' && <span className="badge er">{tr('Max 12 credits', 'الحد الأقصى ١٢ ساعة')}</span>}{lim.max === 21 && <span className="badge ok">{tr('Up to 21 credits', 'حتى ٢١ ساعة')}</span>}</div></div>
      <div className="bar" style={{ height: 10 }} role="progressbar" aria-valuenow={completePct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${completePct}%` }} /></div>
      {financial && <div className="row erc t14" role="alert"><Icon name="Lock" className="i16" />{tr('Registration is locked: outstanding balance.', 'التسجيل متوقف: يوجد رصيد مستحق.')} <Link to="/customer/payments" style={{ textDecoration: 'underline' }}>{tr('Pay now', 'ادفع الآن')}</Link></div>}
    </Glass>

    {held && <Glass className="p20 col g12"><div className="row sp wrap"><span className="t16 b"><Icon name="BookCheck" className="i16" /> {tr('Your semester registration', 'تسجيلك لهذا الفصل')}</span>{reg?.open_request && <Button size="sm" variant="gl" onClick={() => setOpen(reg.open_request.id)}>{reg.open_request.number} · <StatusBadge status={reg.open_request.status} /></Button>}</div>
      <div className="row wrap g12">{[...registered.map(c => ({ ...c, st: 'REGISTERED' })), ...pending.map(c => ({ ...c, st: 'PENDING' }))].map(c => <span key={c.code} className={`badge ${c.st === 'REGISTERED' ? 'ok' : 'wn'}`}>{c.code} · {pick(c, 'name')} · {num(c.credits)}</span>)}</div>
      <span className="sec t12">{tr('Changes to an approved registration go through an Add / Drop request, approved by Student Affairs.', 'تغيير التسجيل المعتمد يتم عبر طلب حذف / إضافة بموافقة شئون الطلاب.')}</span></Glass>}

    <div className="row g12 wrap">
      <div className="inp" style={{ width: 240 }}><Icon name="Search" className="i16" /><input aria-label="Search" placeholder={tr('Search code or name…', 'بحث بالكود أو الاسم…')} value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="inp" style={{ width: 210 }}><select aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}><option value="">{tr('All departments', 'كل الأقسام')}</option>{['GEN', 'CS', 'SE', 'IT', 'IS'].map(d => <option key={d} value={d}>{d} · {DEPT_NAME[d][lang === 'ar' ? 1 : 0]}</option>)}</select></div>
      <div className="inp" style={{ width: 160 }}><select aria-label="Level" value={level} onChange={e => setLevel(+e.target.value)}><option value={0}>{tr('All levels', 'كل المستويات')}</option>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{tr(`Level ${l}`, `المستوى ${num(l)}`)}</option>)}</select></div>
      {sum && sum.department !== 'General' && dept !== sum.department && <button className="chip" onClick={() => setDept(sum.department)}><Icon name="Filter" className="i16" />{tr('My department', 'قسمي')} ({sum.department})</button>}
    </div>

    <div className="row top-a g16 wrap">
      <Glass className="p16 f1" style={{ minWidth: 520 }}>{!courses ? <div className="sk" style={{ height: 200 }} /> : rows.length === 0 ? <EmptyState icon="SearchX" title={tr('No matching courses', 'لا توجد مواد مطابقة')} /> :
        <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Code', 'الكود')}</th><th>{tr('Course', 'المادة')}</th><th>{tr('Cr.', 'س.م')}</th><th>{tr('Lvl', 'م')}</th><th>{tr('Dept', 'القسم')}</th><th>{tr('Prerequisites', 'المتطلبات')}</th><th /></tr></thead>
          <tbody>{rows.map(c => <tr key={c.code} className={cart.includes(c.code) ? 'hl' : ''}><td className="b" dir="ltr">{c.code}</td><td className="wrapc">{pick(c, 'name')}{c.elective && <span className="badge" style={{ marginInlineStart: 6 }}>{tr('Elective', 'اختياري')}</span>}</td><td>{num(c.credits)}</td><td>{num(c.level)}</td><td><span className="badge bl">{c.department}</span></td>
            <td className="sec t12" dir="ltr">{c.prerequisites.length ? c.prerequisites.join(', ') : '—'}</td><td>{action(c)}</td></tr>)}</tbody></table></div>}</Glass>

      {!held && <Glass className="p20 col g12" style={{ width: 340, maxWidth: '100%' }}>
        <div className="row sp"><span className="t16 b"><Icon name="ShoppingCart" className="i16" /> {tr('Registration cart', 'سلة التسجيل')}</span><span className="badge bl">{num(cartCredits)} {tr('cr.', 'س')}</span></div>
        {cart.length === 0 ? <span className="sec t14">{tr('Add courses from the catalogue.', 'أضف مواد من الكتالوج.')}</span> : cart.map(c => <div key={c} className="row sp t14"><span>{c} · {byCode[c] ? pick(byCode[c], 'name') : ''}</span><button className="ib sm" aria-label="Remove" onClick={() => toggle(c)}><Icon name="X" className="i16" /></button></div>)}
        {errs.filter(e => e.rule !== 'FINANCIAL_HOLD').length > 0 && cart.length > 0 && <div className="col" style={{ gap: 4 }} role="alert">{errs.filter(e => e.rule !== 'FINANCIAL_HOLD').map((e, i) => <span key={i} className="erc t12 row" style={{ alignItems: 'flex-start' }}><Icon name="AlertCircle" className="i16" />{e.code ? `${e.code}: ` : ''}{rule(e)}</span>)}</div>}
        <div className="hr" />
        <div className="col t14" style={{ gap: 4 }}><div className="row sp"><span className="sec">{tr(`Tuition (${cartCredits} × ${rates.credit_hour_rate})`, `المصروفات (${num(cartCredits)} × ${num(rates.credit_hour_rate)})`)}</span><span>{money(cartCredits * rates.credit_hour_rate, lang)}</span></div>
          <div className="row sp"><span className="sec">{tr('Admin & service fees', 'مصروفات إدارية وخدمات')}</span><span>{money(rates.admin_fee, lang)}</span></div>
          <div className="row sp b t16"><span>{tr('Estimated total', 'الإجمالي المتوقع')}</span><span>{money(cartCredits * rates.credit_hour_rate + (cart.length ? rates.admin_fee : 0), lang)}</span></div></div>
        <Button block icon="Send" loading={busy} disabledReason={cart.length === 0 ? tr('Add at least one course.', 'أضف مادة واحدة على الأقل.') : errs.length ? tr('Fix the rule violations above first.', 'عالج مخالفات القواعد أعلاه أولًا.') : undefined} onClick={submit}>{tr('Submit & continue to payment', 'تقديم والانتقال للسداد')}</Button>
      </Glass>}
    </div>

    {open && <RequestModal id={open} onClose={() => setOpen(null)} onChanged={load} />}
    {drop && <ConfirmModal needReason danger title={tr(`Drop ${drop.code}?`, `حذف ${drop.code}؟`)} body={tr('Student Affairs must approve the drop. Your load cannot fall below the minimum.', 'يجب أن توافق شئون الطلاب على الحذف. لا يمكن أن يقل العبء عن الحد الأدنى.')} confirmLabel={tr('Send drop request', 'إرسال طلب الحذف')} onConfirm={r => sendAddDrop('DROP', drop.code, r)} onClose={() => setDrop(null)} />}
    {addDrop && <ConfirmModal needReason title={tr(`Add ${addDrop.code}?`, `إضافة ${addDrop.code}؟`)} body={tr('Student Affairs must approve the addition. Rules are checked again at approval.', 'يجب أن توافق شئون الطلاب على الإضافة. تتم مراجعة القواعد مجددًا عند الاعتماد.')} confirmLabel={tr('Send add request', 'إرسال طلب الإضافة')} onConfirm={r => sendAddDrop('ADD', addDrop.code, r)} onClose={() => setAddDrop(null)} />}
  </>
}
