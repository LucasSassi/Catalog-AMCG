export interface LoginCredentials {
  email: string
  senha: string
}

export interface RegisterCredentials {
  nome: string
  email: string
  senha: string
}

export type AuthUserRole = 'admin' | 'usuario'

export interface AuthUser {
  id: string
  nome: string
  email: string
  role: AuthUserRole
  createdAt: string
  updatedAt: string
}

export interface LoginResponse {
  usuario: AuthUser
  token: string
}

export interface PasswordRecoveryRequestResponse {
  reenvioEmSegundos: number
}

export interface PasswordRecoveryCodeCredentials {
  email: string
  codigo: string
}

export interface PasswordRecoveryCodeResponse {
  redefinicaoToken: string
}

export interface PasswordResetCredentials {
  redefinicaoToken: string
  novaSenha: string
  confirmacaoSenha: string
}
