import { apiRequest } from '../../../shared/api/client'
import type {
  CatalogFilters,
  CatalogProductDetail,
  CatalogSummary,
  CreateProductInput,
  FeaturedProductsResponse,
  ProducerProductsFilters,
  ProducerProductsResponse,
  Product,
  ProductCatalog,
  ProductStatus,
  SimilarProductsResponse,
} from '../types'

export type ProductListFilter = ProductStatus | 'TODOS'

export function listCatalogProducts(
  filters: CatalogFilters,
): Promise<ProductCatalog> {
  const searchParams = new URLSearchParams()

  if (filters.busca) {
    searchParams.set('busca', filters.busca)
  }

  if (filters.categoria) {
    searchParams.set('categoria', filters.categoria)
  }

  if (filters.municipio) {
    searchParams.set('municipio', filters.municipio)
  }

  if (filters.certificacao) {
    searchParams.set('certificacao', filters.certificacao)
  }

  if (filters.premiado) {
    searchParams.set('premiado', 'true')
  }

  if (filters.pageSize !== undefined) {
    searchParams.set('pageSize', String(filters.pageSize))
  }

  if (filters.lastItemId) {
    searchParams.set('lastItemId', filters.lastItemId)
  }

  const query = searchParams.toString()
  let path = '/api/produtos/catalogo'

  if (query) {
    path += `?${query}`
  }

  return apiRequest<ProductCatalog>(path)
}

export function getCatalogSummary(): Promise<CatalogSummary> {
  return apiRequest<CatalogSummary>('/api/produtos/catalogo/resumo')
}

export function listFeaturedProducts(): Promise<FeaturedProductsResponse> {
  return apiRequest<FeaturedProductsResponse>(
    '/api/produtos/catalogo/destaques',
  )
}

export function listSimilarProducts(
  produtoId: string,
): Promise<SimilarProductsResponse> {
  const searchParams = new URLSearchParams({ produtoId })

  return apiRequest<SimilarProductsResponse>(
    `/api/produtos/catalogo/similares?${searchParams.toString()}`,
  )
}

export function listProducerProducts(
  filters: ProducerProductsFilters,
): Promise<ProducerProductsResponse> {
  const searchParams = new URLSearchParams()
  searchParams.set('produtorId', filters.produtorId)

  if (filters.excludeId) {
    searchParams.set('excludeId', filters.excludeId)
  }

  if (filters.pageSize !== undefined) {
    searchParams.set('pageSize', String(filters.pageSize))
  }

  if (filters.lastItemId) {
    searchParams.set('lastItemId', filters.lastItemId)
  }

  return apiRequest<ProducerProductsResponse>(
    `/api/produtos/catalogo/do-produtor?${searchParams.toString()}`,
  )
}

export function getCatalogProduct(id: string): Promise<CatalogProductDetail> {
  return apiRequest<CatalogProductDetail>(`/api/produtos/catalogo/${id}`)
}

export function listProducts(filter: ProductListFilter): Promise<Product[]> {
  if (filter === 'TODOS') {
    return apiRequest<Product[]>('/api/produtos', {
      authenticated: true,
    })
  }

  return apiRequest<Product[]>(`/api/produtos?status=${filter}`, {
    authenticated: true,
  })
}

export function createProduct(input: CreateProductInput): Promise<Product> {
  return apiRequest<Product>('/api/produtos', {
    method: 'POST',
    authenticated: true,
    body: input,
  })
}

export function createOwnProduct(
  input: Omit<CreateProductInput, 'produtorId'>,
): Promise<Product> {
  return apiRequest<Product>('/api/minha-conta/produtos', {
    method: 'POST',
    authenticated: true,
    body: input,
  })
}

export function updateProduct(
  id: string,
  input: CreateProductInput & { status?: ProductStatus; revisao?: number },
): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: input,
  })
}

export function approveProduct(id: string, revisao = 0): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: { status: 'APROVADO', revisao },
  })
}

export function rejectProduct(id: string, reason: string, revisao = 0): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: {
      status: 'REJEITADO',
      revisao,
      motivoRejeicao: reason,
    },
  })
}

export function setProductDestaque(
  id: string,
  destaque: boolean,
): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}/destaque`, {
    method: 'PATCH',
    authenticated: true,
    body: { destaque },
  })
}

export function setProductAtivo(id: string, ativo: boolean): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}/ativo`, {
    method: 'PATCH',
    authenticated: true,
    body: { ativo },
  })
}

/** Volta o produto para a fila de análise (usado para desfazer decisões). */
export function reopenProduct(id: string, revisao = 0): Promise<Product> {
  return apiRequest<Product>(`/api/produtos/${id}`, {
    method: 'PUT',
    authenticated: true,
    body: { status: 'PENDENTE', revisao },
  })
}
