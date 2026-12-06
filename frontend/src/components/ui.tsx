import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import * as L from 'lucide-react'
import { useI18n } from '../i18n'

export const Icon = ({ name, className = '', size }: { name: keyof typeof L; className?: string; size?: number }) => {
  const C = L[name] as any
  return <C className={`i ${className}`} aria-hidden="true" {...(size ? { width: size, height: size } : {})} />
}

/* ---------- Buttons with accessible disabled-reason tooltips ---------- */
type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & {
  variant?: 'pri' | 'gl' | 'dng'; size?: 'sm' | 'md' | 'lg'; block?: boolean; icon?: keyof typeof L
  /** When set, the button is disabled and the reason is shown on hover/focus. */
  disabledReason?: string; loading?: boolean
}
export function Button({ variant = 'pri', size = 'md', block, icon, disabledReason, loading, className = '', children, onClick, ...rest }: BtnProps) {
  const blocked = !!disabledReason || rest.disabled || loading
  const btn = (
    <button {...rest} aria-disabled={blocked || undefined}
      onClick={e => { if (blocked) { e.preventDefault(); return } onClick?.(e) }}
      className={`btn ${variant} ${size === 'sm' ? 'sm' : size === 'lg' ? 'lg' : ''} ${block ? 'blk' : ''} ${blocked ? 'dis' : ''} ${className}`}
      disabled={undefined}>
      {loading ? <L.Loader2 className="i spin" aria-hidden /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  )
  if (!disabledReason) return btn
  return <Tip text={disabledReason} block={block}>{btn}</Tip>
}

export function Tip({ text, children, below, block }: { text: string; children: ReactNode; below?: boolean; block?: boolean }) {
  return (
    <span className={`tip ${below ? 'below' : ''}`} style={block ? { display: 'flex', width: '100%' } : undefined}>
      {children}
      <span role="tooltip" className="tip-bubble"><Icon name="Info" className="i16" />{text}</span>
    </span>
  )
}

export const IconButton = ({ icon, label, onClick, dot, small }: { icon: keyof typeof L; label: string; onClick?: () => void; dot?: boolean; small?: boolean }) => (
  <button className={`ib ${small ? 'sm' : ''}`} aria-label={label} title={label} onClick={onClick}><Icon name={icon} />{dot && <span className="cn" />}</button>
)

export const Glass = ({ className = '', children, ...r }: React.HTMLAttributes<HTMLDivElement>) => <div className={`glass ${className}`} {...r}>{children}</div>

/* ---------- Status badge: always icon + text, never colour alone ---------- */
const STATUS: Record<string, { cls: string; icon: keyof typeof L; en: string; ar: string }> = {
  PENDING_PAYMENT: { cls: 'wn', icon: 'Wallet', en: 'Pending payment', ar: 'بانتظار السداد' },
  SUBMITTED: { cls: 'bl', icon: 'Send', en: 'Under review', ar: 'قيد المراجعة' },
  PROCESSING: { cls: 'bl', icon: 'Cog', en: 'Processing', ar: 'قيد المعالجة' },
  READY: { cls: 'pkb', icon: 'PackageCheck', en: 'Ready for pickup', ar: 'جاهز للاستلام' },
  COMPLETED: { cls: 'ok', icon: 'CheckCircle2', en: 'Completed', ar: 'مكتمل' },
  NEEDS_ACTION: { cls: 'wn', icon: 'AlertTriangle', en: 'Needs action', ar: 'يحتاج إجراء' },
  REJECTED: { cls: 'er', icon: 'XCircle', en: 'Rejected', ar: 'مرفوض' },
  CANCELLED: { cls: '', icon: 'Ban', en: 'Cancelled', ar: 'ملغي' },
  GOOD_STANDING: { cls: 'ok', icon: 'ShieldCheck', en: 'Good standing', ar: 'وضع أكاديمي جيد' },
  ACADEMIC_WARNING: { cls: 'er', icon: 'AlertTriangle', en: 'Academic warning', ar: 'إنذار أكاديمي' },
  UNPAID: { cls: 'wn', icon: 'Clock', en: 'Unpaid', ar: 'غير مسدد' },
  PAID: { cls: 'ok', icon: 'BadgeCheck', en: 'Paid', ar: 'مسدد' },
  VOID: { cls: '', icon: 'Ban', en: 'Void', ar: 'ملغاة' },
  PASSED: { cls: 'ok', icon: 'CheckCircle2', en: 'Passed', ar: 'ناجح' },
  REGISTERED: { cls: 'ok', icon: 'BookCheck', en: 'Registered', ar: 'مسجل' },
  PENDING: { cls: 'wn', icon: 'Hourglass', en: 'Awaiting approval', ar: 'بانتظار الاعتماد' },
  DRAFT: { cls: 'bl', icon: 'ShoppingCart', en: 'In cart', ar: 'في السلة' },
  RECEIVED: { cls: 'ok', icon: 'CheckCircle2', en: 'Received', ar: 'تم الاستلام' },
  MISSING: { cls: 'er', icon: 'CircleAlert', en: 'Missing', ar: 'ناقص' },
  INVALID: { cls: 'er', icon: 'FileX', en: 'Invalid', ar: 'غير صالح' },
  NA: { cls: '', icon: 'Minus', en: 'N/A', ar: 'لا ينطبق' },
  ONLINE: { cls: 'ok', icon: 'CircleDot', en: 'Open', ar: 'مفتوح' },
  BUSY: { cls: 'pkb', icon: 'Activity', en: 'Busy', ar: 'مشغول' },
  BREAK: { cls: 'wn', icon: 'Coffee', en: 'On break', ar: 'استراحة' },
  OFFLINE: { cls: '', icon: 'CircleOff', en: 'Closed', ar: 'مغلق' },
  ACTIVE: { cls: 'ok', icon: 'CheckCircle2', en: 'Active', ar: 'نشط' },
  INACTIVE: { cls: '', icon: 'CircleOff', en: 'Inactive', ar: 'غير نشط' },
  LOCKED: { cls: 'er', icon: 'Lock', en: 'Locked', ar: 'مقفل' },
  OPEN: { cls: 'ok', icon: 'DoorOpen', en: 'Open', ar: 'مفتوح' },
  CLOSED: { cls: 'er', icon: 'DoorClosed', en: 'Closed', ar: 'مغلق' },
}
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { lang } = useI18n()
  const s = STATUS[status] ?? { cls: '', icon: 'Circle' as keyof typeof L, en: status, ar: status }
  return <span className={`badge ${s.cls}`}><Icon name={s.icon} className="i16" />{label ?? (lang === 'ar' ? s.ar : s.en)}</span>
}
export const statusLabel = (status: string, lang: string) => { const s = STATUS[status]; return s ? (lang === 'ar' ? s.ar : s.en) : status }

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input,textarea,select,button.btn')?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('keydown', k); prev?.focus() }
  }, [onClose])
  return (
    <div className="scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} className="glass modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 640 } : undefined}>
        <div className="row sp"><h2 className="t20 b" style={{ margin: 0 }}>{title}</h2><IconButton small icon="X" label="Close" onClick={onClose} /></div>
        {children}
        {footer && <div className="row g12" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>{footer}</div>}
      </div>
    </div>
  )
}

