import { useEffect, useState } from 'react'
import { getCatalogProduct } from '../api/products'
import type { CatalogProductDetail } from '../types'

interface LoadedProduct {
  id: string
  product: CatalogProductDetail | null
  error: string
}

export function useCatalogProduct(id: string | undefined) {
  const [loaded, setLoaded] = useState<LoadedProduct | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }

    let isCurrent = true

    getCatalogProduct(id)
      .then((response) => {
        if (isCurrent) {
          setLoaded({ id, product: response, error: '' })
        }
      })
      .catch((requestError) => {
        if (!isCurrent) {
          return
        }

        setLoaded({
          id,
          product: null,
          error:
            requestError instanceof Error
              ? requestError.message
              : 'Não foi possível carregar o produto.',
        })
      })

    return () => {
      isCurrent = false
    }
  }, [id])

  if (!id) {
    return { product: null, isLoading: false, error: 'Produto não encontrado' }
  }

  return {
    product: loaded?.product ?? null,
    isLoading: loaded?.id !== id,
    error: loaded?.error ?? '',
  }
}
