import { createContext, useContext } from 'react'
import type { Producer, ProfileResponse } from '../produtor/types'

export interface Session {
  authenticated: boolean
  isAdmin: boolean
  profile: ProfileResponse | null
  loading: boolean
  error: string
  reloadProfile: () => void
  updateProducer: (producer: Producer) => void
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession precisa de SessionProvider')
  return session
}
