import {
  useCallback, useEffect, useRef, useState,
  useSyncExternalStore, type ReactNode,
} from 'react'
import {
  AUTH_CHANGED_EVENT, getAuthToken, getAuthTokenExpiresAt,
  isAdminAuthToken, isAuthTokenValid, removeAuthToken,
} from '../../shared/api/auth-token'
import { getMyProfile } from '../produtor/api/producers'
import type { Producer, ProfileResponse } from '../produtor/types'
import { SessionContext } from './session-context'

function subscribe(listener: () => void) {
  window.addEventListener(AUTH_CHANGED_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(AUTH_CHANGED_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const token = useSyncExternalStore(subscribe, getAuthToken, () => null)
  const authenticated = isAuthTokenValid()
  const isAdmin = isAdminAuthToken()
  const [version, setVersion] = useState(0)
  const requestVersion = useRef(0)
  const [result, setResult] = useState<{
    token: string | null
    version: number
    profile: ProfileResponse | null
    error: string
  } | null>(null)
  const reloadProfile = useCallback(() => setVersion((value) => value + 1), [])
  const updateProducer = useCallback((producer: Producer) => {
    requestVersion.current += 1
    setResult({ token, version, profile: { vinculado: true, produtor: producer }, error: '' })
  }, [token, version])

  useEffect(() => {
    const expiresAt = getAuthTokenExpiresAt()
    if (!token) return
    let timeout: number
    function expire() {
      if (getAuthToken() !== token) return
      const remaining = (expiresAt ?? 0) - Date.now()
      if (remaining <= 0) removeAuthToken()
      else timeout = window.setTimeout(expire, Math.min(remaining, 2_147_483_647))
    }
    expire()
    return () => window.clearTimeout(timeout)
  }, [token])

  useEffect(() => {
    if (!authenticated || isAdmin) return
    const request = ++requestVersion.current
    let current = true
    getMyProfile().then((profile) => {
      if (current && request === requestVersion.current) setResult({ token, version, profile, error: '' })
    }).catch((error: unknown) => {
      if (current && request === requestVersion.current) setResult({ token, version, profile: null,
        error: error instanceof Error ? error.message : 'Falha ao carregar perfil' })
    })
    return () => { current = false }
  }, [token, authenticated, isAdmin, version])

  const current = authenticated && !isAdmin && result?.token === token && result.version === version
    ? result : null

  return (
    <SessionContext.Provider value={{
      authenticated, isAdmin, profile: current?.profile ?? null,
      loading: authenticated && !isAdmin && !current,
      error: current?.error ?? '', reloadProfile, updateProducer,
    }}>
      {children}
    </SessionContext.Provider>
  )
}

