import { Link } from 'react-router-dom'
import { useSiteMode } from '../../features/configuracao/hooks/useSiteMode'
import { ProducerCard } from '../../features/produtor/components/ProducerCard'
import { useCatalogProducers } from '../../features/produtor/hooks/useCatalogProducers'
import { Button } from '../../shared/components/Button'
import { CatalogEmptyState } from '../../shared/components/CatalogEmptyState'
import { Feedback } from '../../shared/components/Feedback'

export function ProducersPage() {
  const { producers, isLoading, error, hasNext, loadMore, retry } =
    useCatalogProducers()
  const siteMode = useSiteMode()
  const isFirstLoad = producers.length === 0
  const isLoadingPage = siteMode.isLoading || (isFirstLoad && isLoading)
  const showEnrollmentNotice =
    !isLoadingPage &&
    (siteMode.isInscriptionPeriod || (isFirstLoad && !error))

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold uppercase tracking-wide text-foreground sm:text-3xl">
          Nossos Produtores
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Conheça os produtores aprovados do Catálogo dos Campos Gerais.
        </p>
      </div>

      {isLoadingPage ? <Feedback title="Carregando produtores..." /> : null}

      {!isLoadingPage && !siteMode.isInscriptionPeriod && isFirstLoad && error ? (
        <div className="flex flex-col items-center gap-4">
          <Feedback
            tone="error"
            title="Não foi possível carregar os produtores"
            description={error}
          />
          <Button onClick={retry}>Tentar novamente</Button>
        </div>
      ) : null}

      {showEnrollmentNotice ? (
        <CatalogEmptyState description="Estamos reunindo os produtores dos Campos Gerais. Em breve eles estarão disponíveis aqui. É produtor da região? Inscreva-se para fazer parte do catálogo." />
      ) : null}

      {!isLoadingPage && !siteMode.isInscriptionPeriod && !isFirstLoad ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {producers.map((producer) => (
              <ProducerCard key={producer.id} producer={producer} />
            ))}
          </div>

          {error && !isLoading ? (
            <div
              role="alert"
              className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm text-red-800"
            >
              <p>Não foi possível carregar mais produtores. {error}</p>
              <Button variant="secondary" onClick={retry}>
                Tentar novamente
              </Button>
            </div>
          ) : null}

          {hasNext ? (
            <div className="mt-8 flex justify-center">
              <Button
                variant="secondary"
                onClick={loadMore}
                disabled={isLoading}
                aria-busy={isLoading}
              >
                {isLoading ? 'Carregando...' : 'Carregar mais'}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="mt-8 text-center">
        <Link
          to="/"
          className="text-sm font-semibold text-primary-darker hover:underline"
        >
          Voltar ao catálogo
        </Link>
      </div>
    </main>
  )
}