/** Confirm dialog with optional mandatory reason (used for every manual / destructive change). */
export function ConfirmModal({ title, body, confirmLabel, danger, needReason, onConfirm, onClose }: {
  title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; needReason?: boolean
  onConfirm: (reason: string) => Promise<void> | void; onClose: () => void
}) {
  const { tr } = useI18n()
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const go = async () => {
    if (needReason && reason.trim().length < 3) { setErr(tr('A reason is required.', 'السبب مطلوب.')); return }
    setBusy(true)
    try { await onConfirm(reason.trim()); onClose() } catch (e: any) { setErr(e.message); setBusy(false) }
  }
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <Button variant="gl" onClick={onClose}>{tr('Cancel', 'إلغاء')}</Button>
      <Button variant={danger ? 'dng' : 'pri'} loading={busy} onClick={go}>{confirmLabel}</Button></>}>
      {body && <div className="sec">{body}</div>}
      {needReason && <label className="col"><span className="lbl">{tr('Reason (required)', 'السبب (مطلوب)')}</span>
        <div className={`inp area ${err ? 'err' : ''}`}><textarea rows={3} value={reason} onChange={e => { setReason(e.target.value); setErr('') }} placeholder={tr('Why is this change needed?', 'لماذا هذا التغيير؟')} /></div></label>}
      {err && <div className="erc t14" role="alert">{err}</div>}
    </Modal>
  )
}

