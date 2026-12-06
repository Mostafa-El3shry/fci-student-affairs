import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead } from '../../components/Shell'
import { Button, Field, Glass, Icon, StatusBadge, Toggle, useToast } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../i18n'
import { COMPLAINT_CATS, FILE_ITEMS, money } from '../../lib/labels'
import { RequestModal, RequestTable, Section, useStudent } from './common'

function useMine(category: string) {
  const { tick } = useStudent(); const [rows, setRows] = useState<any[] | null>(null)
  useEffect(() => { api.get(`/api/student/requests?category=${category}`).then(setRows).catch(() => setRows([])) }, [category, tick])
  return rows
}
const Hold = () => { const { tr } = useI18n(); const { sum } = useStudent(); return sum && !sum.financial_clearance ? <Glass className="p16 row sp wrap" style={{ borderColor: 'var(--err)' }} role="alert"><span className="row erc b"><Icon name="Lock" />{tr('Locked until your outstanding balance is paid.', 'متوقفة حتى سداد الرصيد المستحق.')}</span><Link to="/student/payments" className="btn sm pri">{tr('Pay now', 'ادفع الآن')}</Link></Glass> : null }
const done = (toast: any, tr: any, r: any) => toast('ok', r.status === 'PENDING_PAYMENT' ? tr('Request created — pay the fee to submit it.', 'تم إنشاء الطلب — سدد الرسوم لتقديمه.') : tr('Request submitted to Student Affairs.', 'تم تقديم الطلب لشئون الطلاب.'))

/* ------------------------------------------------------------ file submission */
export function FileSubmission() {
  const { tr, lang } = useI18n(); const toast = useToast(); const { reload } = useStudent(); const rows = useMine('FILE')
  const [c, setC] = useState<Record<string, boolean>>({ national_id: false, hs_certificate: false, birth_certificate: false, nomination_card: false, military_status: false })
  const [na, setNa] = useState(false); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<number | null>(null)
  const missing = ['national_id', 'hs_certificate', 'birth_certificate'].filter(k => !c[k])
  const submit = async () => {
    setBusy(true)
    try { const checklist = Object.fromEntries(FILE_ITEMS.map(([k]) => [k, k === 'military_status' && na ? 'NA' : c[k] ? 'SUBMITTED' : 'MISSING'])); const r = await api.post('/api/student/requests/file-submission', { checklist, notes }); done(toast, tr, r); await reload(); setOpen(r.id) }
    catch (e: any) { toast('er', e.message) } finally { setBusy(false) }
  }
  const hasOpen = rows?.some(r => ['SUBMITTED', 'PROCESSING', 'READY', 'NEEDS_ACTION'].includes(r.status))
  return <>
    <PageHead title={tr('Admission file submission', 'تقديم ملف القبول')} sub={tr('For new students. Tick each document you are submitting; Student Affairs verifies the originals when you collect your stamped receipt.', 'للطلاب الجدد. حدد كل مستند تقدمه؛ تتحقق شئون الطلاب من الأصول عند استلام الإيصال المختوم.')} />
    <div className="row top-a g16 wrap">
      <Section icon="ClipboardCheck" title={tr('Document checklist', 'قائمة المستندات')}>
        <div className="col g12">{FILE_ITEMS.map(([k, en, ar]) => <div key={k} className="chk"><Icon name="FileCheck2" className="i16" /><span className="f1">{lang === 'ar' ? ar : en}{['national_id', 'hs_certificate', 'birth_certificate'].includes(k) && <span className="erc"> *</span>}</span>
          {k === 'military_status' && <label className="row t12 sec"><input type="checkbox" checked={na} onChange={e => setNa(e.target.checked)} />{tr('Not applicable', 'لا ينطبق')}</label>}
          <Toggle on={k === 'military_status' && na ? false : c[k]} onChange={v => setC(s => ({ ...s, [k]: v }))} label={en} /></div>)}</div>
        <Field label={tr('Notes (optional)', 'ملاحظات (اختياري)')}><input value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} /></Field>
        <Button icon="Send" loading={busy} disabledReason={hasOpen ? tr('You already have an open file submission.', 'لديك تقديم ملف مفتوح بالفعل.') : missing.length ? tr('National ID, high-school certificate and birth certificate are mandatory.', 'بطاقة الرقم القومي وشهادة الثانوية وشهادة الميلاد مطلوبة.') : undefined} onClick={submit}>{tr('Submit file', 'تقديم الملف')}</Button></Section>
      <Section icon="History" title={tr('Tracking', 'المتابعة')}><RequestTable rows={rows} onOpen={setOpen} /></Section></div>
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
  </>
}

