import { useEffect, useMemo, useState } from 'react'
import { listCatalogProducers } from '../api/producers'
import type { ProducerCatalog } from '../types'

const PRODUCERS_PAGE_SIZE = 12

export function useCatalogProducers() {
  const [pages, setPages] = useState<ProducerCatalog[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const requestKey = `${cursor ?? ''}:${attempt}`

  useEffect(() => {
    let isCurrent = true
    const currentKey = `${cursor ?? ''}:${attempt}`

    listCatalogProducers({
      pageSize: PRODUCERS_PAGE_SIZE,
      ...(cursor ? { lastItemId: cursor } : {}),
    })
      .then((response) => {
        if (isCurrent) {
          setPages((current) => [...current, response])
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
          setError('Não foi possível carregar os produtores.')
        }
      })
      .finally(() => {
        if (isCurrent) {
          setLoadedKey(currentKey)
        }
      })

    return () => {
      isCurrent = false
    }
  }, [cursor, attempt])

  const producers = useMemo(
    () => pages.flatMap((page) => page.produtores),
    [pages],
  )
  const lastPage = pages[pages.length - 1]
  const isLoading = loadedKey !== requestKey
  const hasNext = !error && (lastPage?.hasNext ?? false)

  function loadMore(): void {
    if (isLoading || !lastPage?.hasNext || !lastPage.nextLastItemId) {
      return
    }
    setCursor(lastPage.nextLastItemId)
  }

  function retry(): void {
    setError('')
    setAttempt((current) => current + 1)
  }

  return { producers, isLoading, error, hasNext, loadMore, retry }
}
