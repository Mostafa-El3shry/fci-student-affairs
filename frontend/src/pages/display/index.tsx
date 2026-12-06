import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon, statusLabel } from '../../components/ui'
import { I18nProvider, useI18n, type Lang } from '../../i18n'
import { useLive, useNow } from '../../lib/live'
import { api } from '../../lib/api'

interface Row { number: string; student: string; service: string; service_ar: string; window: string; window_ar: string }
interface Feed { refresh_s: number; ready: Row[]; announce: (Row & { event_id: number }) | null; recent: string[]; windows: { name: string; name_ar: string; status: string }[] }

function chime(ctx: AudioContext) {
  ;[880, 660, 880, 660].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.28
    o.frequency.value = f; o.type = 'sine'; o.connect(g); g.connect(ctx.destination)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26)
    o.start(t); o.stop(t + 0.28)
  })
}

function Display() {
  const { tr, pick, num, lang } = useI18n()
  const [feed, setFeed] = useState<Feed | null>(null); const [lost, setLost] = useState(false); const [scale, setScale] = useState(1)
  const [flash, setFlash] = useState<number | null>(null); const [sound, setSound] = useState(false)
  const ctx = useRef<AudioContext | null>(null); const lastEvent = useRef<number | null>(null); const now = new Date(useNow(1000))

  const { connected } = useLive('display', async () => { try { setFeed(await api.get<Feed>('/api/display')); setLost(false) } catch { setLost(true) } }, (feed?.refresh_s ?? 5) * 1000)
  useEffect(() => { const fit = () => setScale(Math.min(innerWidth / 1920, innerHeight / 1080)); fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit) }, [])

  const a = feed?.announce
  useEffect(() => {
    if (!a) return
    if (lastEvent.current === null) { lastEvent.current = a.event_id; return }  // don't replay on first load
    if (a.event_id === lastEvent.current) return
    lastEvent.current = a.event_id; setFlash(a.event_id)
    if (sound && ctx.current) chime(ctx.current)
    const t = setTimeout(() => setFlash(null), 12000); return () => clearTimeout(t)
  }, [a?.event_id, sound])  // eslint-disable-line react-hooks/exhaustive-deps

  const enable = () => { ctx.current = new (window.AudioContext || (window as any).webkitAudioContext)(); ctx.current.resume(); setSound(true); chime(ctx.current) }
  const ready = feed?.ready ?? []
  const main: Row | null = (flash && a) ? a : ready[0] ?? null
  const others = ready.filter(r => r.number !== main?.number)
  const glowing = !!flash
  const clock = now.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
  const date = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="sky" style={{ width: '100vw', height: '100vh', minHeight: 0 }}>
      <div className="lay" style={{ width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0, padding: 40, display: 'flex', flexDirection: 'column', gap: 28 }} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <header className="glass row sp" style={{ height: 96, padding: '0 40px', borderRadius: 48 }}>
          <div className="row" style={{ gap: 18 }}><span className="logo" style={{ width: 52, height: 52, borderRadius: 16 }}><Icon name="GraduationCap" size={28} /></span>
            <div className="col" style={{ gap: 0 }}><span style={{ fontSize: 30, fontWeight: 700 }}>{tr('Student Affairs — Pickup Board', 'شئون الطلاب — شاشة الاستلام')}</span><span style={{ fontSize: 20 }} className="sec">{tr('Faculty of Computers & Information', 'كلية الحاسبات والمعلومات')}</span></div></div>
          <div className="row" style={{ gap: 28 }}>
            {!sound && <button className="chip" style={{ height: 52, fontSize: 20 }} onClick={enable}><Icon name="Volume2" />{tr('Tap to enable sound', 'اضغط لتفعيل الصوت')}</button>}
            <div className="col" style={{ alignItems: 'flex-end', gap: 0 }}><span style={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>{clock}</span><span className="sec" style={{ fontSize: 18 }}>{date}</span></div></div>
        </header>
        {(lost || !connected) && feed && <div className="toast wn" role="status" style={{ position: 'absolute', top: 150, insetInlineStart: '50%', transform: 'translateX(-50%)', fontSize: 22, zIndex: 5 }}><Icon name="WifiOff" />{tr('Reconnecting… showing last known data', 'جارٍ إعادة الاتصال… عرض آخر بيانات معروفة')}</div>}
        {!feed ? <div className="glass f1 col ctr" style={{ fontSize: 36, gap: 16 }}><Icon name={lost ? 'WifiOff' : 'Loader2'} className={`i48 ${lost ? 'erc' : 'spin'}`} size={72} />{lost ? tr('Connection lost — retrying…', 'انقطع الاتصال — جارٍ إعادة المحاولة…') : tr('Loading…', 'جارٍ التحميل…')}</div> : (
          <div className="row f1 top-a" style={{ gap: 28, minHeight: 0 }}>
            <section className={`f1 col ${glowing ? 'pkbanner' : 'glass'}`} aria-live="assertive" style={{ height: '100%', padding: 48, justifyContent: 'center', alignItems: 'center', gap: 16, flex: 1.5, borderRadius: 40 }}>
              {main ? <>
                <div className="up b" style={{ fontSize: 30 }}>{tr('Ready for pickup', 'جاهز للاستلام')}</div>
                <div style={{ fontSize: 118, fontWeight: 700, lineHeight: 1, letterSpacing: '.02em', whiteSpace: 'nowrap' }} dir="ltr">{main.number}</div>
                <div className="row" style={{ gap: 20, fontSize: 64, fontWeight: 700 }}><Icon name="ArrowRight" size={60} className="rtl-flip" />{lang === 'ar' ? main.window_ar : main.window}</div>
                <div style={{ fontSize: 34 }} className={glowing ? '' : 'sec'}>{pick(main, 'service')}</div>
                <div className="row" style={{ fontSize: 30, gap: 12 }}><Icon name="IdCard" size={32} /><span dir="ltr">{main.student}</span></div>
                <div className="sec" style={{ fontSize: 24, marginTop: 8 }}>{tr('Bring your university ID and your pickup code', 'أحضر الكارنيه الجامعي وكود الاستلام')}</div>
              </> : <><Icon name="PackageOpen" size={96} className="dim" /><div style={{ fontSize: 54, fontWeight: 700 }}>{tr('No requests ready right now', 'لا توجد طلبات جاهزة حاليًا')}</div>
                <div className="sec" style={{ fontSize: 28 }}>{tr('You will be notified in the app, by SMS and by email.', 'سيصلك إشعار على التطبيق ورسالة SMS وبريد إلكتروني.')}</div></>}
            </section>
            <aside className="col f1" style={{ height: '100%', gap: 24, minHeight: 0 }}>
              <div className="glass col f1" style={{ padding: 32, gap: 14, minHeight: 0, overflow: 'hidden' }}>
                <div className="lbl" style={{ fontSize: 20 }}>{tr('Also ready for pickup', 'جاهز أيضًا للاستلام')}</div>
                {others.length === 0 && <div className="sec" style={{ fontSize: 24 }}>{tr('No other requests waiting', 'لا توجد طلبات أخرى')}</div>}
                {others.slice(0, 5).map(c => <div key={c.number} className="row sp" style={{ background: 'rgba(255,255,255,.1)', borderRadius: 24, padding: '14px 24px' }}>
                  <div className="col" style={{ gap: 0 }}><span dir="ltr" style={{ fontSize: 40, fontWeight: 700 }}>{c.number}</span><span className="sec" style={{ fontSize: 18 }} dir="ltr">{c.student}</span></div>
                  <div className="col" style={{ gap: 0, alignItems: 'flex-end' }}><span style={{ fontSize: 30, fontWeight: 600 }}>{lang === 'ar' ? c.window_ar : c.window}</span><span className="sec" style={{ fontSize: 18 }}>{pick(c, 'service')}</span></div></div>)}
              </div>
              <div className="glass col" style={{ padding: 28, gap: 12 }}>
                <div className="lbl" style={{ fontSize: 20 }}>{tr('Recently collected', 'تم استلامها مؤخرًا')}</div>
                <div className="row wrap" style={{ gap: 12 }}>{feed.recent.length ? feed.recent.map(r => <span key={r} dir="ltr" className="chip" style={{ height: 48, fontSize: 24, fontWeight: 600, padding: '0 20px' }}>{r}</span>) : <span className="sec" style={{ fontSize: 22 }}>—</span>}</div></div>
            </aside>
          </div>)}
        {feed && <footer className="glass row wrap" style={{ gap: 16, padding: '18px 32px', borderRadius: 40 }}>
          <span className="lbl" style={{ fontSize: 18 }}>{tr('Windows', 'الشبابيك')}</span>
          {feed.windows.map(c => <span key={c.name} className={`badge ${c.status === 'BUSY' ? 'pkb' : c.status === 'BREAK' ? 'wn' : c.status === 'OFFLINE' ? '' : 'ok'}`} style={{ height: 40, fontSize: 20, padding: '0 20px' }}><Icon name={c.status === 'BREAK' ? 'Coffee' : c.status === 'BUSY' ? 'Activity' : c.status === 'OFFLINE' ? 'CircleOff' : 'CircleDot'} />{pick(c, 'name')} · {statusLabel(c.status, lang)}</span>)}
          <span className="sec" style={{ marginInlineStart: 'auto', fontSize: 18 }}>{tr('Ready now: ', 'جاهز الآن: ')}{num(ready.length)}</span></footer>}
      </div>
    </div>
  )
}

export default function DisplayApp() {
  const [sp] = useSearchParams(); const lang: Lang = sp.get('lang') === 'ar' ? 'ar' : 'en'
  return <I18nProvider forced={lang}><Display /></I18nProvider>
}
