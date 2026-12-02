import { apiRequest } from '../../../shared/api/client'
import type {
  CatalogProducer,
  CreateProducerInput,
  Producer,
  ProducerCatalog,
  ProducerCatalogFilters,
  ProducerStatus,
  ProfileResponse,
  UpdateOwnProducerInput,
} from '../types'

export function getMyProfile(): Promise<ProfileResponse> {
  return apiRequest('/api/minha-conta/perfil', { authenticated: true })
}

export function updateMyProfile(input: UpdateOwnProducerInput): Promise<Producer> {
  return apiRequest('/api/minha-conta/perfil', {
    method: 'PATCH',
    authenticated: true,
    body: input,
  })
}

export type ProducerListFilter = ProducerStatus | 'TODOS'

export function createProducer(input: CreateProducerInput): Promise<Producer> {
  return apiRequest<Producer>('/api/produtores', {
    method: 'POST',
    authenticated: true,
    body: input,
  })
}

export function updateProducer(
  id: string,
  input: CreateProducerInput & { status?: ProducerStatus; revisao?: number },
): Promise<Producer> {
  return apiRequest<Producer>(`/api/produtores/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: input,
  })
}

export function listCatalogProducers(
  filters: ProducerCatalogFilters = {},
): Promise<ProducerCatalog> {
  const searchParams = new URLSearchParams()

  if (filters.pageSize !== undefined) {
    searchParams.set('pageSize', String(filters.pageSize))
  }

  if (filters.lastItemId) {
    searchParams.set('lastItemId', filters.lastItemId)
  }

  const query = searchParams.toString()
  return apiRequest<ProducerCatalog>(
    `/api/produtores/catalogo${query ? `?${query}` : ''}`,
  )
}

export function listFeaturedProducers(): Promise<{
  produtores: CatalogProducer[]
}> {
  return apiRequest<{ produtores: CatalogProducer[] }>(
    '/api/produtores/catalogo/destaques',
  )
}

export function getCatalogProducer(id: string): Promise<CatalogProducer> {
  return apiRequest<CatalogProducer>(`/api/produtores/catalogo/${id}`)
}

export function listProducers(filter: ProducerListFilter): Promise<Producer[]> {
  if (filter === 'TODOS') {
    return apiRequest<Producer[]>('/api/produtores', {
      authenticated: true,
    })
  }

  return apiRequest<Producer[]>(`/api/produtores?status=${filter}`, {
    authenticated: true,
  })
}

export function approveProducer(id: string, revisao = 0): Promise<Producer> {
  return apiRequest<Producer>(`/api/produtores/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: { status: 'APROVADO', revisao },
  })
}

export function rejectProducer(id: string, reason: string, revisao = 0): Promise<Producer> {
  return apiRequest<Producer>(`/api/produtores/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: {
      status: 'REJEITADO',
      revisao,
      motivoRejeicao: reason,
    },
  })
}

export function setProducerDestaque(
  id: string,
  destaque: boolean,
): Promise<Producer> {
  return apiRequest<Producer>(`/api/produtores/${id}/destaque`, {
    method: 'PATCH',
    authenticated: true,
    body: { destaque },
  })
}

/** Volta o produtor para a fila de análise (usado para desfazer decisões). */
export function reopenProducer(id: string, revisao = 0): Promise<Producer> {
  return apiRequest<Producer>(`/api/produtores/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: { status: 'PENDENTE', revisao },
  })
}
