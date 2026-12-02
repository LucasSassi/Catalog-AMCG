export type ProductStatus = 'PENDENTE' | 'ALTERADO' | 'APROVADO' | 'REJEITADO'

export type ProductCategory =
  | 'BEBIDAS_ARTESANAIS'
  | 'QUEIJOS_E_LACTEOS'
  | 'MEL_E_DERIVADOS'
  | 'PANIFICADOS'
  | 'CONSERVAS'
  | 'EMBUTIDOS_E_DEFUMADOS'
  | 'CEREAIS_E_GRAOS'
  | 'OUTROS'

export type MeasurementUnit =
  | 'KG'
  | 'G'
  | 'UNIDADE'
  | 'LITRO'
  | 'ML'
  | 'DÚZIA'
  | 'CAIXA'
  | 'PACOTE'

export interface ProductFile {
  url: string
  contentType: string
  nomeOriginal: string
}

export interface ProductRegistration {
  tipo: 'SELO ARTE' | 'MAPA' | 'SUSAF' | 'SIF' | 'Outro'
  tipoOutros?: string
  numero: string
  dataEmissao?: string
  dataValidade?: string
}

export interface ProductAward {
  nome: string
  descricao: string
  ano: number
  comprovante: ProductFile
}

export interface Product {
  revisao?: number
  origemPendencia?: 'CADASTRO' | 'ALTERACAO'
  camposAlterados?: string[]
  alteradoPor?: string
  alteradoEm?: string
  id: string
  produtorId: string
  nome: string
  descricaoBreve: string
  descricao: string
  categoria: ProductCategory
  unidadeMedida: MeasurementUnit
  registros: ProductRegistration[]
  fotosAvaliacao: ProductFile[]
  fotosDivulgacao: ProductFile[]
  premiacoes: ProductAward[]
  valorCentavos: number
  observacoes?: string
  ativo: boolean
  status: ProductStatus
  destaque: boolean
  motivoRejeicao?: string
  createdAt: string
  updatedAt: string
}

export interface CatalogProduct {
  id: string
  nome: string
  descricaoBreve: string
  categoria: ProductCategory
  unidadeMedida: MeasurementUnit
  valorCentavos: number
  fotoDivulgacao: ProductFile
  destaque: boolean
  premiado: boolean
  produtor: {
    id: string
    nome: string
    municipio: string
    telefone: string
  }
}

export interface CatalogProductDetail extends CatalogProduct {
  descricao: string
  fotosDivulgacao: ProductFile[]
  registros: Array<{ tipo: ProductRegistration['tipo']; tipoOutros?: string }>
  premiacoes: Array<{ nome: string; descricao: string; ano: number }>
  observacoes?: string
  produtor: CatalogProduct['produtor'] & {
    temRegistroSim: boolean
    logo?: ProductFile
  }
}

export interface CatalogFilters {
  busca: string
  categoria: string
  municipio: string
  certificacao: string
  premiado?: boolean
  pageSize?: number
  lastItemId?: string
}

export interface ProductCatalog {
  produtos: CatalogProduct[]
  categorias: ProductCategory[]
  municipios: string[]
  certificacoes: string[]
  pageSize: number
  nextLastItemId: string | null
  hasNext: boolean
}

export interface CatalogSummary {
  produtos: number
  produtores: number
  municipios: number
  categorias: ProductCategory[]
}

export interface FeaturedProductsResponse {
  produtos: CatalogProduct[]
}

/** Até 3 produtos sorteados: mesma categoria, de outros produtores, um por produtor. */
export interface SimilarProductsResponse {
  produtos: CatalogProduct[]
}

export interface ProducerProductsFilters {
  produtorId: string
  excludeId?: string
  pageSize?: number
  lastItemId?: string
}

export interface ProducerProductsResponse {
  produtos: CatalogProduct[]
  pageSize: number
  nextLastItemId: string | null
  hasNext: boolean
}

export interface CreateProductInput {
  produtorId: string
  nome: string
  descricaoBreve: string
  descricao: string
  categoria: ProductCategory
  unidadeMedida: MeasurementUnit
  registros: ProductRegistration[]
  fotosAvaliacao: ProductFile[]
  fotosDivulgacao: ProductFile[]
  premiacoes: ProductAward[]
  valorCentavos: number
  observacoes?: string
}
