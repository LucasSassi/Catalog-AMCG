import {
  buildThumbnailUrl,
  THUMBNAIL_WIDTH,
} from '../../../shared/lib/buildThumbnailUrl'
import { formatCurrency } from '../../../shared/lib/formatCurrency'
import { getOwnProductStatus } from '../lib/own-product-status'
import type { Product } from '../types'

interface OwnProductCardProps {
  product: Product
  municipio?: string
  onOpen: () => void
}

export function OwnProductCard({
  product,
  municipio,
  onOpen,
}: OwnProductCardProps) {
  const status = getOwnProductStatus(product)
  const premiado = product.premiacoes.length > 0
  const image = product.fotosDivulgacao[0] ?? product.fotosAvaliacao[0]

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${product.nome}, ${status.label}${premiado ? ', premiado' : ''}. Ver detalhes`}
      className="group relative block h-40 w-full cursor-pointer overflow-hidden rounded-2xl bg-foreground text-left text-white shadow-sm ring-0 ring-primary transition duration-250 ease-out hover:-translate-y-1 hover:shadow-[0_16px_32px_-12px_rgba(10,59,37,0.55)] hover:ring-2 focus-visible:-translate-y-1 focus-visible:shadow-[0_16px_32px_-12px_rgba(10,59,37,0.55)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-44 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0"
    >
      {image ? (
        <img
          src={buildThumbnailUrl(image.url, THUMBNAIL_WIDTH.card)}
          alt=""
          width={600}
          height={600}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition duration-250 ease-out group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-focus-visible:scale-100"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center pb-10 text-xs font-semibold text-surface">
          Sem foto de divulgação
        </span>
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,59,37,0.35)_0%,rgba(10,59,37,0)_28%,rgba(10,59,37,0)_38%,rgba(10,59,37,0.92)_100%)]"
      />
      <span className="absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
        <span
          className={`inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm ring-1 sm:text-[11px] ${status.badgeClasses}`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dotClasses}`}
          />
          <span className="truncate">{status.label}</span>
        </span>
        {premiado ? (
          <span
            role="img"
            aria-label="Premiado"
            title="Premiado"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-yellow-soft text-foreground shadow-sm"
          >
            <TrophyIcon />
          </span>
        ) : null}
      </span>
      <span className="absolute inset-x-2.5 bottom-2.5 flex flex-col items-start gap-1.5 sm:inset-x-3 sm:bottom-3">
        <span className="w-full min-w-0">
          <span className="line-clamp-2 block text-sm font-extrabold leading-tight sm:text-[15px]">
            {product.nome}
          </span>
          {municipio ? (
            <span className="mt-0.5 block truncate text-[11px] text-surface sm:text-xs">
              {municipio}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 rounded-[10px] bg-white px-2 py-1 text-xs font-extrabold text-foreground sm:text-[13px]">
          {formatCurrency(product.valorCentavos)}
        </span>
      </span>
    </button>
  )
}

export function TrophyIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
  )
}
