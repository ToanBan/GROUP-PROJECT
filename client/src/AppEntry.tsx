import { GoogleOAuthProvider } from '@react-oauth/google'
import { Navigate, useLocation } from 'react-router-dom'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { useAuth } from './auth/useAuth.ts'
import { AdminDashboard } from './components/AdminDashboard.tsx'

function AppRoute() {
  const { pathname } = useLocation()
  const { user, loading } = useAuth()
  if (pathname.replace(/\/+$/, '') === '/admin') {
    if (loading) return <main role="status">Đang kiểm tra quyền truy cập…</main>
    if (user?.role !== 'admin') return <Navigate to="/" replace />
    return <AdminDashboard />
  }

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  if (!googleClientId) {
    throw new Error('Google Client ID is missing. Set GOOGLE_CLIENT_ID in client/.env.')
  }

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <App />
    </GoogleOAuthProvider>
  )
}

export function AppEntry() {
  return (
    <AuthProvider>
      <AppRoute />
    </AuthProvider>
  )
}
