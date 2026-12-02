import { useEffect, useMemo, useState } from 'react'
import type { CatalogProduct } from '../types'

const EMPTY_PRODUCTS: CatalogProduct[] = []

interface CursorPage {
  produtos: CatalogProduct[]
  hasNext: boolean
}

interface UseCatalogProductCursorOptions {
  enabled: boolean
  pageSize: number
  resetKey: string
  fetchPage: (params: {
    pageSize: number
    lastItemId: string | null
  }) => Promise<CursorPage>
  errorMessage: string
}

interface LoadedPage {
  request: object
  products: CatalogProduct[]
  hasNext: boolean
  error: string
}

export function useCatalogProductCursor({
  enabled,
  pageSize,
  resetKey,
  fetchPage,
  errorMessage,
}: UseCatalogProductCursorOptions) {
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null])
  const [cursorResetKey, setCursorResetKey] = useState(resetKey)
  const [loaded, setLoaded] = useState<LoadedPage | null>(null)

  if (cursorResetKey !== resetKey) {
    setCursorResetKey(resetKey)
    setCursorStack([null])
  }

  if (!enabled && loaded !== null) {
    setLoaded(null)
  }

  const currentIndex = cursorStack.length - 1
  const lastItemId = cursorStack[currentIndex] ?? null

  const request = useMemo(
    () => ({ fetchPage, pageSize, lastItemId, errorMessage }),
    [errorMessage, fetchPage, lastItemId, pageSize],
  )

  useEffect(() => {
    if (!enabled) {
      return
    }

    let isCurrent = true

    request
      .fetchPage({ pageSize: request.pageSize, lastItemId: request.lastItemId })
      .then((response) => {
        if (isCurrent) {
          setLoaded({
            request,
            products: response.produtos,
            hasNext: response.hasNext,
            error: '',
          })
        }
      })
      .catch((requestError) => {
        if (!isCurrent) {
          return
        }

        setLoaded({
          request,
          products: [],
          hasNext: false,
          error:
            requestError instanceof Error
              ? requestError.message
              : request.errorMessage,
        })
      })

    return () => {
      isCurrent = false
    }
  }, [enabled, request])

  const products = enabled ? (loaded?.products ?? EMPTY_PRODUCTS) : EMPTY_PRODUCTS
  const hasNext = enabled ? (loaded?.hasNext ?? false) : false
  const isLoading = enabled && loaded?.request !== request
  const error = enabled ? (loaded?.error ?? '') : ''

  function goToPreviousPage(): void {
    if (cursorStack.length <= 1) {
      return
    }
    setCursorStack((current) => current.slice(0, -1))
  }

  function goToNextPage(): void {
    if (!hasNext || products.length === 0) {
      return
    }

    const nextCursor = products[products.length - 1]?.id
    if (!nextCursor) {
      return
    }

    setCursorStack((current) => [...current, nextCursor])
  }

  return {
    products,
    isLoading,
    error,
    goToPreviousPage,
    goToNextPage,
    hasPrevious: cursorStack.length > 1,
    hasNext,
  }
}