/* ---------- Toasts ---------- */
interface ToastItem { id: number; kind: 'ok' | 'er' | 'wn' | 'bl'; text: string }
const ToastCtx = createContext<(kind: ToastItem['kind'], text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children, bottom }: { children: ReactNode; bottom?: boolean }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((kind: ToastItem['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setItems(s => [...s.slice(-3), { id, kind, text }])
    setTimeout(() => setItems(s => s.filter(i => i.id !== id)), 4500)
  }, [])
  const icon = { ok: 'CheckCircle2', er: 'AlertCircle', wn: 'AlertTriangle', bl: 'Info' } as const
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className={`toast-stack ${bottom ? 'bottom' : ''}`} role="status" aria-live="polite">
        {items.map(t => <div key={t.id} className={`toast ${t.kind}`}><Icon name={icon[t.kind]} />{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------- Misc ---------- */
export const Skeleton = ({ h = 20, w = '100%', className = '' }: { h?: number; w?: number | string; className?: string }) => <div className={`sk ${className}`} style={{ height: h, width: w }} aria-hidden />
export function SkeletonBlock({ rows = 4 }: { rows?: number }) { return <div className="col g12" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={44} />)}</div> }

export function EmptyState({ icon = 'Inbox', title, text, action }: { icon?: keyof typeof L; title: string; text?: string; action?: ReactNode }) {
  return <div className="col tc" style={{ alignItems: 'center', padding: '36px 16px', gap: 10 }}><Icon name={icon} className="i48 dim" /><div className="t20 b">{title}</div>{text && <div className="sec">{text}</div>}{action}</div>
}
export function ErrorState({ text, onRetry }: { text?: string; onRetry?: () => void }) {
  const { tr } = useI18n()
  return <div className="col tc" style={{ alignItems: 'center', padding: '36px 16px', gap: 10 }} role="alert"><Icon name="CloudOff" className="i48 erc" />
    <div className="t20 b">{tr('Something went wrong', 'حدث خطأ ما')}</div><div className="sec">{text || tr('We could not load this data.', 'تعذر تحميل البيانات.')}</div>
    {onRetry && <Button variant="gl" icon="RefreshCw" onClick={onRetry}>{tr('Retry', 'إعادة المحاولة')}</Button>}</div>
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const { tr, num } = useI18n()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1, to = Math.min(total, page * pageSize)
  const around = Array.from({ length: pages }, (_, i) => i + 1).filter(p => p === 1 || p === pages || Math.abs(p - page) <= 1)
  return (
    <div className="row sp wrap">
      <span className="sec t12">{tr(`Showing ${from}-${to} of ${total}`, `عرض ${num(from)}-${num(to)} من ${num(total)}`)}</span>
      <nav className="pg" aria-label="Pagination">
        <button aria-label="Previous" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon name="ChevronLeft" className="i16 rtl-flip" /></button>
        {around.map((p, i) => <span key={p}>{i > 0 && around[i - 1] !== p - 1 ? '…' : null}<button className={p === page ? 'on' : ''} aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>{num(p)}</button></span>)}
        <button aria-label="Next" disabled={page >= pages} onClick={() => onPage(page + 1)}><Icon name="ChevronRight" className="i16 rtl-flip" /></button>
      </nav>
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; icon?: keyof typeof L }[] }) {
  return <div className="tabs" role="tablist">{items.map(i => <button key={i.id} role="tab" aria-selected={value === i.id} className={value === i.id ? 'on' : ''} onClick={() => onChange(i.id)}>{i.icon && <Icon name={i.icon} className="i16" />}{i.label}</button>)}</div>
}

export function Field({ label, icon, error, children }: { label?: string; icon?: keyof typeof L; error?: string; children: ReactNode }) {
  return <label className="col" style={{ gap: 6 }}>{label && <span className="lbl">{label}</span>}<div className={`inp ${error ? 'err' : ''}`}>{icon && <Icon name={icon} className="i16" />}{children}</div>{error && <span className="erc t12" role="alert">{error}</span>}</label>
}

export const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`tog ${on ? 'on' : ''}`} style={{ border: 0, cursor: 'pointer' }} />
)

export function Timeline({ items }: { items: { label: string; time?: string; state?: 'done' | 'now' | 'todo' | 'bad'; sub?: string }[] }) {
  return <div className="tl">{items.map((i, k) => <div key={k} className={`tl-i ${i.state === 'now' ? 'now' : i.state === 'todo' ? 'todo' : i.state === 'bad' ? 'bad' : ''}`}>
    <div className="row sp"><span className={i.state === 'now' ? 'b' : 'sb'}>{i.label}</span>{i.time && <span className="sec t12">{i.time}</span>}</div>{i.sub && <div className="sec t12">{i.sub}</div>}</div>)}</div>
}

export function Kpi({ icon, label, value, sub, tone }: { icon: keyof typeof L; label: string; value: ReactNode; sub?: string; tone?: 'ok' | 'wn' | 'er' | 'pk' }) {
  return <Glass className="p16 col" style={{ gap: 6, flex: 1, minWidth: 150 }}><div className="row sec t12 b up"><Icon name={icon} className="i16" />{label}</div>
    <div className={`t28 b ${tone === 'ok' ? 'okc' : tone === 'wn' ? 'wnc' : tone === 'er' ? 'erc' : tone === 'pk' ? 'pk' : ''}`}>{value}</div>{sub && <div className="sec t12">{sub}</div>}</Glass>
}

export function LiveIndicator({ connected, updatedAt }: { connected: boolean; updatedAt: Date | null }) {
  const { tr, lang } = useI18n()
  const t = updatedAt ? updatedAt.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB') : '—'
  return <span className="row t12 sec" style={{ gap: 6 }} aria-live="polite"><span className={`dot ${connected ? '' : 'w'}`} />
    <span className="b" style={{ color: connected ? 'var(--ok)' : 'var(--warn)' }}>{connected ? tr('Live', 'مباشر') : tr('Reconnecting…', 'جارٍ إعادة الاتصال…')}</span><span>· {tr('Updated', 'آخر تحديث')} {t}</span></span>
}

export const fmtMin = (m: number | null | undefined, lang: string) => (m == null ? '—' : lang === 'ar' ? `${m} د` : `${m} min`)
export const mmss = (s: number) => { const x = Math.max(0, Math.floor(s)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
