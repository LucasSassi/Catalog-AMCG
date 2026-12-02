import { useEffect, useState } from 'react'
import { listSimilarProducts } from '../api/products'
import type { CatalogProduct } from '../types'

const EMPTY_PRODUCTS: CatalogProduct[] = []

/**
 * Até 3 produtos sorteados pelo backend: mesma categoria do produto, de
 * produtores diferentes do dono dele (um por produtor).
 */
export function useSimilarProducts(produtoId: string | undefined) {
  const [result, setResult] = useState<{
    produtoId: string
    products: CatalogProduct[]
  } | null>(null)

  useEffect(() => {
    if (!produtoId) {
      return
    }

    let isCurrent = true

    listSimilarProducts(produtoId)
      .then((response) => {
        if (isCurrent) {
          setResult({ produtoId, products: response.produtos })
        }
      })
      .catch(() => {
        // Seção complementar: em caso de erro ela simplesmente não aparece.
        if (isCurrent) {
          setResult({ produtoId, products: EMPTY_PRODUCTS })
        }
      })

    return () => {
      isCurrent = false
    }
  }, [produtoId])

  const isCurrentResult = Boolean(produtoId) && result?.produtoId === produtoId

  return {
    products: isCurrentResult && result ? result.products : EMPTY_PRODUCTS,
    isLoading: Boolean(produtoId) && !isCurrentResult,
  }
}
