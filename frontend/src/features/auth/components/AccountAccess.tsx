import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../session-context'
import { buildThumbnailUrl, THUMBNAIL_WIDTH } from '../../../shared/lib/buildThumbnailUrl'
import { getInitials } from '../../../shared/lib/review-status'

export function AccountAccess({ onClick }: { onClick?: () => void }) {
  const { authenticated, isAdmin, profile } = useSession()
  const producer = profile?.produtor
  const image = producer?.logo ?? producer?.fotos[0]
  const label = isAdmin ? 'Acessar painel' : 'Meu perfil'

  if (!authenticated) {
    return (
      <Link to="/minha-conta/login" onClick={onClick}
        className="inline-flex min-h-11 items-center rounded-full bg-accent-yellow px-5 text-sm font-bold text-foreground transition hover:bg-accent-yellow-soft">
        Entrar
      </Link>
    )
  }

  return (
    <Link to={isAdmin ? '/backoffice' : '/minha-conta/perfil'} onClick={onClick}
      aria-label={label} title={label}
      className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-accent-yellow-soft bg-white text-sm font-extrabold text-foreground transition hover:ring-2 hover:ring-accent-yellow-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
      <AccountImage key={image?.url ?? ''} src={image?.url}
        initials={producer ? getInitials(producer.nomeEmpresa) : ''} />
    </Link>
  )
}

function AccountImage({ src, initials }: { src?: string; initials: string }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return <img src={buildThumbnailUrl(src, THUMBNAIL_WIDTH.avatar)} alt=""
      className="h-full w-full object-cover" onError={() => setFailed(true)} />
  }
  if (initials) return <span aria-hidden="true">{initials}</span>
  return (
    <svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </svg>
  )
}
