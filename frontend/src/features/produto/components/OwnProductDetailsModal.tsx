import { useRef, useState, type ReactNode } from 'react'
import { Button } from '../../../shared/components/Button'
import { Modal } from '../../../shared/components/Modal'
import {
  buildThumbnailUrl,
  THUMBNAIL_WIDTH,
} from '../../../shared/lib/buildThumbnailUrl'
import { formatCurrency } from '../../../shared/lib/formatCurrency'
import { formatDate } from '../../../shared/lib/formatDate'
import { PRODUCT_CATEGORY_LABELS } from '../constants'
import { getOwnProductStatus } from '../lib/own-product-status'
import type { Product, ProductRegistration } from '../types'
import { TrophyIcon } from './OwnProductCard'

interface OwnProductDetailsModalProps {
  product: Product
  onClose: () => void
  onEdit: () => void
}

function formatRegistration(registro: ProductRegistration): string {
  return [
    registro.tipo === 'Outro' && registro.tipoOutros
      ? registro.tipoOutros
      : registro.tipo,
    registro.numero ? `nº ${registro.numero}` : '',
    registro.dataValidade ? `válido até ${formatDate(registro.dataValidade)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function OwnProductDetailsModal({
  product,
  onClose,
  onEdit,
}: OwnProductDetailsModalProps) {
  const editRef = useRef<HTMLButtonElement>(null)
  const [photoIndex, setPhotoIndex] = useState(0)
  const status = getOwnProductStatus(product)
  const categoria =
    PRODUCT_CATEGORY_LABELS[product.categoria] ?? product.categoria
  const photos = [...product.fotosDivulgacao, ...product.fotosAvaliacao]
  const selected = photos[photoIndex] ?? photos[0]

  return (
    <Modal
      title={product.nome}
      onClose={onClose}
      initialFocusRef={editRef}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <button
            ref={editRef}
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-darker focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <EditIcon />
            Editar produto
          </button>
        </div>
      }
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <div className="aspect-square overflow-hidden rounded-xl bg-slate-100">
            {selected ? (
              <img
                src={buildThumbnailUrl(selected.url, THUMBNAIL_WIDTH.detail)}
                alt={`${product.nome}, foto ${photoIndex + 1} de ${photos.length}`}
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="grid h-full place-items-center text-sm text-text-muted">
                Sem fotos
              </span>
            )}
          </div>
          {photos.length > 1 ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {photos.map((photo, index) => (
                <button
                  key={`${photo.url}-${index}`}
                  type="button"
                  aria-label={`Ver foto ${index + 1}${index >= product.fotosDivulgacao.length ? ' (avaliação)' : ''}`}
                  aria-pressed={index === photoIndex}
                  onClick={() => setPhotoIndex(index)}
                  className={`h-16 w-16 overflow-hidden rounded-lg bg-slate-100 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    index === photoIndex ? 'ring-2 ring-primary' : 'opacity-60'
                  }`}
                >
                  <img
                    src={buildThumbnailUrl(photo.url, THUMBNAIL_WIDTH.gallery)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="min-w-0 space-y-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary-background px-2.5 py-0.5 text-[11px] font-bold text-primary-darker">
                {categoria}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 sm:text-[11px] ${status.badgeClasses}`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dotClasses}`}
                />
                {status.label}
              </span>
            </div>
            <p className="mt-2 text-sm text-text-muted">{status.description}</p>
            <p className="mt-1.5">
              <span className="text-xl font-extrabold text-foreground">
                {formatCurrency(product.valorCentavos)}
              </span>
              <span className="text-sm text-text-muted">
                {' '}/ {product.unidadeMedida.toLowerCase()}
              </span>
            </p>
          </div>
          {product.motivoRejeicao ? (
            <div className="rounded-lg border border-danger-border bg-danger-soft p-3 text-sm text-danger">
              <strong>Motivo:</strong> {product.motivoRejeicao}
            </div>
          ) : null}
          {product.camposAlterados?.length ? (
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
              <strong>Em revisão:</strong> {product.camposAlterados.join(', ')}.
              O produto fica fora do catálogo até a aprovação.
            </div>
          ) : null}
          <DetailSection title="Descrição breve">
            <p className="text-sm leading-6">{product.descricaoBreve}</p>
          </DetailSection>
          <DetailSection title="Descrição completa">
            <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
              {product.descricao}
            </p>
          </DetailSection>
          {product.observacoes ? (
            <DetailSection title="Outras informações">
              <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                {product.observacoes}
              </p>
            </DetailSection>
          ) : null}
          <DetailSection title="Selo Arte e registros">
            {product.registros.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {product.registros.map((registro, index) => (
                  <li
                    key={index}
                    className="inline-flex items-center rounded-lg bg-approved-soft px-2.5 py-1 text-sm font-semibold text-primary-darker"
                  >
                    {formatRegistration(registro)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">Nenhum registro informado</p>
            )}
          </DetailSection>
          <DetailSection title="Premiações">
            {product.premiacoes.length ? (
              <ul className="space-y-2">
                {product.premiacoes.map((premiacao, index) => (
                  <li
                    key={index}
                    className="rounded-lg border border-border-soft bg-background-secondary/60 p-3"
                  >
                    <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <span className="text-pending">
                        <TrophyIcon />
                      </span>
                      {premiacao.nome}
                      <span className="font-semibold text-text-muted">
                        · {premiacao.ano}
                      </span>
                    </p>
                    {premiacao.descricao ? (
                      <p className="mt-0.5 text-sm text-slate-700">
                        {premiacao.descricao}
                      </p>
                    ) : null}
                    {premiacao.comprovante?.url ? (
                      <a
                        href={premiacao.comprovante.url}
                        download={premiacao.comprovante.nomeOriginal}
                        className="mt-1 inline-block text-sm text-primary underline"
                      >
                        Baixar comprovante ({premiacao.comprovante.nomeOriginal})
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">
                Nenhuma premiação cadastrada
              </p>
            )}
          </DetailSection>
        </div>
      </div>
    </Modal>
  )
}

function DetailSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-text-muted">
        {title}
      </h3>
      {children}
    </div>
  )
}

function EditIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  )
}
