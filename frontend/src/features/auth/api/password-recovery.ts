import { apiRequest } from '../../../shared/api/client'
import type {
  PasswordRecoveryCodeCredentials,
  PasswordRecoveryCodeResponse,
  PasswordRecoveryRequestResponse,
  PasswordResetCredentials,
} from '../types'

export function requestPasswordRecovery(
  email: string,
): Promise<PasswordRecoveryRequestResponse> {
  return apiRequest<PasswordRecoveryRequestResponse>(
    '/api/usuarios/recuperar-senha/solicitar',
    { method: 'POST', body: { email } },
  )
}

export function verifyPasswordRecoveryCode(
  credentials: PasswordRecoveryCodeCredentials,
): Promise<PasswordRecoveryCodeResponse> {
  return apiRequest<PasswordRecoveryCodeResponse>(
    '/api/usuarios/recuperar-senha/verificar',
    { method: 'POST', body: credentials },
  )
}

export function resetPassword(
  credentials: PasswordResetCredentials,
): Promise<void> {
  return apiRequest<void>('/api/usuarios/recuperar-senha/redefinir', {
    method: 'POST',
    body: credentials,
  })
}
