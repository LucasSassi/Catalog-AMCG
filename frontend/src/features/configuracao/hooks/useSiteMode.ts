import { useCallback, useEffect, useState } from 'react'
import { getSiteSettings, updateSiteMode } from '../api/site-settings'
import type { SiteMode } from '../types'

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export function useSiteMode() {
  const [mode, setMode] = useState<SiteMode | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let isCurrent = true

    getSiteSettings()
      .then((response) => {
        if (isCurrent) {
          setMode(response.modo)
          setError('')
        }
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            toMessage(requestError, 'Não foi possível carregar o modo do site.'),
          )
        }
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false)
        }
      })

    return () => {
      isCurrent = false
    }
  }, [reloadKey])

  const reload = useCallback(() => {
    setIsLoading(true)
    setError('')
    setReloadKey((current) => current + 1)
  }, [])

  const changeMode = useCallback(async (nextMode: SiteMode) => {
    setIsSaving(true)
    setSaveError('')

    try {
      const response = await updateSiteMode(nextMode)
      setMode(response.modo)
      setError('')
      return true
    } catch (requestError) {
      setSaveError(
        toMessage(requestError, 'Não foi possível alterar o modo do site.'),
      )
      return false
    } finally {
      setIsSaving(false)
    }
  }, [])

  const clearSaveError = useCallback(() => setSaveError(''), [])

  return {
    mode,
    isLoading,
    error,
    isInscriptionPeriod: mode === 'INSCRICOES',
    isSaving,
    saveError,
    reload,
    changeMode,
    clearSaveError,
  }
}

export type SiteModeState = ReturnType<typeof useSiteMode>
