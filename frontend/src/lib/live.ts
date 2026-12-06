import { useCallback, useEffect, useRef, useState } from 'react'
import { tokenStore } from './api'

export type Channel = 'student' | 'affairs' | 'display'

/**
 * Realtime hook. The server sends signal-only WebSocket messages; we re-fetch through REST.
 * Falls back to polling when the socket is down. Exposes connection state + last update time.
 * `onSignal` receives the raw signal (e.g. {type:'ready'}) so the student portal can raise a toast immediately.
 */
export function useLive(channel: Channel | null, load: () => Promise<void> | void, pollMs = 8000, onSignal?: (m: any) => void) {
  const [connected, setConnected] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const loadRef = useRef(load); loadRef.current = load
  const sigRef = useRef(onSignal); sigRef.current = onSignal

  const refresh = useCallback(async () => {
    try { await loadRef.current(); setUpdatedAt(new Date()) } catch { /* surfaced by caller */ }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    let ws: WebSocket | null = null
    let closed = false
    let retry: number | undefined
    const open = () => {
      if (!channel) return
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const tok = tokenStore.get() || ''
      ws = new WebSocket(`${proto}://${location.host}/ws/${channel}?token=${encodeURIComponent(tok)}`)
      ws.onopen = () => setConnected(true)
      ws.onmessage = e => { try { sigRef.current?.(JSON.parse(e.data)) } catch { /* ignore */ } refresh() }
      ws.onclose = () => { setConnected(false); if (!closed) retry = window.setTimeout(open, 3000) }
      ws.onerror = () => ws?.close()
    }
    open()
    const poll = window.setInterval(() => { if (!document.hidden) refresh() }, pollMs)
    return () => { closed = true; clearTimeout(retry); clearInterval(poll); ws?.close() }
  }, [channel, pollMs, refresh])

  return { connected, updatedAt, refresh }
}

/** Ticks every second; used for clocks. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(i) }, [intervalMs])
  return now
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    try { setData(await fn()); setError(null) } catch (e: any) { setError(e?.message || 'error') } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { setLoading(true); reload() }, [reload])
  return { data, error, loading, reload, setData }
}
