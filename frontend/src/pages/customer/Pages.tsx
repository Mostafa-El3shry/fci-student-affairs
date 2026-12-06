import { useEffect, useState } from 'react'
import { PageHead } from '../../components/Shell'
import { Button, EmptyState, Glass, Icon, StatusBadge, Tabs } from '../../components/ui'
import { api, qs } from '../../lib/api'
import { useI18n } from '../../i18n'
import { CAT_NAME, fmtDate, money } from '../../lib/labels'
import { PayModal, RequestModal, RequestTable, useStudent } from './common'

export function Payments() {
  const { tr, lang, pick } = useI18n(); const { tick, sum } = useStudent()
  const [rows, setRows] = useState<any[] | null>(null); const [pay, setPay] = useState<any>(null); const [open, setOpen] = useState<number | null>(null)
  useEffect(() => { api.get('/api/student/invoices').then(setRows).catch(() => setRows([])) }, [tick])
  const unpaid = (rows ?? []).filter(r => r.status === 'UNPAID')
  return <>
    <PageHead title={tr('Fees & payments', 'دفع المصاريف')} sub={tr('Invoices are calculated from your registered credit hours plus administrative and service fees.', 'تُحسب الفواتير من الساعات المسجلة بالإضافة إلى المصروفات الإدارية والخدمات.')} right={sum && unpaid.length > 0 && <span className="badge wn"><Icon name="Wallet" className="i16" />{tr('Due', 'مستحق')}: {money(sum.unpaid_total, lang)}</span>} />
    {!rows ? <div className="sk" style={{ height: 160 }} /> : rows.length === 0 ? <Glass className="p20"><EmptyState icon="ReceiptText" title={tr('No invoices', 'لا توجد فواتير')} /></Glass> :
      <div className="col g16">{rows.map(i => <Glass key={i.id} className="p20 col g12" style={{ borderColor: i.status === 'UNPAID' ? 'var(--warn)' : undefined }}>
        <div className="row sp wrap"><div className="row g12"><Icon name="ReceiptText" className="i24" /><div className="col" style={{ gap: 0 }}><b>{i.number}</b><span className="sec t12">{fmtDate(i.created_at, lang)} · {i.kind === 'ARREARS' ? tr('Outstanding balance', 'رصيد متأخر') : i.kind === 'REGISTRATION' ? tr('Tuition', 'مصروفات دراسية') : tr('Service fee', 'رسوم خدمة')}</span></div></div>
          <div className="row g12"><StatusBadge status={i.status} /><b className="t20">{money(i.total, lang)}</b></div></div>
        <div className="col" style={{ gap: 4 }}>{i.lines.map((l: any, k: number) => <div key={k} className="row sp t14 sec"><span>{pick(l, 'label')}</span><span>{money(l.amount, lang)}</span></div>)}</div>
        <div className="row sp wrap">{i.status === 'PAID' ? <span className="sec t12">{tr('Paid', 'سُدد')} {fmtDate(i.paid_at, lang)} · {i.method} · <span dir="ltr">{i.reference}</span></span> : <span />}
          <div className="row g12">{i.request_id && <Button size="sm" variant="gl" onClick={() => setOpen(i.request_id)}>{tr('View request', 'عرض الطلب')}</Button>}{i.status === 'UNPAID' && <Button size="sm" icon="CreditCard" onClick={() => setPay(i)}>{tr('Pay now', 'ادفع الآن')}</Button>}</div></div>
      </Glass>)}</div>}
    {pay && <PayModal invoice={pay} onClose={() => setPay(null)} onPaid={() => api.get('/api/student/invoices').then(setRows)} />}
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
  </>
}

export function Requests() {
  const { tr, lang } = useI18n(); const { tick, notifs } = useStudent()
  const [status, setStatus] = useState(''); const [category, setCategory] = useState(''); const [rows, setRows] = useState<any[] | null>(null); const [open, setOpen] = useState<number | null>(null); const [log, setLog] = useState(false); const [logRows, setLogRows] = useState<any[]>([])
  useEffect(() => { api.get('/api/student/requests' + qs({ status, category })).then(setRows).catch(() => setRows([])) }, [status, category, tick])
  useEffect(() => { if (log) api.get('/api/student/notifications?channel=ALL').then(r => setLogRows(r.items.filter((x: any) => x.channel !== 'IN_APP'))) }, [log, tick])
  return <>
    <PageHead title={tr('My requests', 'طلباتي')} right={<Tabs value={log ? 'log' : 'req'} onChange={v => setLog(v === 'log')} items={[{ id: 'req', label: tr('Requests', 'الطلبات'), icon: 'History' }, { id: 'log', label: tr('SMS & email log', 'سجل الرسائل'), icon: 'Mail' }]} />} />
    {!log ? <>
      <div className="row g12 wrap">
        <div className="inp" style={{ width: 220 }}><select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">{tr('All statuses', 'كل الحالات')}</option>{['PENDING_PAYMENT', 'SUBMITTED', 'PROCESSING', 'READY', 'COMPLETED', 'NEEDS_ACTION', 'REJECTED', 'CANCELLED'].map(s => <option key={s} value={s}>{s.replace('_', ' ').toLowerCase()}</option>)}</select></div>
        <div className="inp" style={{ width: 220 }}><select aria-label="Type" value={category} onChange={e => setCategory(e.target.value)}><option value="">{tr('All types', 'كل الأنواع')}</option>{Object.entries(CAT_NAME).map(([k, v]) => <option key={k} value={k}>{v[lang === 'ar' ? 1 : 0]}</option>)}</select></div></div>
      <Glass className="p16"><RequestTable rows={rows} onOpen={setOpen} /></Glass></> :
      <Glass className="p20 col g12"><span className="sec t14">{tr('Every Ready-for-Pickup alert is also sent by SMS and email. The demo records the messages here instead of calling a gateway.', 'يتم إرسال كل إشعار جاهزية للاستلام أيضًا برسالة SMS وبريد إلكتروني. تسجل النسخة التجريبية الرسائل هنا بدلًا من الاتصال ببوابة إرسال.')}</span>
        {logRows.length === 0 ? <EmptyState icon="MailX" title={tr('No messages yet', 'لا توجد رسائل بعد')} /> : logRows.map(n => <div key={n.id} className="pv col" style={{ gap: 4 }}><div className="row sp"><span className="badge bl"><Icon name={n.channel === 'SMS' ? 'MessageSquare' : 'Mail'} className="i16" />{n.channel}</span><span className="sec t12">{fmtDate(n.created_at, lang)}</span></div><b className="t14">{lang === 'ar' ? n.title_ar : n.title}</b><span className="sec t12">{lang === 'ar' ? n.body_ar : n.body}</span></div>)}</Glass>}
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
    <span className="sr">{notifs.unread}</span>
  </>
}
