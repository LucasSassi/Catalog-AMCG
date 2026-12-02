import type {
  RegistroProdutorTipo,
  StatusProdutor,
  TipoDocumento,
  TipoRedeSocial,
  UfBrasil,
} from "./produtor.constants";

export interface Contato {
  telefone: string;
  email: string;
}

export interface Documento {
  tipo: TipoDocumento;
  numero: string;
}

export interface RegistroProdutor {
  tipo: RegistroProdutorTipo;
  tipoOutros?: string;
  numero: string;
  dataEmissao?: Date;
  dataValidade?: Date;
}

export interface Endereco {
  cep: string;
  rua: string;
  bairro: string;
  cidade: string;
  estado: UfBrasil;
}

export interface Arquivo {
  url: string;
  contentType: string;
  nomeOriginal: string;
}

export interface RedeSocialItem {
  tipo: TipoRedeSocial;
  handle: string;
}

export interface EnderecoCatalogo {
  cep: string;
  rua: string;
  bairro: string;
  cidade: string;
  estado: UfBrasil;
}

export interface Produtor {
  revisao?: number;
  origemPendencia?: "CADASTRO" | "ALTERACAO";
  camposAlterados?: string[];
  alteradoPor?: string;
  alteradoEm?: Date;

  id: string;
  nomeEmpresa: string;
  municipioId: string;
  documento: Documento;
  registros: RegistroProdutor[];
  contato: Contato;
  endereco: Endereco;
  exibirEndereco: boolean;
  historia: string;
  logo?: Arquivo;
  fotos: Arquivo[];
  /** Imagem larga usada como capa quando o produtor aparece em destaque. */
  banner?: Arquivo;
  redesSociais: RedeSocialItem[];
  site?: string;
  ativo: boolean;
  status: StatusProdutor;
  destaque: boolean;
  motivoRejeicao?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProdutorCatalogo {
  id: string;
  nome: string;
  municipio: string;
  telefone: string;
  destaque: boolean;
  historia: string;
  logo?: Arquivo;
  fotos: Arquivo[];
  banner?: Arquivo;
  endereco?: EnderecoCatalogo;
  redesSociais: RedeSocialItem[];
  site?: string;
}

export interface ProdutorResumo {
  id: string;
  nomeEmpresa: string;
  cidade: string;
  destaque: boolean;
  ativo: boolean;
  status: StatusProdutor;
  logo?: Arquivo;
  primeiraFoto?: Arquivo;
}

export interface CatalogoProdutoresCursorFiltros {
  pageSize: number;
  lastItemId?: string;
}

export interface CatalogoProdutoresCursorPage {
  items: ProdutorResumo[];
  nextLastItemId: string | null;
}

export interface CatalogoProdutoresFiltros {
  pageSize?: number;
  lastItemId?: string;
}

/** Capa do card: o logo ou, sem logo, a primeira foto. */
export interface ProdutorCatalogoResumo {
  id: string;
  nome: string;
  municipio: string;
  destaque: boolean;
  logo?: Arquivo;
  foto?: Arquivo;
}

export interface CatalogoProdutores {
  produtores: ProdutorCatalogoResumo[];
  pageSize: number;
  nextLastItemId: string | null;
  hasNext: boolean;
}

export interface CatalogoDestaquesProdutores {
  produtores: ProdutorCatalogo[];
}

export interface CadastrarProdutorInput {
  nomeEmpresa: string;
  municipioId: string;
  documento: Documento;
  registros: RegistroProdutor[];
  contato: Contato;
  endereco: Endereco;
  exibirEndereco: boolean;
  historia: string;
  logo: Arquivo;
  fotos: Arquivo[];
  redesSociais?: RedeSocialItem[];
  site?: string;
}

export interface AtualizarProdutorInput {
  revisao?: number;
  autorId?: string;
  nomeEmpresa?: string;
  municipioId?: string;
  documento?: Documento;
  registros?: RegistroProdutor[];
  contato?: Contato;
  endereco?: Endereco;
  exibirEndereco?: boolean;
  historia?: string;
  logo?: Arquivo | null;
  fotos?: Arquivo[];
  banner?: Arquivo | null;
  redesSociais?: RedeSocialItem[];
  site?: string | null;
  status?: StatusProdutor;
  motivoRejeicao?: string;
}

export interface ListarProdutoresFiltros {
  ativo?: boolean;
  status?: StatusProdutor;
  destaque?: boolean;
}
