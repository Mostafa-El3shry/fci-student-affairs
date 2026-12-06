import { Glass, Icon, Timeline, statusLabel } from './ui'
import { useI18n } from '../i18n'
import { fmtDate } from '../lib/labels'

/** The prominent Ready-for-Pickup card: window, pickup code and the ID/receipt to bring. */
export function PickupCard({ r, compact }: { r: any; compact?: boolean }) {
  const { tr, lang, pick } = useI18n()
  return <div className="pickup col" role="alert" style={{ gap: 10 }}>
    <div className="row" style={{ gap: 10 }}><Icon name="PackageCheck" className="i32" /><div className="col" style={{ gap: 2 }}>
      <b className="t20">{tr('Your request is ready — please visit Student Affairs to collect it', 'طلبك جاهز الآن — يرجى التوجه إلى شئون الطلاب للاستلام')}</b>
      <span>{r.number} · {pick(r, 'service')}</span></div></div>
    <div className="row g16 wrap">
      <div className="col" style={{ gap: 2 }}><span className="lbl" style={{ color: '#fff' }}>{tr('Window', 'الشباك')}</span><b className="t28">{lang === 'ar' ? r.window_ar : r.window}</b></div>
      <div className="col" style={{ gap: 2 }}><span className="lbl" style={{ color: '#fff' }}>{tr('Pickup code', 'كود الاستلام')}</span><span className="code" dir="ltr">{r.pickup_code}</span></div>
      {!compact && <div className="col f1" style={{ gap: 2, minWidth: 200 }}><span className="lbl" style={{ color: '#fff' }}>{tr('Bring with you', 'أحضر معك')}</span><b>{lang === 'ar' ? r.required_id_ar : r.required_id}</b></div>}
    </div>
    {compact && <div className="t14"><Icon name="IdCard" className="i16" /> {lang === 'ar' ? r.required_id_ar : r.required_id}</div>}
  </div>
}

const PATH = ['SUBMITTED', 'PROCESSING', 'READY', 'COMPLETED']

export function RequestTimeline({ r }: { r: any }) {
  const { lang, tr } = useI18n()
  const ev = r.events || []
  const terminal = ['COMPLETED', 'REJECTED', 'CANCELLED'].includes(r.status)
  const items = ev.map((e: any, i: number) => ({
    label: statusLabel(e.to, lang), time: fmtDate(e.at, lang), sub: e.note && e.note !== 'Created' ? e.note : undefined,
    state: (i === ev.length - 1 && !terminal ? 'now' : ['REJECTED', 'CANCELLED'].includes(e.to) ? 'bad' : 'done') as any,
  }))
  if (!terminal && r.requires_pickup !== false) {
    const reached = new Set(ev.map((e: any) => e.to))
    PATH.filter(s => !reached.has(s) && !(r.requires_pickup === false && ['READY'].includes(s))).forEach(s => items.push({ label: statusLabel(s, lang), state: 'todo' as const }))
  } else if (!terminal) items.push({ label: tr('Response from Student Affairs', 'رد شئون الطلاب'), state: 'todo' as const })
  return <Glass className="p16"><Timeline items={items} /></Glass>
}
