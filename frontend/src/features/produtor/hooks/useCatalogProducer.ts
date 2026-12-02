import { useEffect, useState } from 'react'
import { getCatalogProducer } from '../api/producers'
import type { CatalogProducer } from '../types'

interface LoadedProducer {
  id: string
  producer: CatalogProducer | null
  error: string
}

export function useCatalogProducer(id: string | undefined) {
  const [loaded, setLoaded] = useState<LoadedProducer | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }

    let isCurrent = true

    getCatalogProducer(id)
      .then((response) => {
        if (isCurrent) {
          setLoaded({ id, producer: response, error: '' })
        }
      })
      .catch((requestError) => {
        if (!isCurrent) {
          return
        }

        setLoaded({
          id,
          producer: null,
          error:
            requestError instanceof Error
              ? requestError.message
              : 'Não foi possível carregar o produtor.',
        })
      })

    return () => {
      isCurrent = false
    }
  }, [id])

  if (!id) {
    return { producer: null, isLoading: false, error: '' }
  }

  return {
    producer: loaded?.producer ?? null,
    isLoading: loaded?.id !== id,
    error: loaded?.error ?? '',
  }
}
