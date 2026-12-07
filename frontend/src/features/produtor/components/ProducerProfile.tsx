import { useState, type ReactNode } from 'react'
import { buildWhatsAppUrl } from '../../produto/lib/whatsapp'
import logoPlaceholder from '../../../shared/assets/logo-catalogo-campos-gerais.webp'
import { WhatsAppIcon } from '../../../shared/components/WhatsAppIcon'
import {
  buildThumbnailUrl,
  THUMBNAIL_WIDTH,
} from '../../../shared/lib/buildThumbnailUrl'
import { SOCIAL_NETWORK_LABELS } from '../constants'
import { formatPhoneDisplay } from '../lib/format-phone'
import {
  buildSocialProfileUrl,
  formatSocialHandle,
} from '../lib/social-url'
import type { CatalogProducer, ProducerFile } from '../types'

interface ProducerProfileProps {
  producer: CatalogProducer
}

export function ProducerProfile({ producer }: ProducerProfileProps) {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0)

  const gallery = producer.logo
    ? [producer.logo, ...(producer.fotos ?? [])]
    : (producer.fotos ?? [])
  const hasLogo = Boolean(producer.logo)
  const hasGallery = gallery.length > 0
  const hasMultiplePhotos = gallery.length > 1
  const mainPhoto = gallery[selectedPhotoIndex] ?? gallery[0]
  const isLogoSelected = hasLogo && selectedPhotoIndex === 0

  const whatsappUrl = buildWhatsAppUrl({
    telefone: producer.telefone,
    nomeProdutor: producer.nome,
  })

  // Sem `endereco`: o produtor optou por não exibir o endereço; mostra só o município.
  const endereco = producer.endereco
  const addressLabel = endereco
    ? `${endereco.rua}, ${endereco.bairro}, ${endereco.cidade} - ${endereco.estado}${
        endereco.cep ? `, CEP ${formatCep(endereco.cep)}` : ''
      }`
    : `${producer.municipio} - PR`

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    endereco
      ? `${endereco.rua}, ${endereco.cidade} - ${endereco.estado}`
      : `${producer.municipio} - PR`,
  )}`

  return (
    <div
      className={`grid gap-8 ${hasGallery ? 'lg:grid-cols-[1fr_1.2fr]' : ''}`}
    >
      <div className="flex min-w-0 flex-col">
        <h3 className="font-serif text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {producer.nome}
        </h3>

        {producer.historia ? (
          <p className="mt-4 text-sm leading-7 text-slate-600 sm:text-[15px]">
            {producer.historia}
          </p>
        ) : null}

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-900">
              {producer.municipio}
            </span>
            <div
              className={`ml-auto inline-flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md sm:h-20 sm:w-20 ${
                producer.logo
                  ? 'border border-border-soft bg-white'
                  : 'bg-foreground px-1.5'
              }`}
            >
              <img
                src={
                  producer.logo
                    ? buildThumbnailUrl(
                        producer.logo.url,
                        THUMBNAIL_WIDTH.gallery,
                      )
                    : logoPlaceholder
                }
                alt={producer.logo ? `Logo de ${producer.nome}` : ''}
                width={80}
                height={80}
                loading="lazy"
                decoding="async"
                className={`h-full w-full ${
                  producer.logo
                    ? 'object-cover object-center'
                    : 'object-contain'
                }`}
              />
            </div>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            <ContactRow label={endereco ? 'Endereço' : 'Município'}>
              <span
                className="min-w-0 flex-1 break-words text-slate-800"
                title={addressLabel}
              >
                {addressLabel}
              </span>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Abrir endereço no mapa"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-white transition hover:bg-primary-darker"
              >
                <MapPinIcon />
              </a>
            </ContactRow>

            <ContactRow label="Contato">
              <span className="min-w-0 flex-1 truncate text-slate-800">
                {formatPhoneDisplay(producer.telefone)}
              </span>
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Conversar com ${producer.nome} pelo WhatsApp`}
                  title="Conversar pelo WhatsApp"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-white transition hover:bg-primary-darker"
                >
                  <WhatsAppIcon />
                </a>
              ) : null}
            </ContactRow>

            {(producer.redesSociais ?? []).map((rede) => (
              <ContactRow
                key={rede.tipo}
                label={SOCIAL_NETWORK_LABELS[rede.tipo]}
              >
                <a
                  href={buildSocialProfileUrl(rede.tipo, rede.handle)}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate font-medium text-primary-darker hover:underline"
                >
                  {formatSocialHandle(rede)}
                </a>
              </ContactRow>
            ))}

            {producer.site ? (
              <ContactRow label="Site">
                <a
                  href={producer.site}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate font-medium text-primary-darker hover:underline"
                >
                  {displaySite(producer.site)}
                </a>
              </ContactRow>
            ) : null}
          </dl>
        </div>
      </div>

      {hasGallery && mainPhoto ? (
        <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <div
            className={`overflow-hidden rounded-2xl bg-slate-100 ${
              isLogoSelected ? 'p-8' : ''
            }`}
          >
            <img
              src={buildThumbnailUrl(mainPhoto.url, THUMBNAIL_WIDTH.detail)}
              alt={
                isLogoSelected
                  ? `Logo de ${producer.nome}`
                  : `Foto de ${producer.nome}`
              }
              width={900}
              height={900}
              loading="eager"
              decoding="async"
              className={`aspect-square w-full ${
                isLogoSelected ? 'object-contain' : 'object-cover'
              }`}
            />
          </div>

          {hasMultiplePhotos ? (
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {gallery.map((photo, index) => {
                const isLogoThumb = hasLogo && index === 0
                return (
                  <ThumbnailButton
                    key={`${photo.url}-${index}`}
                    photo={photo}
                    selected={index === selectedPhotoIndex}
                    onSelect={() => setSelectedPhotoIndex(index)}
                    alt={
                      isLogoThumb
                        ? `Logo de ${producer.nome}`
                        : `Miniatura ${index + 1} de ${producer.nome}`
                    }
                    contain={isLogoThumb}
                  />
                )
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function ContactRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:items-center">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
        {children}
      </dd>
    </div>
  )
}

function ThumbnailButton({
  photo,
  selected,
  onSelect,
  alt,
  contain = false,
}: {
  photo: ProducerFile
  selected: boolean
  onSelect: () => void
  alt: string
  contain?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`aspect-square w-full overflow-hidden rounded-xl border-2 bg-slate-100 ${
        selected ? 'border-primary' : 'border-transparent'
      } ${contain ? 'p-1.5' : ''}`}
    >
      <img
        src={buildThumbnailUrl(photo.url, THUMBNAIL_WIDTH.gallery)}
        alt={alt}
        width={160}
        height={160}
        loading="lazy"
        decoding="async"
        className={`h-full w-full ${contain ? 'object-contain' : 'object-cover'}`}
      />
    </button>
  )
}

function displaySite(site: string): string {
  try {
    return new URL(site).host.replace(/^www\./, '')
  } catch {
    return site
  }
}

function MapPinIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  )
}

function formatCep(cep: string): string {
  const digits = cep.replace(/\D/g, '')
  return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : cep
}
