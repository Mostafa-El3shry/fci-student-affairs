import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, tokenStore, unauthorizedEvent, type User } from './api'

interface Ctx { user: User | null; loading: boolean; login: (u: string, p: string) => Promise<User>; logout: () => void }
const AuthCtx = createContext<Ctx>(null as unknown as Ctx)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(!!tokenStore.get())

  const logout = useCallback(() => { tokenStore.clear(); setUser(null) }, [])

  useEffect(() => {
    if (!tokenStore.get()) return
    api.get<User>('/api/auth/me').then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false))
  }, [])
  useEffect(() => {
    const h = () => { tokenStore.clear(); setUser(null) }
    window.addEventListener(unauthorizedEvent, h)
    return () => window.removeEventListener(unauthorizedEvent, h)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const r = await api.post<{ token: string; user: User }>('/api/auth/login', { username, password })
    tokenStore.set(r.token); setUser(r.user); return r.user
  }, [])

  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>
}