/* ------------------------------------------------------------ withdrawal / transfer */
export function Withdrawal() {
  const { tr, lang } = useI18n(); const toast = useToast(); const { reload } = useStudent(); const rows = useMine('WITHDRAWAL')
  const [kind, setKind] = useState<'WITHDRAW' | 'TRANSFER'>('WITHDRAW'); const [target, setTarget] = useState(''); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<number | null>(null)
  const submit = async () => { setBusy(true); try { const r = await api.post('/api/student/requests/withdrawal', { kind, target, reason }); done(toast, tr, r); setReason(''); setTarget(''); await reload(); setOpen(r.id) } catch (e: any) { toast('er', e.message) } finally { setBusy(false) } }
  const hasOpen = rows?.some(r => ['PENDING_PAYMENT', 'SUBMITTED', 'PROCESSING', 'READY', 'NEEDS_ACTION'].includes(r.status))
  return <>
    <PageHead title={tr('File withdrawal / transfer', 'سحب ملف / تحويل')} sub={tr('Requires library, lab and financial clearance before the file can be released.', 'يتطلب إخلاء طرف المكتبة والمعامل والإدارة المالية قبل تسليم الملف.')} />
    <Hold />
    <div className="row top-a g16 wrap">
      <Section icon="FolderOutput" title={tr('New request', 'طلب جديد')}>
        <div className="row g12 wrap">{([['WITHDRAW', tr('Withdraw file', 'سحب الملف')], ['TRANSFER', tr('Transfer to another institution', 'تحويل لجهة أخرى')]] as const).map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}</div>
        {kind === 'TRANSFER' && <Field label={tr('Target institution', 'الجهة المحول إليها')} icon="Building"><input value={target} onChange={e => setTarget(e.target.value)} /></Field>}
        <label className="col"><span className="lbl">{tr('Reason', 'السبب')}</span><div className="inp area"><textarea rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></div></label>
        <div className="t12 sec row"><Icon name="Info" className="i16" />{tr('Service fee: EGP 100 · Library and lab clearance are confirmed by Student Affairs.', 'رسوم الخدمة: ١٠٠ جنيه · يتم تأكيد إخلاء المكتبة والمعامل بواسطة شئون الطلاب.')}</div>
        <Button icon="Send" loading={busy} disabledReason={!(sum_ok(useStudent().sum)) ? tr('Locked: outstanding balance.', 'متوقف: يوجد رصيد مستحق.') : hasOpen ? tr('You already have an open withdrawal request.', 'لديك طلب سحب مفتوح.') : reason.trim().length < 5 ? tr('Write a short reason.', 'اكتب سببًا مختصرًا.') : undefined} onClick={submit}>{tr('Submit request', 'تقديم الطلب')}</Button></Section>
      <Section icon="History" title={tr('Tracking', 'المتابعة')}><RequestTable rows={rows} onOpen={setOpen} /></Section></div>
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
    <span className="sr">{lang}</span>
  </>
}
const sum_ok = (s: any) => !s || s.financial_clearance

/* ------------------------------------------------------------ complaints */
export function Complaints() {
  const { tr, lang } = useI18n(); const toast = useToast(); const { reload } = useStudent(); const rows = useMine('COMPLAINT')
  const [cat, setCat] = useState('REGISTRATION'); const [subject, setSubject] = useState(''); const [desc, setDesc] = useState(''); const [file, setFile] = useState(''); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<number | null>(null)
  const submit = async () => { setBusy(true); try { const r = await api.post('/api/student/requests/complaint', { category: cat, subject, description: desc, attachment_name: file }); done(toast, tr, r); setSubject(''); setDesc(''); setFile(''); await reload(); setOpen(r.id) } catch (e: any) { toast('er', e.message) } finally { setBusy(false) } }
  return <>
    <PageHead title={tr('Complaints', 'الشكاوى')} sub={tr('Student Affairs responds in writing — no visit needed.', 'تقوم شئون الطلاب بالرد كتابةً — لا حاجة للزيارة.')} />
    <div className="row top-a g16 wrap">
      <Section icon="MessageSquareWarning" title={tr('New complaint', 'شكوى جديدة')}>
        <Field label={tr('Category', 'التصنيف')} icon="Tags"><select value={cat} onChange={e => setCat(e.target.value)}>{COMPLAINT_CATS.map(([k, en, ar]) => <option key={k} value={k}>{lang === 'ar' ? ar : en}</option>)}</select></Field>
        <Field label={tr('Subject', 'الموضوع')} icon="Type"><input maxLength={120} value={subject} onChange={e => setSubject(e.target.value)} /></Field>
        <label className="col"><span className="lbl">{tr('Description', 'الوصف')}</span><div className="inp area"><textarea rows={5} maxLength={2000} value={desc} onChange={e => setDesc(e.target.value)} /></div></label>
        <label className="chip" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}><Icon name="Paperclip" className="i16" />{file || tr('Attach a file (optional)', 'إرفاق ملف (اختياري)')}<input type="file" hidden accept=".pdf,.png,.jpg,.jpeg" onChange={e => setFile(e.target.files?.[0]?.name ?? '')} /></label>
        <Button icon="Send" loading={busy} disabledReason={subject.trim().length < 3 ? tr('Add a subject.', 'أضف موضوعًا.') : desc.trim().length < 10 ? tr('Describe the problem (10+ characters).', 'اشرح المشكلة (١٠ أحرف على الأقل).') : undefined} onClick={submit}>{tr('Submit complaint', 'تقديم الشكوى')}</Button></Section>
      <Section icon="History" title={tr('My complaints', 'شكاواي')}><RequestTable rows={rows} onOpen={setOpen} /></Section></div>
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
  </>
}

