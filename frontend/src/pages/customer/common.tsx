import { createContext, useContext, useEffect, useState } from 'react'
import { Button, ConfirmModal, EmptyState, Field, Glass, Icon, Modal, StatusBadge, Tabs, useToast } from '../../components/ui'
import { PickupCard, RequestTimeline } from '../../components/RequestParts'
import { PayloadView, CAT_ICON, fmtDate, money, svcName } from '../../lib/labels'
import { api } from '../../lib/api'
import { useI18n } from '../../i18n'

export interface Student {
  student_id: string; name: string; name_ar: string; department: string; level: number; completed_credits: number; total_credits: number; registered_credits: number
  draft_credits: number; gpa: number; standing: string; financial_clearance: boolean; unpaid_arrears: number; limits: { min: number; max: number; rule: string }
  remaining_credits: number; ready: any[]; open_requests: number; unpaid_total: number; add_drop_open: boolean
}
export const StudentCtx = createContext<{ sum: Student | null; reload: () => Promise<void>; tick: number; notifs: { items: any[]; unread: number } }>(null as any)
export const useStudent = () => useContext(StudentCtx)

/* ---------------------------------------------------------------- payment */
export function PayModal({ invoice, onClose, onPaid }: { invoice: any; onClose: () => void; onPaid?: () => void }) {
  const { tr, lang, pick } = useI18n(); const toast = useToast(); const { reload } = useStudent()
  const [method, setMethod] = useState<'CARD' | 'FAWRY' | 'EPAY'>('CARD'); const [card, setCard] = useState(''); const [exp, setExp] = useState(''); const [cvv, setCvv] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [rcpt, setRcpt] = useState<any>(null)
  const pay = async () => {
    setErr('')
    if (method === 'CARD' && (card.replace(/\D/g, '').length < 13 || !/^\d{2}\/\d{2}$/.test(exp) || cvv.length < 3)) return setErr(tr('Enter a valid card number, expiry (MM/YY) and CVV.', 'أدخل رقم بطاقة وتاريخ انتهاء (شهر/سنة) ورمز CVV صحيحًا.'))
    setBusy(true)
    try { const r = await api.post(`/api/student/invoices/${invoice.id}/pay`, { method, card_number: card }); setRcpt(r); toast('ok', tr('Payment received', 'تم استلام السداد')); await reload(); onPaid?.() }
    catch (e: any) { setErr(e.status === 402 ? tr('Card declined (simulation). Try another method.', 'تم رفض البطاقة (محاكاة). جرّب وسيلة أخرى.') : e.message) } finally { setBusy(false) }
  }
  if (rcpt) return <Modal title={tr('Payment receipt', 'إيصال السداد')} onClose={onClose} footer={<><Button variant="gl" icon="Printer" onClick={() => window.print()}>{tr('Print', 'طباعة')}</Button><Button onClick={onClose}>{tr('Done', 'تم')}</Button></>}>
    <div className="pv col g12"><div className="row sp"><b>{rcpt.receipt.receipt_no}</b><StatusBadge status="PAID" /></div>
      {[[tr('Student', 'الطالب'), `${lang === 'ar' ? rcpt.receipt.student_ar : rcpt.receipt.student} (${rcpt.receipt.student_id})`], [tr('Invoice', 'الفاتورة'), rcpt.invoice.number], [tr('Method', 'الوسيلة'), rcpt.invoice.method],
        [tr('Reference', 'المرجع'), rcpt.invoice.reference], [tr('Date', 'التاريخ'), fmtDate(rcpt.receipt.paid_at, lang)]].map(([k, v]) => <div key={k} className="row sp t14"><span className="sec">{k}</span><span dir="ltr">{v}</span></div>)}
      <div className="hr" /><div className="row sp t20 b"><span>{tr('Total paid', 'الإجمالي المسدد')}</span><span>{money(rcpt.invoice.total, lang)}</span></div></div>
    <div className="okc t14 row"><Icon name="Unlock" className="i16" />{tr('Your request moves to Student Affairs review. We will alert you when it is ready.', 'سينتقل طلبك لمراجعة شئون الطلاب وسنخطرك عند جاهزيته.')}</div></Modal>
  return <Modal title={tr('Pay fees', 'دفع المصاريف')} onClose={onClose} footer={<><Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button><Button icon="Lock" loading={busy} onClick={pay}>{tr('Pay', 'سداد')} {money(invoice.total, lang)}</Button></>}>
    <div className="pv col g4">{invoice.lines.map((l: any, i: number) => <div key={i} className="row sp t14"><span>{pick(l, 'label')}</span><span>{money(l.amount, lang)}</span></div>)}<div className="hr" /><div className="row sp b"><span>{invoice.number}</span><span>{money(invoice.total, lang)}</span></div></div>
    <Tabs value={method} onChange={setMethod} items={[{ id: 'CARD', label: tr('Card', 'بطاقة'), icon: 'CreditCard' }, { id: 'FAWRY', label: 'Fawry', icon: 'Store' }, { id: 'EPAY', label: tr('e-Payment', 'دفع إلكتروني'), icon: 'Smartphone' }]} />
    {method === 'CARD' ? <div className="col g12">
      <Field label={tr('Card number', 'رقم البطاقة')} icon="CreditCard"><input inputMode="numeric" dir="ltr" placeholder="4242 4242 4242 4242" value={card} onChange={e => setCard(e.target.value.replace(/[^\d ]/g, '').slice(0, 23))} /></Field>
      <div className="row g12"><Field label="MM/YY"><input dir="ltr" placeholder="12/28" value={exp} onChange={e => setExp(e.target.value.slice(0, 5))} /></Field><Field label="CVV"><input dir="ltr" inputMode="numeric" type="password" value={cvv} onChange={e => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))} /></Field></div>
      <span className="sec t12">{tr('Simulation: no real charge is made. A card ending in 0002 is declined.', 'محاكاة: لا يتم خصم أي مبلغ. البطاقة المنتهية بـ 0002 يتم رفضها.')}</span></div>
      : <div className="pv t14">{method === 'FAWRY' ? tr('A Fawry reference is generated and the payment is confirmed instantly in this simulation.', 'يتم إنشاء رقم مرجع فوري ويتم تأكيد السداد فورًا في هذه المحاكاة.') : tr('You will be redirected to the e-payment gateway (simulated) and returned with a confirmation.', 'سيتم تحويلك لبوابة الدفع الإلكتروني (محاكاة) ثم العودة بتأكيد السداد.')}</div>}
    {err && <div className="erc t14" role="alert">{err}</div>}</Modal>
}

