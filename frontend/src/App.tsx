import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import type { Role } from './lib/api'
import { Forbidden, Home, Login, NotFound } from './pages/shared/Auth'
import { ToastProvider } from './components/ui'
import { I18nProvider } from './i18n'

const StudentApp = lazy(() => import('./pages/student'))
const OfficerApp = lazy(() => import('./pages/officer'))
const ManagerApp = lazy(() => import('./pages/manager'))
const AdminApp = lazy(() => import('./pages/admin'))
const DisplayApp = lazy(() => import('./pages/display'))

function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="sky" aria-busy="true" />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to="/403" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <Suspense fallback={<div className="sky" aria-busy="true" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/403" element={<Forbidden />} />
            <Route path="/student/*" element={<Guard role="STUDENT"><StudentApp /></Guard>} />
            <Route path="/display" element={<DisplayApp />} />
            <Route path="/officer/*" element={<Guard role="OFFICER"><OfficerApp /></Guard>} />
            <Route path="/manager/*" element={<Guard role="MANAGER"><ManagerApp /></Guard>} />
            <Route path="/admin/*" element={<Guard role="ADMIN"><AdminApp /></Guard>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </I18nProvider>
  )
}
