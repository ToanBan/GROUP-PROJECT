import axios, { type InternalAxiosRequestConfig } from 'axios'
import { z } from 'zod'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'

const invalidAccessTokenSchema = z.object({
  error: z.object({ code: z.literal('invalid_access_token') }),
})

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  authRetry?: boolean
}

export type ApiAuthHandlers = {
  refreshAccessToken: () => Promise<string | null>
  onSessionExpired: () => void
}

let accessToken: string | null = null
let authHandlers: ApiAuthHandlers | null = null

export const apiClient = axios.create({
  baseURL: apiUrl.replace(/\/$/, ''),
  withCredentials: true,
})

export function setApiAccessToken(token: string | null) {
  accessToken = token
}

export function setApiAuthHandlers(handlers: ApiAuthHandlers | null) {
  authHandlers = handlers
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`)
  } else {
    config.headers.delete('Authorization')
  }
  return config
})

apiClient.interceptors.response.use(undefined, async (cause: unknown) => {
  if (!axios.isAxiosError(cause) || cause.response?.status !== 401 || !cause.config) {
    return Promise.reject(cause)
  }

  const request = cause.config as RetriableRequestConfig
  if (request.authRetry) {
    authHandlers?.onSessionExpired()
    return Promise.reject(cause)
  }
  if (!invalidAccessTokenSchema.safeParse(cause.response.data).success || !authHandlers) {
    return Promise.reject(cause)
  }

  request.authRetry = true
  const refreshedToken = await authHandlers.refreshAccessToken()
  if (!refreshedToken) {
    return Promise.reject(cause)
  }

  setApiAccessToken(refreshedToken)
  request.headers.set('Authorization', `Bearer ${refreshedToken}`)
  return apiClient.request(request)
})