/* ---------------------------------------------------------------- request detail */
export function RequestModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged?: () => void }) {
  const { tr, lang, pick } = useI18n(); const toast = useToast(); const { reload } = useStudent()
  const [r, setR] = useState<any>(null); const [pay, setPay] = useState(false); const [cancel, setCancel] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  const load = () => api.get(`/api/student/requests/${id}`).then(setR).catch(e => toast('er', e.message))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [id])
  const act = async (path: string, body?: any, msg?: string) => { setBusy(true); try { setR(await api.post(`/api/student/requests/${id}/${path}`, body)); if (msg) toast('ok', msg); await reload(); onChanged?.() } catch (e: any) { toast('er', e.message) } finally { setBusy(false) } }
  if (!r) return <Modal title="…" onClose={onClose}><div className="sk" style={{ height: 120 }} /></Modal>
  return <Modal wide title={`${r.number} · ${svcName(r, lang)}`} onClose={onClose}>
    <div className="row g12 wrap"><StatusBadge status={r.status} /><span className="sec t12">{fmtDate(r.created_at, lang)}</span>{r.fee > 0 && <span className="badge">{money(r.fee, lang)}</span>}</div>
    {r.status === 'READY' && <PickupCard r={r} />}
    {r.status === 'PENDING_PAYMENT' && r.invoice && <div className="row sp pv"><span className="t14"><Icon name="Wallet" className="i16" /> {tr('Pay the fee to submit this request.', 'سدد الرسوم لتقديم هذا الطلب.')}</span><Button size="sm" icon="CreditCard" onClick={() => setPay(true)}>{tr('Pay now', 'ادفع الآن')}</Button></div>}
    {r.response && <div className="pv col" style={{ gap: 4 }}><span className="lbl">{r.category === 'COMPLAINT' ? tr('Student Affairs response', 'رد شئون الطلاب') : tr('Note from Student Affairs', 'ملاحظة من شئون الطلاب')}</span><span style={{ whiteSpace: 'pre-wrap' }}>{r.response}</span></div>}
    <PayloadView r={r} />
    <RequestTimeline r={r} />
    {r.status === 'NEEDS_ACTION' && <label className="col"><span className="lbl">{tr('Your reply / corrected details', 'ردك / البيانات المصححة')}</span><div className="inp area"><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} /></div></label>}
    <div className="row g12 wrap" style={{ justifyContent: 'flex-end' }}>
      {r.status === 'NEEDS_ACTION' && <Button icon="Send" loading={busy} onClick={() => act('resubmit', { note }, tr('Resubmitted', 'تمت إعادة التقديم'))}>{tr('Resubmit', 'إعادة التقديم')}</Button>}
      {['PENDING_PAYMENT', 'SUBMITTED', 'NEEDS_ACTION'].includes(r.status) && <Button variant="gl" icon="XCircle" onClick={() => setCancel(true)}>{tr('Cancel request', 'إلغاء الطلب')}</Button>}
    </div>
    {pay && r.invoice && <PayModal invoice={r.invoice} onClose={() => setPay(false)} onPaid={() => { load(); onChanged?.() }} />}
    {cancel && <ConfirmModal danger title={tr('Cancel this request?', 'إلغاء هذا الطلب؟')} body={tr('Unpaid invoices are voided and your cart is restored.', 'سيتم إلغاء الفواتير غير المسددة واستعادة سلة المواد.')} confirmLabel={tr('Yes, cancel', 'نعم، إلغاء')} onConfirm={async () => { await act('cancel', {}, tr('Request cancelled', 'تم إلغاء الطلب')) }} onClose={() => setCancel(false)} />}
    <span className="sr">{pick(r, 'service')}</span>
  </Modal>
}

