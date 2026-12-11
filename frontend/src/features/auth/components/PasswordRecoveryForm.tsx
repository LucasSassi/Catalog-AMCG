import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../../shared/components/Button'
import {
  revealField,
  revealFirstInvalidField,
} from '../../../shared/lib/form-validation'
import { usePasswordRecovery } from '../hooks/usePasswordRecovery'

interface PasswordRecoveryFormProps {
  onSuccess: () => void
}

interface StepProps {
  error: string
  isLoading: boolean
  onError: (message: string) => void
}

interface EmailStepProps extends StepProps {
  initialEmail: string
  onSubmit: (email: string) => Promise<void>
}

interface CodeStepProps extends StepProps {
  email: string
  resendInSeconds: number
  onSubmit: (code: string) => Promise<void>
  onResend: () => Promise<void>
  onChangeEmail: () => void
}

interface PasswordStepProps extends StepProps {
  onSubmit: (password: string, confirmation: string) => Promise<void>
}

const FIELD_CLASS =
  'min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-primary'
const LABEL_CLASS = 'mb-1.5 block text-sm font-medium text-slate-700'

export function PasswordRecoveryForm({ onSuccess }: PasswordRecoveryFormProps) {
  const {
    changePassword,
    codeRequestCount,
    email,
    error,
    isLoading,
    requestCode,
    resendInSeconds,
    restart,
    setError,
    step,
    verifyCode,
  } = usePasswordRecovery()

  async function handlePasswordSubmit(password: string, confirmation: string) {
    const didChange = await changePassword(password, confirmation)

    if (didChange) {
      onSuccess()
    }
  }

  const stepProps = { error, isLoading, onError: setError }

  if (step === 'email') {
    return (
      <EmailStep {...stepProps} initialEmail={email} onSubmit={requestCode} />
    )
  }

  if (step === 'code') {
    return (
      <CodeStep
        key={codeRequestCount}
        {...stepProps}
        email={email}
        resendInSeconds={resendInSeconds}
        onSubmit={verifyCode}
        onResend={() => requestCode(email)}
        onChangeEmail={restart}
      />
    )
  }

  return <PasswordStep {...stepProps} onSubmit={handlePasswordSubmit} />
}

function EmailStep({
  error,
  initialEmail,
  isLoading,
  onError,
  onSubmit,
}: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = revealFirstInvalidField(event.currentTarget)
    if (invalid) {
      onError(invalid)
      return
    }

    void onSubmit(email)
  }

  return (
    <form noValidate className="mt-6 space-y-5" onSubmit={handleSubmit}>
      <p className="text-sm leading-6 text-slate-600">
        Informe o e-mail da sua conta para receber um código de recuperação.
      </p>

      <label className="block">
        <span className={LABEL_CLASS}>E-mail</span>
        <input
          required
          autoFocus
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={FIELD_CLASS}
          placeholder="nome@email.com"
        />
      </label>

      <StepError message={error} />

      <Button type="submit" fullWidth disabled={isLoading}>
        {isLoading ? 'Enviando...' : 'Enviar código'}
      </Button>
    </form>
  )
}

function CodeStep({
  email,
  error,
  isLoading,
  onChangeEmail,
  onError,
  onResend,
  onSubmit,
  resendInSeconds,
}: CodeStepProps) {
  const [code, setCode] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = revealFirstInvalidField(event.currentTarget)
    if (invalid) {
      onError(invalid)
      return
    }

    void onSubmit(code)
  }

  return (
    <form noValidate className="mt-6 space-y-5" onSubmit={handleSubmit}>
      <p role="status" className="text-sm leading-6 text-slate-600">
        Se houver uma conta com o e-mail{' '}
        <strong className="break-words">{email}</strong>, enviamos um código de
        6 dígitos. Ele vale por 10 minutos.
      </p>

      <label className="block">
        <span className={LABEL_CLASS}>Código de verificação</span>
        <input
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          title="Digite os 6 números enviados por e-mail"
          placeholder="000000"
          value={code}
          onChange={(event) =>
            setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
          }
          className="block w-full max-w-[12rem] rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] focus:border-primary focus:outline-none"
        />
      </label>

      <StepError message={error} />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? 'Aguarde...' : 'Confirmar código'}
        </Button>
        <Button
          variant="secondary"
          disabled={isLoading || resendInSeconds > 0}
          onClick={() => void onResend()}
        >
          {resendInSeconds > 0
            ? `Reenviar código (${resendInSeconds}s)`
            : 'Reenviar código'}
        </Button>
        <Button variant="ghost" disabled={isLoading} onClick={onChangeEmail}>
          Usar outro e-mail
        </Button>
      </div>

      <p className="text-xs leading-5 text-text-muted">
        Não recebeu? Confira a caixa de spam.
      </p>
    </form>
  )
}

function PasswordStep({
  error,
  isLoading,
  onError,
  onSubmit,
}: PasswordStepProps) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const confirmationRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = revealFirstInvalidField(event.currentTarget)
    if (invalid) {
      onError(invalid)
      return
    }

    if (password !== confirmation) {
      onError('As senhas não coincidem.')
      if (confirmationRef.current) {
        revealField(confirmationRef.current)
      }
      return
    }

    void onSubmit(password, confirmation)
  }

  return (
    <form noValidate className="mt-6 space-y-5" onSubmit={handleSubmit}>
      <p className="text-sm leading-6 text-slate-600">
        Código confirmado. Escolha a nova senha da sua conta.
      </p>

      <label className="block">
        <span className={LABEL_CLASS}>Nova senha</span>
        <input
          required
          autoFocus
          type="password"
          autoComplete="new-password"
          minLength={6}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={FIELD_CLASS}
          placeholder="Mínimo 6 caracteres"
        />
      </label>

      <label className="block">
        <span className={LABEL_CLASS}>Confirme a nova senha</span>
        <input
          ref={confirmationRef}
          required
          type="password"
          autoComplete="new-password"
          minLength={6}
          maxLength={128}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          className={FIELD_CLASS}
          placeholder="Repita a nova senha"
        />
      </label>

      <StepError message={error} />

      <Button type="submit" fullWidth disabled={isLoading}>
        {isLoading ? 'Salvando...' : 'Alterar senha'}
      </Button>
    </form>
  )
}

function StepError({ message }: { message: string }) {
  if (!message) return null

  return (
    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">
      {message}
    </p>
  )
}
