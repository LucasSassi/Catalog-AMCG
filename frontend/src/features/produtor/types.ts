import type {
  MeasurementUnit,
  Product,
  ProductAward,
  ProductCategory,
  ProductRegistration,
} from '../produto/types'
import type { REGISTRATION_TYPES } from './constants'

export type ProducerStatus = 'PENDENTE' | 'ALTERADO' | 'APROVADO' | 'REJEITADO'

export type SocialNetworkType = 'INSTAGRAM' | 'FACEBOOK'

export interface ProducerDocument {
  tipo: 'CNPJ' | 'CPF' | 'CAD_PRO'
  numero: string
}

export type ProducerRegistrationType = (typeof REGISTRATION_TYPES)[number]

export interface ProducerRegistration {
  tipo: ProducerRegistrationType
  tipoOutros?: string
  numero: string
  dataEmissao?: string
  dataValidade?: string
}

export interface ProducerContact {
  telefone: string
  email: string
}

export interface ProducerAddress {
  cep: string
  rua: string
  bairro: string
  cidade: string
  estado: string
}

export interface ProducerFile {
  url: string
  contentType: string
  nomeOriginal: string
}

export interface ProducerSocialNetwork {
  tipo: SocialNetworkType
  handle: string
}

export interface CatalogProducerAddress {
  cep: string
  rua: string
  bairro: string
  cidade: string
  estado: string
}

export interface Producer {
  revisao?: number
  origemPendencia?: 'CADASTRO' | 'ALTERACAO'
  camposAlterados?: string[]
  alteradoEm?: string
  alteradoPor?: string
  id: string
  nomeEmpresa: string
  municipioId: string
  documento: ProducerDocument
  registros: ProducerRegistration[]
  contato: ProducerContact
  endereco: ProducerAddress
  exibirEndereco: boolean
  historia: string
  logo?: ProducerFile
  fotos: ProducerFile[]
  /** Capa larga usada quando o produtor aparece em destaque no catálogo. */
  banner?: ProducerFile
  redesSociais: ProducerSocialNetwork[]
  site?: string
  ativo: boolean
  status: ProducerStatus
  destaque: boolean
  motivoRejeicao?: string
  createdAt: string
  updatedAt: string
}

export interface CatalogProducer {
  id: string
  nome: string
  municipio: string
  telefone: string
  destaque: boolean
  historia: string
  logo?: ProducerFile
  fotos: ProducerFile[]
  banner?: ProducerFile
  /** Ausente quando o produtor optou por não exibir o endereço no site. */
  endereco?: CatalogProducerAddress
  redesSociais: ProducerSocialNetwork[]
  site?: string
}

export interface ProfileResponse {
  vinculado: boolean
  produtor: Producer | null
}

export type UpdateOwnProducerInput = Partial<Pick<
  Producer,
  'nomeEmpresa' | 'municipioId' | 'documento' | 'registros' | 'contato' |
  'endereco' | 'exibirEndereco' | 'historia' | 'fotos' | 'redesSociais'
>> & {
  revisao: number
  logo?: ProducerFile | null
  banner?: ProducerFile | null
  site?: string | null
}

export interface CatalogProducerSummary {
  id: string
  nome: string
  municipio: string
  destaque: boolean
  logo?: ProducerFile
  foto?: ProducerFile
}

export interface ProducerCatalog {
  produtores: CatalogProducerSummary[]
  pageSize: number
  nextLastItemId: string | null
  hasNext: boolean
}

export interface ProducerCatalogFilters {
  pageSize?: number
  lastItemId?: string
}

export interface CreateProducerInput {
  nomeEmpresa: string
  municipioId: string
  documento: ProducerDocument
  registros: ProducerRegistration[]
  contato: ProducerContact
  endereco: ProducerAddress
  exibirEndereco: boolean
  historia: string
  logo: ProducerFile
  fotos: ProducerFile[]
  redesSociais?: ProducerSocialNetwork[]
  site?: string
}

export type YesNoOption = 'Sim' | 'Não'

export interface InscriptionProductDraft {
  id: string
  nome: string
  categoria: ProductCategory
  descricaoBreve: string
  seloArte: YesNoOption | ''
  numeroRegistro: string
  descricaoCompleta: string
  premiado: YesNoOption | ''
  premiacaoNome: string
  premiacaoAno: string
  premiacaoDescricao: string
  comprovantePremiacao?: ProducerFile
  fotosAvaliacao: ProducerFile[]
  fotosDivulgacao: ProducerFile[]
  valorReais: string
  outrasInformacoes: string
}

export interface InscriptionRegistrationDraft {
  id: string
  tipo: ProducerRegistrationType | ''
  tipoOutros: string
  numero: string
}

export interface InscriptionFormState {
  municipio: string
  logo?: ProducerFile
  fotosDivulgacao: ProducerFile[]
  nomeEmpresa: string
  documentoNumero: string
  registros: InscriptionRegistrationDraft[]
  cep: string
  endereco: string
  informarEnderecoNoSite: YesNoOption | ''
  telefone: string
  email: string
  instagram: string
  facebook: string
  site: string
  historia: string
  produtos: InscriptionProductDraft[]
}

export interface CreateInscriptionProductInput {
  nome: string
  descricaoBreve: string
  descricao: string
  categoria: ProductCategory
  unidadeMedida: MeasurementUnit
  registros: ProductRegistration[]
  fotosAvaliacao: ProducerFile[]
  fotosDivulgacao: ProducerFile[]
  premiacoes: ProductAward[]
  valorCentavos: number
  observacoes?: string
}

export interface CreateInscriptionInput {
  produtor: CreateProducerInput
  produtos: CreateInscriptionProductInput[]
}

export interface InscriptionResponse {
  produtor: Producer
  produtos: Product[]
}