/* ------------------------------------------------------------ official documents */
const DOCS = [['ENROLLMENT_PROOF', 'FileBadge'], ['TRANSCRIPT', 'ScrollText'], ['DEPT_AFFILIATION', 'Building2'], ['GRAD_CLEARANCE', 'GraduationCap']] as const
export function Documents() {
  const { tr, lang, pick } = useI18n(); const toast = useToast(); const { sum, reload } = useStudent(); const rows = useMine('DOCUMENT')
  const [svcs, setSvcs] = useState<any[]>([]); const [code, setCode] = useState('ENROLLMENT_PROOF'); const [target, setTarget] = useState(''); const [language, setLanguage] = useState<'AR' | 'EN'>('AR'); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<number | null>(null)
  useEffect(() => { api.get('/api/student/services').then(setSvcs).catch(() => {}) }, [])
  const sel = svcs.find(s => s.code === code)
  const why = !sum ? undefined : code === 'GRAD_CLEARANCE' && sum.completed_credits < sum.total_credits ? tr(`Requires ${sum.total_credits} completed credits (you have ${sum.completed_credits}).`, `تتطلب ${sum.total_credits} ساعة منجزة (لديك ${sum.completed_credits}).`)
    : code === 'DEPT_AFFILIATION' && sum.department === 'General' ? tr('Available after you join CS, SE, IT or IS.', 'متاحة بعد الالتحاق بأحد أقسام CS أو SE أو IT أو IS.')
    : !sum.financial_clearance ? tr('Locked: outstanding balance.', 'متوقف: يوجد رصيد مستحق.') : target.trim().length < 2 ? tr('Enter the entity the document is addressed to.', 'أدخل الجهة الموجه إليها المستند.') : undefined
  const submit = async () => { setBusy(true); try { const r = await api.post('/api/student/requests/document', { service_code: code, target_entity: target, language }); done(toast, tr, r); setTarget(''); await reload(); setOpen(r.id) } catch (e: any) { toast('er', e.message) } finally { setBusy(false) } }
  return <>
    <PageHead title={tr('Official statements & certificates', 'الإفادات والشهادات الرسمية')} sub={tr('Pay the small fee, then collect the stamped document from Student Affairs when it is ready.', 'سدد الرسوم ثم استلم المستند المختوم من شئون الطلاب عند جاهزيته.')} />
    <Hold />
    <div className="cardrow">{DOCS.map(([k, ic]) => { const s = svcs.find(x => x.code === k); return <button key={k} className={`glass p16 row g12 ${code === k ? 'hl' : ''}`} onClick={() => setCode(k)} style={{ textAlign: 'start', color: '#fff', cursor: 'pointer', borderColor: code === k ? 'var(--blue)' : undefined, borderWidth: code === k ? 2 : 1 }}>
      <Icon name={ic} className="i32" /><span className="col f1" style={{ gap: 2 }}><b>{s ? pick(s, 'name') : k}</b><span className="sec t12">{s ? money(s.fee, lang) : ''}{s ? ` · ~${s.sla_hours}h` : ''}</span></span></button> })}</div>
    <div className="row top-a g16 wrap">
      <Section icon="FilePlus2" title={tr('Request details', 'تفاصيل الطلب')}>
        <Field label={tr('Addressed to (entity)', 'الجهة الموجه إليها')} icon="Landmark"><input value={target} maxLength={120} onChange={e => setTarget(e.target.value)} placeholder={tr('e.g. embassy, employer, scholarship office', 'مثال: سفارة، جهة عمل، مكتب منح')} /></Field>
        <div className="col" style={{ gap: 6 }}><span className="lbl">{tr('Document language', 'لغة المستند')}</span><div className="row g12">{(['AR', 'EN'] as const).map(l => <button key={l} className={`chip ${language === l ? 'on' : ''}`} onClick={() => setLanguage(l)}>{l === 'AR' ? 'العربية' : 'English'}</button>)}</div></div>
        <div className="pv row sp t14"><span>{sel ? pick(sel, 'name') : ''}</span><b>{sel ? money(sel.fee, lang) : ''}</b></div>
        <Button icon="Send" loading={busy} disabledReason={why} onClick={submit}>{tr('Request & continue to payment', 'طلب والانتقال للسداد')}</Button></Section>
      <Section icon="History" title={tr('My document requests', 'طلبات الإفادات')}><RequestTable rows={rows} onOpen={setOpen} /></Section></div>
    {open && <RequestModal id={open} onClose={() => setOpen(null)} />}
    <span className="sr"><StatusBadge status="READY" /></span>
  </>
}
