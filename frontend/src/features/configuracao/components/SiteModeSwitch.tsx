import { useId, useRef, useState } from 'react'
import { Button } from '../../../shared/components/Button'
import { Modal } from '../../../shared/components/Modal'
import { useToast } from '../../../shared/hooks/useToast'
import type { SiteModeState } from '../hooks/useSiteMode'
import type { SiteMode } from '../types'

const CONFIRMATION_TEXT = 'Confirmar'

const SITE_MODE_LABELS: Record<SiteMode, string> = {
  CATALOGO: 'Catálogo aberto',
  INSCRICOES: 'Período de inscrições',
}

const MODE_CHANGE_DESCRIPTIONS: Record<SiteMode, string> = {
  INSCRICOES:
    'O catálogo público deixa de mostrar produtos e produtores, inclusive destaques, buscas e páginas de detalhe. Os visitantes verão apenas o aviso para se inscrever. Os banners continuam aparecendo.',
  CATALOGO:
    'Os produtos e produtores aprovados voltam a aparecer no catálogo público, com destaques, buscas e páginas de detalhe.',
}

export function SiteModeSwitch({ siteMode }: { siteMode: SiteModeState }) {
  const { showToast } = useToast()
  const labelId = useId()
  const statusId = useId()
  const [targetMode, setTargetMode] = useState<SiteMode | null>(null)

  const isCatalogOpen = siteMode.mode === 'CATALOGO'

  function openConfirmation() {
    if (!siteMode.mode) {
      return
    }

    siteMode.clearSaveError()
    setTargetMode(isCatalogOpen ? 'INSCRICOES' : 'CATALOGO')
  }

  function closeConfirmation() {
    if (siteMode.isSaving) {
      return
    }

    setTargetMode(null)
  }

  async function confirm(nextMode: SiteMode) {
    const saved = await siteMode.changeMode(nextMode)

    if (saved) {
      setTargetMode(null)
      showToast({ message: `Modo do site: ${SITE_MODE_LABELS[nextMode]}.` })
    }
  }

  let statusText = 'Carregando...'

  if (siteMode.mode) {
    statusText = SITE_MODE_LABELS[siteMode.mode]
  } else if (!siteMode.isLoading && siteMode.error) {
    statusText = 'Modo indisponível'
  }

  return (
    <div className="flex flex-col gap-2 px-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span id={labelId} className="block text-sm font-medium text-white/90">
            Catálogo aberto
          </span>
          <span
            id={statusId}
            aria-live="polite"
            className="block text-xs text-muted"
          >
            {statusText}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isCatalogOpen}
          aria-labelledby={labelId}
          aria-describedby={statusId}
          disabled={!siteMode.mode || siteMode.isSaving}
          onClick={openConfirmation}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${
            isCatalogOpen ? 'bg-primary' : 'bg-white/25'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              isCatalogOpen ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {!siteMode.isLoading && siteMode.error ? (
        <div role="alert" className="flex flex-col items-start gap-1 text-xs text-white/90">
          <p>{siteMode.error}</p>
          <button
            type="button"
            onClick={siteMode.reload}
            className="font-semibold underline underline-offset-2 hover:text-white"
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      {targetMode ? (
        <SiteModeConfirmDialog
          targetMode={targetMode}
          isSaving={siteMode.isSaving}
          error={siteMode.saveError}
          onCancel={closeConfirmation}
          onConfirm={() => void confirm(targetMode)}
        />
      ) : null}
    </div>
  )
}

function SiteModeConfirmDialog({
  targetMode,
  isSaving,
  error,
  onCancel,
  onConfirm,
}: {
  targetMode: SiteMode
  isSaving: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const canConfirm = typed === CONFIRMATION_TEXT && !isSaving

  return (
    <Modal
      title={
        targetMode === 'INSCRICOES'
          ? 'Iniciar o período de inscrições?'
          : 'Abrir o catálogo?'
      }
      size="small"
      onClose={onCancel}
      initialFocusRef={inputRef}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onCancel}
            disabled={isSaving}
            className="flex-1 sm:flex-none"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={`${inputId}-form`}
            disabled={!canConfirm}
            aria-busy={isSaving}
            className="flex-1 sm:ml-auto sm:flex-none"
          >
            {isSaving ? 'Salvando...' : 'Confirmar'}
          </Button>
        </>
      }
    >
      <form
        id={`${inputId}-form`}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (canConfirm) {
            onConfirm()
          }
        }}
      >
        <p className="text-sm leading-6 text-text">
          {MODE_CHANGE_DESCRIPTIONS[targetMode]}
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-bold text-foreground">
            Digite <strong>{CONFIRMATION_TEXT}</strong> para continuar
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={typed}
            disabled={isSaving}
            onChange={(event) => setTyped(event.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-slate-300 px-3 py-2.5 text-base text-text focus:border-primary sm:text-sm"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm font-semibold text-red-800">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}
