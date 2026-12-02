import type {
  CatalogoProdutoresCursorFiltros,
  CatalogoProdutoresCursorPage,
  ListarProdutoresFiltros,
  Produtor,
} from "../entity/produtor.entity";
import type { TipoDocumento } from "../entity/produtor.constants";

export interface IProdutorRepositoryRead {
  findById(id: string): Promise<Produtor | null>;
  list(filtros?: ListarProdutoresFiltros): Promise<Produtor[]>;
  listLimited(
    filtros: ListarProdutoresFiltros,
    limit: number,
  ): Promise<Produtor[]>;
  sampleApproved(excludeIds: string[], size: number): Promise<Produtor[]>;
  /** Produtores ativos e aprovados, do mais novo para o mais antigo (_id desc). */
  listCatalogResumoCursor(
    filtros: CatalogoProdutoresCursorFiltros,
  ): Promise<CatalogoProdutoresCursorPage>;
  listMunicipiosAprovados(): Promise<string[]>;
  findByDocumentoNumero(
    numero: string,
    tipo?: TipoDocumento,
  ): Promise<Produtor | null>;
  findByRegistroNumero(numero: string): Promise<Produtor | null>;
  countDestaques(): Promise<number>;
}
