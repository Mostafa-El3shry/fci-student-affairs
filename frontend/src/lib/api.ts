export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const TOKEN_KEY = 'fci.token'

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t) } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } },
}

export const unauthorizedEvent = 'fci:unauthorized'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const tok = tokenStore.get()
  if (tok && !path.startsWith('/api/display')) headers.Authorization = 'Bearer ' + tok
  let res: Response
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError(0, 'network')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: any = null
  try { data = text ? JSON.parse(text) : null } catch { data = null }
  if (!res.ok) {
    let msg = data?.detail ?? res.statusText
    if (Array.isArray(msg)) msg = msg.map((m: any) => m.msg).join(', ')
    if (res.status === 401 && tok && !path.startsWith('/api/auth/login')) window.dispatchEvent(new Event(unauthorizedEvent))
    throw new ApiError(res.status, String(msg))
  }
  return data as T
}

export const api = {
  get: <T = any>(p: string) => request<T>('GET', p),
  post: <T = any>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  patch: <T = any>(p: string, b?: unknown) => request<T>('PATCH', p, b ?? {}),
  put: <T = any>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
}

export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams()
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== 'all' && v !== false) p.set(k, String(v)) })
  const s = p.toString()
  return s ? '?' + s : ''
}

export type Role = 'STUDENT' | 'OFFICER' | 'MANAGER' | 'ADMIN'
export type Dept = 'General' | 'CS' | 'SE' | 'IT' | 'IS'
export interface User {
  id: number; username: string; full_name: string; full_name_ar: string; employee_id: string; role: Role
  home: string; window: string | null; window_id: number | null; department: Dept | null
}
