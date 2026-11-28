import { createContext, useContext } from 'react'

export type AuthUser = {
  id: string
  fullName: string
  email: string | null
  avatar: string | null
  role: 'user' | 'admin'
}

export type AuthContextValue = {
  accessToken: string | null
  user: AuthUser | null
  loading: boolean
  error: string | null
  loginWithGoogle: (idToken: string) => Promise<void>
  refreshSession: () => Promise<boolean>
  logout: () => Promise<void>
  setError: (message: string | null) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
