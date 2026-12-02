import { useEffect, useState } from 'react'
import { getCatalogSummary } from '../api/products'
import type { CatalogSummary } from '../types'

export function useCatalogSummary() {
  const [summary, setSummary] = useState<CatalogSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isCurrent = true

    getCatalogSummary()
      .then((response) => {
        if (isCurrent) {
          setSummary(response)
          setError('')
        }
      })
      .catch((requestError) => {
        if (!isCurrent) {
          return
        }

        if (requestError instanceof Error) {
          setError(requestError.message)
        } else {
          setError('Não foi possível carregar o resumo do catálogo.')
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
  }, [])

  return { summary, isLoading, error }
}
