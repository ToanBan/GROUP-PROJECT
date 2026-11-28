import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { z } from 'zod'
import { setApiAccessToken, setApiAuthHandlers } from '../api/http'
import { AuthContext } from './useAuth'
import type { AuthContextValue, AuthUser } from './useAuth'

const userSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string().nullable(),
  avatar: z.string().nullable(),
  role: z.enum(['user', 'admin']),
})

const authResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
})

const apiErrorSchema = z.object({
  error: z.object({ message: z.string() }),
})

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'
const authUrl = `${apiUrl.replace(/\/$/, '')}/api/auth`

async function parseAuthResponse(response: Response) {
  const body: unknown = await response.json()
  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(body)
    throw new Error(parsedError.success ? parsedError.data.error.message : 'Yêu cầu xác thực thất bại.')
  }
  return authResponseSchema.parse(body)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const refreshRequest = useRef<Promise<z.infer<typeof authResponseSchema> | null> | null>(null)

  const applyAuthResponse = useCallback((response: z.infer<typeof authResponseSchema>) => {
    setApiAccessToken(response.accessToken)
    setAccessToken(response.accessToken)
    setUser(response.user)
    setError(null)
  }, [])

  const loginWithGoogle = useCallback(async (idToken: string) => {
    const response = await fetch(`${authUrl}/google`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    })
    applyAuthResponse(await parseAuthResponse(response))
  }, [applyAuthResponse])

  const requestRefresh = useCallback(() => {
    if (!refreshRequest.current) {
      const pending = fetch(`${authUrl}/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((response) => {
          if (response.status === 401) return null
          return parseAuthResponse(response)
        })
        .finally(() => {
          if (refreshRequest.current === pending) refreshRequest.current = null
        })
      refreshRequest.current = pending
    }
    return refreshRequest.current
  }, [])

  const refreshAccessToken = useCallback(async () => {
    const response = await requestRefresh()
    if (!response) {
      setApiAccessToken(null)
      setAccessToken(null)
      setUser(null)
      return null
    }
    applyAuthResponse(response)
    return response.accessToken
  }, [applyAuthResponse, requestRefresh])

  const refreshSession = useCallback(async () => (await refreshAccessToken()) !== null, [refreshAccessToken])

  const handleSessionExpired = useCallback(() => {
    setApiAccessToken(null)
    setAccessToken(null)
    setUser(null)
    setError(null)
  }, [])

  const logout = useCallback(async () => {
    const response = await fetch(`${authUrl}/logout`, {
      method: 'POST',
      credentials: 'include',
    })
    if (!response.ok) {
      const parsedError = apiErrorSchema.safeParse(await response.json())
      throw new Error(parsedError.success ? parsedError.data.error.message : 'Không thể đăng xuất.')
    }
    setApiAccessToken(null)
    setAccessToken(null)
    setUser(null)
    setError(null)
  }, [])

  useEffect(() => {
    setApiAuthHandlers({ refreshAccessToken, onSessionExpired: handleSessionExpired })
    return () => setApiAuthHandlers(null)
  }, [handleSessionExpired, refreshAccessToken])

  useEffect(() => {
    let active = true
    void requestRefresh()
      .then((response) => {
        if (active && response) applyAuthResponse(response)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Không thể khôi phục phiên đăng nhập.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyAuthResponse, requestRefresh])

  const value = useMemo<AuthContextValue>(() => ({
    accessToken,
    user,
    loading,
    error,
    loginWithGoogle,
    refreshSession,
    logout,
    setError,
  }), [accessToken, user, loading, error, loginWithGoogle, refreshSession, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
