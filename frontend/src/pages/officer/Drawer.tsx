import { useEffect, useState } from 'react'
import { Button, Glass, Icon, IconButton, StatusBadge, Toggle, useToast } from '../../components/ui'
import { PickupCard, RequestTimeline } from '../../components/RequestParts'
import { PayloadView, Dept, FILE_ITEMS, fmtDate, money, svcName } from '../../lib/labels'
import { api } from '../../lib/api'
import { useI18n } from '../../i18n'

const CHECK: Record<string, [string, string]> = { payment: ['Fee paid', 'تم سداد الرسوم'], financial: ['Financial clearance', 'الإخلاء المالي'], prerequisites: ['Prerequisites, department & level', 'المتطلبات والقسم والمستوى'], load: ['Credit-hour load within limits', 'العبء ضمن الحدود'] }

export function RequestDrawer({ id, onClose, onChanged, windows }: { id: number; onClose: () => void; onChanged: () => void; windows: any[] }) {
  const { tr, lang, num, pick } = useI18n(); const toast = useToast()
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(''); const [win, setWin] = useState(''); const [text, setText] = useState(''); const [code, setCode] = useState('')
  const load = () => api.get(`/api/officer/requests/${id}`).then(setR).catch(e => toast('er', e.message))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setR(null); load() }, [id])
  const run = async (k: string, path: string, body: any, ok: string) => {
    setBusy(k)
    try { setR(await api.post(`/api/officer/requests/${id}/${path}`, body)); toast('ok', ok); setText(''); setCode(''); onChanged(); load() } catch (e: any) { toast('er', e.message) } finally { setBusy('') }
  }
  const patch = async (path: string, body: any) => { try { await api.patch(`/api/officer/requests/${id}/${path}`, body); await load(); onChanged() } catch (e: any) { toast('er', e.message) } }
  if (!r) return <div className="glass drawer"><div className="sk" style={{ height: 200 }} /></div>
  const s = r.student; const pl = r.payload || {}; const review = ['SUBMITTED', 'PROCESSING'].includes(r.status)
  return <div className="glass drawer" role="dialog" aria-label={r.number} style={{ overflowY: 'auto' }}>
    <div className="row sp"><div className="col" style={{ gap: 0 }}><b className="t20">{r.number}</b><span className="sec">{svcName(r, lang)}</span></div><IconButton small icon="X" label="Close" onClick={onClose} /></div>
    <div className="row g12 wrap"><StatusBadge status={r.status} /><Dept d={r.department} />{r.overdue && <span className="badge er"><Icon name="AlarmClock" className="i16" />{tr('SLA overdue', 'تجاوز المهلة')}</span>}{r.fee > 0 && <span className="badge">{money(r.fee, lang)}</span>}</div>
    <Glass className="p16 col" style={{ gap: 6 }}>
      <div className="row sp"><b>{lang === 'ar' && s.name_ar ? s.name_ar : s.name}</b><span className="sec" dir="ltr">{s.student_id}</span></div>
      <div className="row g12 wrap t12"><Dept d={s.department} /><span className="badge">{tr('Level', 'مستوى')} {num(s.level)}</span><span className="badge">{num(s.completed_credits)}/{num(s.total_credits)} {tr('cr.', 'س')}</span><span className="badge">GPA {num(s.gpa.toFixed(2))}</span><StatusBadge status={s.standing} /></div></Glass>
    <div className="col" style={{ gap: 6 }}><span className="lbl">{tr('Verification', 'التحقق')}</span>
      {r.checks.filter((c: any) => !c.na).map((c: any) => <div key={c.key} className="chk"><Icon name={c.ok ? 'CheckCircle2' : 'XCircle'} className={`i16 ${c.ok ? 'okc' : 'erc'}`} /><span className="f1">{CHECK[c.key]?.[lang === 'ar' ? 1 : 0]}{c.value != null ? ` (${num(c.value)})` : ''}</span></div>)}</div>
    {r.courses && <div className="col" style={{ gap: 6 }}><span className="lbl">{tr('Courses', 'المواد')}</span>{r.courses.map((c: any) => <div key={c.code} className="chk"><span dir="ltr" className="b">{c.code}</span><span className="f1">{pick(c, 'name')}</span><Icon name={c.prereq_ok && c.dept_ok && c.level_ok ? 'CheckCircle2' : 'AlertTriangle'} className={`i16 ${c.prereq_ok && c.dept_ok && c.level_ok ? 'okc' : 'erc'}`} /></div>)}</div>}
    {r.category === 'FILE' && review ? <div className="col" style={{ gap: 6 }}><span className="lbl">{tr('Document checklist', 'قائمة المستندات')}</span>{FILE_ITEMS.map(([k, en, ar]) => <div key={k} className="chk"><span className="f1">{lang === 'ar' ? ar : en}</span>
      {['RECEIVED', 'MISSING', 'INVALID', ...(k === 'military_status' ? ['NA'] : [])].map(v => <button key={v} className={`chip ${pl.checklist?.[k] === v ? 'on' : ''}`} style={{ height: 28, fontSize: 12 }} onClick={() => patch('checklist', { key: k, value: v })}>{v === 'RECEIVED' ? '✓' : v === 'MISSING' ? tr('Missing', 'ناقص') : v === 'INVALID' ? tr('Invalid', 'غير صالح') : 'N/A'}</button>)}</div>)}</div>
      : r.category === 'WITHDRAWAL' && review ? <div className="col" style={{ gap: 6 }}><span className="lbl">{tr('Clearance', 'إخلاء الطرف')}</span>{(['library', 'lab'] as const).map(k => <div key={k} className="chk"><span className="f1">{k === 'library' ? tr('Library cleared', 'إخلاء المكتبة') : tr('Lab cleared', 'إخلاء المعامل')}</span><Toggle on={!!pl.clearance?.[k]} onChange={v => patch('clearance', { key: k, value: v })} label={k} /></div>)}<PayloadView r={{ ...r, category: 'COMPLAINT', payload: {} }} /></div>
      : <PayloadView r={r} />}
    {r.response && <div className="pv col" style={{ gap: 2 }}><span className="lbl">{tr('Response / note', 'الرد / الملاحظة')}</span><span style={{ whiteSpace: 'pre-wrap' }}>{r.response}</span></div>}
    {r.status === 'READY' && <PickupCard r={r} compact />}
    <RequestTimeline r={r} />
    <div className="hr" />
    {review && <label className="col"><span className="lbl">{r.category === 'COMPLAINT' ? tr('Written response / reason', 'الرد المكتوب / السبب') : tr('Note to student (needed for "needs action" / reject)', 'ملاحظة للطالب (مطلوبة عند طلب إجراء / الرفض)')}</span><div className="inp area"><textarea rows={2} value={text} onChange={e => setText(e.target.value)} /></div></label>}
    {review && r.requires_pickup && <label className="col"><span className="lbl">{tr('Pickup window', 'شباك الاستلام')}</span><div className="inp"><Icon name="DoorOpen" className="i16" /><select value={win} onChange={e => setWin(e.target.value)}><option value="">{tr('My window / auto', 'شباكي / تلقائي')}</option>{windows.filter(w => w.status !== 'OFFLINE').map(w => <option key={w.id} value={w.id}>{pick(w, 'name')}</option>)}</select></div></label>}
    {r.status === 'READY' && <label className="col"><span className="lbl">{tr('Student pickup code', 'كود استلام الطالب')}</span><div className="inp"><Icon name="KeyRound" className="i16" /><input dir="ltr" value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="••••••" /></div></label>}
    <div className="row g12 wrap" style={{ justifyContent: 'flex-end' }}>
      {r.status === 'SUBMITTED' && <Button variant="gl" icon="Play" loading={busy === 'start'} onClick={() => run('start', 'start', {}, tr('Processing started', 'بدأت المعالجة'))}>{tr('Start processing', 'بدء المعالجة')}</Button>}
      {review && r.requires_pickup && <Button icon="PackageCheck" loading={busy === 'ready'} onClick={() => run('ready', 'ready', { window_id: win ? +win : null }, tr('Marked ready — student alerted', 'تم تجهيز الطلب — تم إخطار الطالب'))}>{tr('Mark ready for pickup', 'جاهز للاستلام')}</Button>}
      {review && r.category === 'COMPLAINT' && <Button icon="Reply" loading={busy === 'respond'} disabledReason={text.trim().length < 3 ? tr('Write the response first.', 'اكتب الرد أولًا.') : undefined} onClick={() => run('respond', 'respond', { note: text }, tr('Response sent', 'تم إرسال الرد'))}>{tr('Send response & resolve', 'إرسال الرد وإنهاء')}</Button>}
      {review && <Button variant="gl" icon="AlertTriangle" disabledReason={text.trim().length < 3 ? tr('A note is required.', 'الملاحظة مطلوبة.') : undefined} loading={busy === 'na'} onClick={() => run('na', 'needs-action', { note: text }, tr('Sent back to the student', 'تمت الإعادة للطالب'))}>{tr('Needs action', 'يحتاج إجراء')}</Button>}
      {(review || r.status === 'NEEDS_ACTION') && <Button variant="dng" icon="XCircle" disabledReason={text.trim().length < 3 ? tr('A reason is required.', 'السبب مطلوب.') : undefined} loading={busy === 'rej'} onClick={() => run('rej', 'reject', { note: text }, tr('Request rejected', 'تم رفض الطلب'))}>{tr('Reject', 'رفض')}</Button>}
      {r.status === 'READY' && <Button icon="UserCheck" loading={busy === 'pick'} disabledReason={code.length < 6 ? tr('Enter the 6-character pickup code.', 'أدخل كود الاستلام (٦ خانات).') : undefined} onClick={() => run('pick', 'pickup', { code }, tr('Pickup confirmed', 'تم تأكيد الاستلام'))}>{tr('Confirm student pickup', 'تأكيد استلام الطالب')}</Button>}
    </div>
    <span className="sec t12">{tr('Created', 'أنشئ')} {fmtDate(r.created_at, lang)}</span>
  </div>
}
