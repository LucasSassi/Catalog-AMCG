import { Link } from 'react-router-dom'

const DEFAULT_DESCRIPTION =
  'Estamos reunindo os produtores dos Campos Gerais. Em breve os produtos estarão disponíveis aqui. É produtor da região? Inscreva-se para fazer parte do catálogo.'

interface CatalogEmptyStateProps {
  description?: string
}

export function CatalogEmptyState({
  description = DEFAULT_DESCRIPTION,
}: CatalogEmptyStateProps) {
  return (
    <section
      aria-labelledby="catalogo-inscricoes-titulo"
      className="flex flex-col items-center gap-4 rounded-2xl border border-muted bg-secondary-background px-6 py-12 text-center sm:px-10"
    >
      <span
        aria-hidden="true"
        className="grid h-14 w-14 place-items-center rounded-full bg-approved-soft text-primary-darker"
      >
        <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21v-9" />
          <path d="M12 12c0-4 2.5-6.5 7-7 0 4.5-2.5 7-7 7z" />
          <path d="M12 15c0-3.5-2-5.5-6-6 0 3.5 2 6 6 6z" />
        </svg>
      </span>
      <h2
        id="catalogo-inscricoes-titulo"
        className="text-xl font-extrabold text-foreground sm:text-2xl"
      >
        Catálogo em fase de inscrições
      </h2>
      <p className="max-w-xl text-sm leading-6 text-text-muted sm:text-base">
        {description}
      </p>
      <Link
        to="/minha-conta/login?modo=cadastro"
        className="mt-2 inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-darker"
      >
        Quero me inscrever
      </Link>
    </section>
  )
}
