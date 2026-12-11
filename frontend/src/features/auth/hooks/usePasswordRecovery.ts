import { useEffect, useState } from 'react'
import {
  requestPasswordRecovery,
  resetPassword,
  verifyPasswordRecoveryCode,
} from '../api/password-recovery'

type PasswordRecoveryStep = 'email' | 'code' | 'password'

export function usePasswordRecovery() {
  const [step, setStep] = useState<PasswordRecoveryStep>('email')
  const [email, setEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [codeRequestCount, setCodeRequestCount] = useState(0)
  const [resendAvailableAt, setResendAvailableAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (step !== 'code') return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [step])

  const resendInSeconds = Math.max(
    0,
    Math.ceil((resendAvailableAt - now) / 1000),
  )

  async function requestCode(recoveryEmail: string): Promise<void> {
    setIsLoading(true)
    setError('')

    try {
      const response = await requestPasswordRecovery(recoveryEmail)
      const requestedAt = Date.now()

      setEmail(recoveryEmail)
      setNow(requestedAt)
      setResendAvailableAt(requestedAt + response.reenvioEmSegundos * 1000)
      setCodeRequestCount((current) => current + 1)
      setStep('code')
    } catch (requestError) {
      if (requestError instanceof Error) {
        setError(requestError.message)
      } else {
        setError('Não foi possível solicitar o código.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  async function verifyCode(codigo: string): Promise<void> {
    setIsLoading(true)
    setError('')

    try {
      const response = await verifyPasswordRecoveryCode({ email, codigo })

      setResetToken(response.redefinicaoToken)
      setStep('password')
    } catch (requestError) {
      if (requestError instanceof Error) {
        setError(requestError.message)
      } else {
        setError('Não foi possível verificar o código.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  async function changePassword(
    novaSenha: string,
    confirmacaoSenha: string,
  ): Promise<boolean> {
    setIsLoading(true)
    setError('')

    try {
      await resetPassword({
        redefinicaoToken: resetToken,
        novaSenha,
        confirmacaoSenha,
      })

      return true
    } catch (requestError) {
      if (requestError instanceof Error) {
        setError(requestError.message)

        if (/sessão de recuperação/i.test(requestError.message)) {
          setResetToken('')
          setStep('email')
        }
      } else {
        setError('Não foi possível alterar a senha.')
      }

      return false
    } finally {
      setIsLoading(false)
    }
  }

  function restart() {
    setError('')
    setStep('email')
  }

  return {
    changePassword,
    codeRequestCount,
    email,
    error,
    isLoading,
    requestCode,
    resendInSeconds,
    setError,
    step,
    restart,
    verifyCode,
  }
}
