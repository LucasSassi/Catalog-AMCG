import type {
  AtualizarProdutoInput,
  CatalogoDestaquesProdutos,
  CatalogoDoProdutorFiltros,
  CatalogoDoProdutorProdutos,
  CatalogoFiltros,
  CatalogoProdutos,
  CatalogoResumo,
  CatalogoSimilaresFiltros,
  CatalogoSimilaresProdutos,
  CadastrarProdutoInput,
  ListarProdutosFiltros,
  Produto,
  ProdutoCatalogoDetalhe,
} from "../produto.entity";

export interface IProdutoService {
  create(input: CadastrarProdutoInput): Promise<Produto>;
  createForPendingProducer(input: CadastrarProdutoInput): Promise<Produto>;
  listCatalog(filtros?: CatalogoFiltros): Promise<CatalogoProdutos>;
  listDestaques(): Promise<CatalogoDestaquesProdutos>;
  getCatalogResumo(): Promise<CatalogoResumo>;
  listSimilares(
    filtros: CatalogoSimilaresFiltros,
  ): Promise<CatalogoSimilaresProdutos>;
  listDoProdutor(
    filtros: CatalogoDoProdutorFiltros,
  ): Promise<CatalogoDoProdutorProdutos>;
  getCatalogById(id: string): Promise<ProdutoCatalogoDetalhe>;
  list(filtros?: ListarProdutosFiltros): Promise<Produto[]>;
  getById(id: string): Promise<Produto>;
  update(id: string, input: AtualizarProdutoInput): Promise<Produto>;
  setDestaque(id: string, destaque: boolean): Promise<Produto>;
  setAtivo(id: string, ativo: boolean): Promise<Produto>;
  remove(id: string): Promise<void>;
  hardRemove(id: string): Promise<void>;
}
