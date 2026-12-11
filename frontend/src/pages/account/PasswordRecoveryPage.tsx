import { Link, Navigate, useNavigate } from 'react-router-dom'
import { PasswordRecoveryForm } from '../../features/auth/components/PasswordRecoveryForm'
import { useSession } from '../../features/auth/session-context'

export function PasswordRecoveryPage() {
  const navigate = useNavigate()
  const { authenticated, isAdmin } = useSession()

  if (authenticated) return <Navigate to={isAdmin ? '/backoffice' : '/minha-conta/perfil'} replace />

  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="text-2xl font-bold">Recuperar senha</h1>
      <PasswordRecoveryForm
        onSuccess={() =>
          navigate('/minha-conta/login', {
            replace: true,
            state: { loginNotice: 'Senha alterada. Entre com a nova senha.' },
          })
        }
      />
      <Link to="/minha-conta/login" className="mt-6 inline-block underline">
        Voltar ao login
      </Link>
    </main>
  )
}
