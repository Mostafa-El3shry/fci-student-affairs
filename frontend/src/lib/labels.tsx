import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import { Icon, StatusBadge } from '../components/ui'

export const DEPTS = ['CS', 'SE', 'IT', 'IS'] as const
export const DEPT_NAME: Record<string, [string, string]> = {
  General: ['General', 'عام'], GEN: ['General', 'عام'], CS: ['Computer Science', 'علوم الحاسب'], SE: ['Software Engineering', 'هندسة البرمجيات'],
  IT: ['Information Technology', 'تكنولوجيا المعلومات'], IS: ['Information Systems', 'نظم المعلومات'],
}
export const CAT_ICON: Record<string, any> = { REGISTRATION: 'BookOpenCheck', ADD_DROP: 'ArrowLeftRight', FILE: 'FolderInput', WITHDRAWAL: 'FolderOutput', COMPLAINT: 'MessageSquareWarning', DOCUMENT: 'FileText' }
export const CAT_NAME: Record<string, [string, string]> = {
  REGISTRATION: ['Course registration', 'تسجيل المواد'], ADD_DROP: ['Add / Drop', 'حذف / إضافة'], FILE: ['File submission', 'تقديم ملف'],
  WITHDRAWAL: ['File withdrawal', 'سحب ملف'], COMPLAINT: ['Complaint', 'شكوى'], DOCUMENT: ['Statement / certificate', 'إفادة / شهادة'],
}
export const COMPLAINT_CATS: [string, string, string][] = [
  ['REGISTRATION', 'Course registration', 'تسجيل المواد'], ['GRADES', 'Grades / results', 'الدرجات / النتائج'], ['EXAM_SCHEDULE', 'Exam schedule', 'جدول الامتحانات'],
  ['TUITION', 'Tuition fees', 'المصروفات الدراسية'], ['ADMIN', 'Administrative', 'إدارية'],
]
export const FILE_ITEMS: [string, string, string][] = [
  ['national_id', 'National ID', 'بطاقة الرقم القومي'], ['hs_certificate', 'High school certificate', 'شهادة الثانوية العامة'],
  ['birth_certificate', 'Birth certificate', 'شهادة الميلاد'], ['nomination_card', 'Nomination card (Tansik)', 'استمارة ترشيح التنسيق'], ['military_status', 'Military status', 'الموقف من التجنيد'],
]

export const money = (n: number, lang: string) => (lang === 'ar' ? `${n.toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج.م` : `EGP ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`)
export const fmtDate = (iso: string | null | undefined, lang: string) => iso ? new Date(iso + (iso.endsWith('Z') ? '' : 'Z')).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export function useRule() {
  const { tr, num } = useI18n()
  return (e: any): string => {
    switch (e.rule) {
      case 'PREREQUISITE': return tr(`Prerequisite not passed: ${(e.missing || []).join(', ')}`, `متطلب سابق غير مجتاز: ${(e.missing || []).join('، ')}`)
      case 'DEPARTMENT': return tr(`Belongs to ${e.dept} — outside your department`, `مادة تابعة لقسم ${e.dept} — خارج قسمك`)
      case 'LEVEL': return tr(`Level ${e.level} course — above your level`, `مادة المستوى ${num(e.level)} — أعلى من مستواك`)
      case 'ALREADY_PASSED': return tr('Already passed', 'سبق اجتيازها')
      case 'MAX_LOAD': return tr(`Over the maximum load (${e.credits} > ${e.max} credits)`, `تجاوز الحد الأقصى للعبء (${num(e.credits)} > ${num(e.max)} ساعة)`)
      case 'MIN_LOAD': return tr(`Below the minimum load (${e.credits} < ${e.min} credits)`, `أقل من الحد الأدنى للعبء (${num(e.credits)} < ${num(e.min)} ساعة)`)
      case 'FINANCIAL_HOLD': return tr('Outstanding balance — pay your arrears first', 'يوجد رصيد مستحق — سدد المتأخرات أولًا')
      case 'UNKNOWN_COURSE': return tr('Unknown course', 'مادة غير معروفة')
      default: return e.rule
    }
  }
}

export const Dept = ({ d }: { d: string }) => { const { lang } = useI18n(); return <span className="badge bl" title={DEPT_NAME[d]?.[lang === 'ar' ? 1 : 0]}>{d === 'General' ? (lang === 'ar' ? 'عام' : 'General') : d}</span> }

/** Human summary of a request payload. */
export function PayloadView({ r }: { r: any }): ReactNode {
  const { tr, lang } = useI18n(); const p = r.payload || {}
  const row = (k: string, v: ReactNode) => <div key={k} className="row sp t14" style={{ alignItems: 'flex-start' }}><span className="sec">{k}</span><span style={{ textAlign: 'end' }}>{v}</span></div>
  const L = (a: [string, string]) => a[lang === 'ar' ? 1 : 0]
  switch (r.category) {
    case 'REGISTRATION': return <div className="pv col g4">{row(tr('Credits', 'الساعات'), p.credits)}{row(tr('Courses', 'المواد'), (p.courses || []).join(', '))}</div>
    case 'ADD_DROP': return <div className="pv col g4">{row(tr('Action', 'الإجراء'), p.action === 'ADD' ? tr('Add', 'إضافة') : tr('Drop', 'حذف'))}{row(tr('Course', 'المادة'), `${p.code} · ${lang === 'ar' ? p.name_ar : p.name}`)}{p.reason && row(tr('Reason', 'السبب'), p.reason)}</div>
    case 'DOCUMENT': return <div className="pv col g4">{row(tr('Addressed to', 'الجهة'), p.target_entity)}{row(tr('Language', 'اللغة'), p.language === 'AR' ? 'العربية' : 'English')}</div>
    case 'COMPLAINT': return <div className="pv col g4">{row(tr('Category', 'التصنيف'), (() => { const c = COMPLAINT_CATS.find(x => x[0] === p.category); return c ? c[lang === 'ar' ? 2 : 1] : p.category })())}{row(tr('Subject', 'الموضوع'), p.subject)}<div className="t14" style={{ whiteSpace: 'pre-wrap' }}>{p.description}</div>{p.attachment_name && row(tr('Attachment', 'مرفق'), <span className="row"><Icon name="Paperclip" className="i16" />{p.attachment_name}</span>)}</div>
    case 'FILE': return <div className="col g4">{FILE_ITEMS.map(([k, en, ar]) => <div key={k} className="chk"><span className="f1">{lang === 'ar' ? ar : en}</span><StatusBadge status={p.checklist?.[k] || 'MISSING'} /></div>)}</div>
    case 'WITHDRAWAL': return <div className="pv col g4">{row(tr('Type', 'النوع'), p.kind === 'TRANSFER' ? `${tr('Transfer to', 'تحويل إلى')} ${p.target}` : tr('Withdrawal', 'سحب ملف'))}{row(tr('Reason', 'السبب'), p.reason)}
      {row(tr('Library clearance', 'إخلاء المكتبة'), <StatusBadge status={p.clearance?.library ? 'PAID' : 'MISSING'} label={p.clearance?.library ? tr('Cleared', 'تم') : tr('Pending', 'معلق')} />)}
      {row(tr('Lab clearance', 'إخلاء المعامل'), <StatusBadge status={p.clearance?.lab ? 'PAID' : 'MISSING'} label={p.clearance?.lab ? tr('Cleared', 'تم') : tr('Pending', 'معلق')} />)}</div>
    default: return null
  }
  void L
}

export const svcName = (r: any, lang: string) => (lang === 'ar' && r.service_ar) || r.service