export function RequestTable({ rows, onOpen, empty }: { rows: any[] | null; onOpen: (id: number) => void; empty?: string }) {
  const { tr, lang } = useI18n()
  if (!rows) return <div className="sk" style={{ height: 120 }} />
  if (!rows.length) return <EmptyState icon="Inbox" title={empty || tr('No requests yet', 'لا توجد طلبات بعد')} />
  return <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>{tr('Number', 'الرقم')}</th><th>{tr('Service', 'الخدمة')}</th><th>{tr('Date', 'التاريخ')}</th><th>{tr('Status', 'الحالة')}</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id} className={`clk ${r.status === 'READY' ? 'hl' : ''}`} onClick={() => onOpen(r.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') onOpen(r.id) }}>
      <td className="b"><span className="row"><Icon name={CAT_ICON[r.category]} className="i16" />{r.number}</span></td><td>{svcName(r, lang)}</td><td className="sec">{fmtDate(r.created_at, lang)}</td><td><StatusBadge status={r.status} /></td></tr>)}</tbody></table></div>
}

export const Section = ({ icon, title, children, right }: { icon: any; title: string; children: React.ReactNode; right?: React.ReactNode }) =>
  <Glass className="p20 col g16"><div className="row sp wrap"><div className="row t16 b"><Icon name={icon} />{title}</div>{right}</div>{children}</Glass>
