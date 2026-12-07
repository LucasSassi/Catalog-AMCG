import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors/app-error";
import { MAX_ARQUIVO_BYTES, validarArquivoDataUrl } from "../../common/data-url";
import type { IProdutorRepositoryRead } from "../../produtor/repository/produtor.repository.read";
import {
  ANO_MIN,
  CERTIFICACAO_CATALOGO,
  CONTENT_TYPES_COMPROVANTE,
  CONTENT_TYPES_IMAGEM,
  MAX_DESTAQUES,
  MAX_FOTOS,
  MAX_DESCRICAO_BREVE_LENGTH,
  MAX_PREMIACOES,
  MAX_REGISTROS,
  MIN_FOTOS,
  MIN_REGISTROS,
  REGISTRO_PRODUTO_TIPO,
  STATUS_PRODUTO,
  isCategoriaProduto,
  isUnidadeMedida,
  listCategoriasProduto,
  type CategoriaProduto,
  type CertificacaoCatalogo,
  type RegistroProdutoTipo,
  type StatusProduto,
  type UnidadeMedida,
} from "../entity/produto.constants";
import type { IProdutoService } from "../entity/interfaces/produto.service.interface";
import type {
  Arquivo,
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
  Premiacao,
  Produto,
  ProdutoCatalogo,
  ProdutoCatalogoDetalhe,
  ProdutoCatalogoItem,
  RegistroProduto,
} from "../entity/produto.entity";
import type { Produtor } from "../../produtor/entity/produtor.entity";

export const CATALOG_DEFAULT_PAGE_SIZE = 12;
const CATALOG_MAX_PAGE_SIZE = 20;
const SIMILARES_QUANTIDADE = 3;
export const DO_PRODUTOR_DEFAULT_PAGE_SIZE = 3;
const DO_PRODUTOR_MAX_PAGE_SIZE = 10;
const MUNICIPIOS_CACHE_TTL_MS = 5 * 60 * 1000;
const RESUMO_CACHE_TTL_MS = 5 * 60 * 1000;
import type { IProdutoRepositoryRead } from "../repository/produto.repository.read";
import type { IProdutoRepositoryWrite } from "../repository/produto.repository.write";

export interface ProdutoServiceDeps {
  readRepository: IProdutoRepositoryRead;
  writeRepository: IProdutoRepositoryWrite;
  produtorReadRepository: IProdutorRepositoryRead;
}

export class ProdutoService implements IProdutoService {
  private readonly readRepository: IProdutoRepositoryRead;
  private readonly writeRepository: IProdutoRepositoryWrite;
  private readonly produtorReadRepository: IProdutorRepositoryRead;
  private municipiosCache: { municipios: string[]; expiraEm: number } | null =
    null;
  private municipiosEmAndamento: Promise<string[]> | null = null;
  private resumoCache: { resumo: CatalogoResumo; expiraEm: number } | null =
    null;
  private resumoEmAndamento: Promise<CatalogoResumo> | null = null;

  constructor(deps: ProdutoServiceDeps) {
    this.readRepository = deps.readRepository;
    this.writeRepository = deps.writeRepository;
    this.produtorReadRepository = deps.produtorReadRepository;
  }

  async create(input: CadastrarProdutoInput): Promise<Produto> {
    const produtorId = this.assertProdutorId(input.produtorId);
    await this.assertProdutorAprovado(produtorId);
    return this.createPendingProduct(input, produtorId);
  }

  async createForPendingProducer(
    input: CadastrarProdutoInput,
  ): Promise<Produto> {
    const produtorId = this.assertProdutorId(input.produtorId);
    await this.assertProdutorAtivo(produtorId);
    return this.createPendingProduct(input, produtorId);
  }

  private async createPendingProduct(
    input: CadastrarProdutoInput,
    produtorId: string,
  ): Promise<Produto> {
    const nome = this.assertNome(input.nome);
    const descricaoBreve = this.assertDescricaoBreve(input.descricaoBreve);
    const descricao = this.assertDescricao(input.descricao);
    const categoria = this.assertCategoria(input.categoria);
    const unidadeMedida = this.assertUnidadeMedida(input.unidadeMedida);
    const registros = this.normalizeRegistros(input.registros);
    const fotosAvaliacao = this.normalizeFotos(
      input.fotosAvaliacao,
      "fotosAvaliacao",
    );
    const fotosDivulgacao = this.normalizeFotos(
      input.fotosDivulgacao,
      "fotosDivulgacao",
    );
    const premiacoes = this.normalizePremiacoes(input.premiacoes);
    const valorCentavos = this.assertValorCentavos(input.valorCentavos);
    const observacoes = this.normalizeObservacoes(input.observacoes);

    await this.assertRegistrosDisponiveis(
      registros.map((r) => r.numero),
      produtorId,
    );

    return this.writeRepository.create({
      produtorId,
      nome,
      descricaoBreve,
      descricao,
      categoria,
      unidadeMedida,
      registros,
      fotosAvaliacao,
      fotosDivulgacao,
      premiacoes,
      valorCentavos,
      ...(observacoes !== undefined ? { observacoes } : {}),
      ativo: true,
      status: "PENDENTE",
      destaque: false,
    });
  }

  async listCatalog(filtros: CatalogoFiltros = {}): Promise<CatalogoProdutos> {
    const pageSize = this.assertPageSize(
      filtros.pageSize ?? CATALOG_DEFAULT_PAGE_SIZE,
      CATALOG_MAX_PAGE_SIZE,
    );
    const categoria =
      filtros.categoria !== undefined
        ? this.assertCategoria(filtros.categoria)
        : undefined;
    const certificacao =
      filtros.certificacao !== undefined
        ? this.assertCertificacao(filtros.certificacao)
        : undefined;
    const lastItemId = this.normalizeOptionalId(filtros.lastItemId);

    const page = await this.readRepository.listCatalogCursor({
      pageSize,
      ...(lastItemId !== undefined ? { lastItemId } : {}),
      ...(categoria !== undefined ? { categoria } : {}),
      ...(certificacao !== undefined ? { certificacao } : {}),
      ...(filtros.premiado === true ? { premiado: true } : {}),
      ...(filtros.busca?.trim() ? { busca: filtros.busca.trim() } : {}),
      ...(filtros.municipio?.trim()
        ? { municipio: filtros.municipio.trim() }
        : {}),
    });

    const produtos = this.mapProdutosCatalogo(page.items);
    const municipios = await this.listMunicipiosCatalogo();

    return {
      produtos,
      categorias: [...listCategoriasProduto()],
      municipios,
      certificacoes: [...CERTIFICACAO_CATALOGO],
      pageSize,
      nextLastItemId: page.nextLastItemId,
      hasNext: page.nextLastItemId !== null,
    };
  }

  async getCatalogResumo(): Promise<CatalogoResumo> {
    const agora = Date.now();

    if (this.resumoCache && this.resumoCache.expiraEm > agora) {
      return this.copiarResumo(this.resumoCache.resumo);
    }

    this.resumoEmAndamento ??= this.readRepository
      .getCatalogResumo()
      .then((resumo) => {
        this.resumoCache = {
          resumo,
          expiraEm: agora + RESUMO_CACHE_TTL_MS,
        };
        return resumo;
      })
      .finally(() => {
        this.resumoEmAndamento = null;
      });

    const resumo = await this.resumoEmAndamento;
    return this.copiarResumo(resumo);
  }

  private copiarResumo(resumo: CatalogoResumo): CatalogoResumo {
    return { ...resumo, categorias: [...resumo.categorias] };
  }

  async listDestaques(): Promise<CatalogoDestaquesProdutos> {
    const manuaisPage = await this.readRepository.listCatalogCursor({
      pageSize: MAX_DESTAQUES,
      destaque: true,
    });
    const selecionados = this.mapProdutosCatalogo(manuaisPage.items);

    if (selecionados.length >= MAX_DESTAQUES) {
      return { produtos: selecionados };
    }

    const faltam = MAX_DESTAQUES - selecionados.length;
    const aleatorios = await this.readRepository.sampleApproved(
      selecionados.map((produto) => produto.id),
      faltam,
    );
    const aleatoriosCatalogo = this.mapProdutosCatalogo(aleatorios);

    return { produtos: [...selecionados, ...aleatoriosCatalogo] };
  }

  async listSimilares(
    filtros: CatalogoSimilaresFiltros,
  ): Promise<CatalogoSimilaresProdutos> {
    const produtoId = filtros.produtoId?.trim();
    const produto = produtoId
      ? await this.readRepository.findById(produtoId)
      : null;

    if (!produto || !(await this.estaPublico(produto))) {
      throw new NotFoundError("Produto não encontrado");
    }

    const sorteados = await this.readRepository.sampleSimilares({
      categoria: produto.categoria,
      excludeProdutorId: produto.produtorId,
      size: SIMILARES_QUANTIDADE,
    });

    return { produtos: this.mapProdutosCatalogo(sorteados) };
  }

  async listDoProdutor(
    filtros: CatalogoDoProdutorFiltros,
  ): Promise<CatalogoDoProdutorProdutos> {
    const produtorId = this.assertProdutorId(filtros.produtorId);
    const pageSize = this.assertPageSize(
      filtros.pageSize ?? DO_PRODUTOR_DEFAULT_PAGE_SIZE,
      DO_PRODUTOR_MAX_PAGE_SIZE,
    );
    const lastItemId = this.normalizeOptionalId(filtros.lastItemId);
    const excludeId = filtros.excludeId?.trim();

    const page = await this.readRepository.listCatalogCursor({
      pageSize,
      produtorId,
      ...(lastItemId !== undefined ? { lastItemId } : {}),
      ...(excludeId ? { excludeIds: [excludeId] } : {}),
    });

    const produtos = this.mapProdutosCatalogo(page.items);

    return {
      produtos,
      pageSize,
      nextLastItemId: page.nextLastItemId,
      hasNext: page.nextLastItemId !== null,
    };
  }

  async getCatalogById(id: string): Promise<ProdutoCatalogoDetalhe> {
    const produto = await this.readRepository.findById(id);

    if (!produto || !produto.ativo || produto.status !== "APROVADO") {
      throw new NotFoundError("Produto não encontrado");
    }

    const produtor = await this.produtorReadRepository.findById(
      produto.produtorId,
    );

    if (!produtor || !produtor.ativo || produtor.status !== "APROVADO") {
      throw new NotFoundError("Produto não encontrado");
    }

    const base = this.toProdutoCatalogo(this.toCatalogoItem(produto, produtor));

    if (!base) {
      throw new NotFoundError("Produto não encontrado");
    }

    return {
      ...base,
      fotosDivulgacao: produto.fotosDivulgacao,
      descricao: produto.descricao,
      registros: produto.registros.map((registro) => ({
        tipo: registro.tipo,
        ...(registro.tipo === "Outro" && registro.tipoOutros
          ? { tipoOutros: registro.tipoOutros }
          : {}),
      })),
      premiacoes: produto.premiacoes.map((premiacao) => ({
        nome: premiacao.nome,
        descricao: premiacao.descricao,
        ano: premiacao.ano,
      })),
      ...(produto.observacoes !== undefined
        ? { observacoes: produto.observacoes }
        : {}),
      produtor: {
        ...base.produtor,
        temRegistroSim: produtor.registros.some(
          (registro) => registro.tipo === "SIM",
        ),
        ...(produtor.logo !== undefined ? { logo: produtor.logo } : {}),
      },
    };
  }

  async setDestaque(id: string, destaque: boolean): Promise<Produto> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produto não encontrado");
    }

    if (!atual.ativo) {
      throw new ValidationError("Produto inativo não pode ser destacado");
    }

    if (atual.status !== "APROVADO") {
      throw new ValidationError(
        "Somente produtos aprovados podem ser destacados",
      );
    }

    if (destaque && !(await this.produtorEstaVisivel(atual.produtorId))) {
      throw new ValidationError(
        "Somente produtos de produtores ativos e aprovados podem ser destacados",
      );
    }

    if (destaque && !atual.destaque) {
      const total = await this.readRepository.countDestaques();
      if (total >= MAX_DESTAQUES) {
        throw this.erroLimiteDestaques();
      }
    }

    const atualizado = await this.writeRepository.update(id, { destaque });

    if (!atualizado) {
      throw new NotFoundError("Produto não encontrado");
    }

    if (destaque && !atual.destaque) {
      const total = await this.readRepository.countDestaques();
      if (total > MAX_DESTAQUES) {
        await this.writeRepository.update(id, { destaque: false });
        throw this.erroLimiteDestaques();
      }
    }

    return atualizado;
  }

  async setAtivo(id: string, ativo: boolean): Promise<Produto> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produto não encontrado");
    }

    if (atual.status !== "APROVADO") {
      throw new ValidationError(
        "Somente produtos aprovados podem ser habilitados no catálogo",
      );
    }

    const data = ativo
      ? { ativo: true }
      : { ativo: false, destaque: false };

    const atualizado = await this.writeRepository.update(id, data);

    if (!atualizado) {
      throw new NotFoundError("Produto não encontrado");
    }

    return atualizado;
  }

  async list(filtros?: ListarProdutosFiltros): Promise<Produto[]> {
    if (filtros?.status !== undefined) {
      this.assertStatus(filtros.status);
    }

    if (filtros?.categoria !== undefined && !isCategoriaProduto(filtros.categoria)) {
      throw new ValidationError("Categoria inválida");
    }

    if (filtros?.produtorId !== undefined) {
      this.assertProdutorId(filtros.produtorId);
    }

    return this.readRepository.list(filtros);
  }

  async getById(id: string): Promise<Produto> {
    const produto = await this.readRepository.findById(id);

    if (!produto) {
      throw new NotFoundError("Produto não encontrado");
    }

    return produto;
  }

  async update(id: string, input: AtualizarProdutoInput): Promise<Produto> {
    if (
      input.produtorId === undefined &&
      input.nome === undefined &&
      input.descricaoBreve === undefined &&
      input.descricao === undefined &&
      input.categoria === undefined &&
      input.unidadeMedida === undefined &&
      input.registros === undefined &&
      input.fotosAvaliacao === undefined &&
      input.fotosDivulgacao === undefined &&
      input.premiacoes === undefined &&
      input.valorCentavos === undefined &&
      input.observacoes === undefined &&
      input.status === undefined &&
      input.motivoRejeicao === undefined
    ) {
      throw new ValidationError("Nenhum campo para atualizar");
    }

    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produto não encontrado");
    }

    const data: {
      produtorId?: string;
      nome?: string;
      descricaoBreve?: string;
      descricao?: string;
      categoria?: CategoriaProduto;
      unidadeMedida?: UnidadeMedida;
      registros?: RegistroProduto[];
      fotosAvaliacao?: Arquivo[];
      fotosDivulgacao?: Arquivo[];
      premiacoes?: Premiacao[];
      valorCentavos?: number;
      observacoes?: string | null;
      status?: StatusProduto;
      motivoRejeicao?: string | null;
  revisao?: number;
  origemPendencia?: "CADASTRO" | "ALTERACAO" | null;
  camposAlterados?: string[];
  alteradoPor?: string;
  alteradoEm?: Date;
      ativo?: boolean;
      destaque?: boolean;
      revisaoEsperada?: number;
    } = {};

    if (input.produtorId !== undefined) {
      const produtorId = this.assertProdutorId(input.produtorId);
      await this.assertProdutorAprovado(produtorId);
      data.produtorId = produtorId;
    }

    if (input.nome !== undefined) {
      data.nome = this.assertNome(input.nome);
    }

    if (input.descricaoBreve !== undefined) {
      data.descricaoBreve = this.assertDescricaoBreve(input.descricaoBreve);
    }

    if (input.descricao !== undefined) {
      data.descricao = this.assertDescricao(input.descricao);
    }

    if (input.categoria !== undefined) {
      data.categoria = this.assertCategoria(input.categoria);
    }

    if (input.unidadeMedida !== undefined) {
      data.unidadeMedida = this.assertUnidadeMedida(input.unidadeMedida);
    }

    if (input.registros !== undefined) {
      const registros = this.normalizeRegistros(input.registros);
      await this.assertRegistrosDisponiveis(
        registros.map((r) => r.numero),
        data.produtorId ?? atual.produtorId,
      );
      data.registros = registros;
    }

    const arquivosExistentes = new Map(
      [
        ...atual.fotosAvaliacao,
        ...atual.fotosDivulgacao,
        ...atual.premiacoes.map((premiacao) => premiacao.comprovante),
      ].map((arquivo) => [arquivo.url, arquivo.contentType] as const),
    );

    if (input.fotosAvaliacao !== undefined) {
      data.fotosAvaliacao = this.normalizeFotos(
        input.fotosAvaliacao,
        "fotosAvaliacao",
        arquivosExistentes,
      );
    }

    if (input.fotosDivulgacao !== undefined) {
      data.fotosDivulgacao = this.normalizeFotos(
        input.fotosDivulgacao,
        "fotosDivulgacao",
        arquivosExistentes,
      );
    }

    if (input.premiacoes !== undefined) {
      data.premiacoes = this.normalizePremiacoes(
        input.premiacoes,
        arquivosExistentes,
      );
    }

    if (input.valorCentavos !== undefined) {
      data.valorCentavos = this.assertValorCentavos(input.valorCentavos);
    }

    if (input.observacoes !== undefined) {
      data.observacoes = this.normalizeObservacoes(input.observacoes) ?? null;
    }

    const campos = ["nome", "descricaoBreve", "descricao", "valorCentavos", "fotosAvaliacao", "fotosDivulgacao", "premiacoes"] as const;
    const alterados = campos.filter((campo) => data[campo] !== undefined && JSON.stringify(data[campo]) !== JSON.stringify(atual[campo]));
    if (input.revisao !== undefined && input.revisao !== (atual.revisao ?? 0)) {
      throw new ConflictError("Produto alterado. Atualize a página antes de continuar");
    }
    data.revisaoEsperada = input.revisao ?? atual.revisao ?? 0;
    if (alterados.length && input.status !== undefined) {
      throw new ValidationError("Salve as alterações antes de decidir a aprovação");
    }
    if (input.status === "APROVADO") {
      await this.assertProdutorAprovado(atual.produtorId);
      data.ativo = true;
      data.origemPendencia = null;
      data.camposAlterados = [];
    } else if (input.status !== undefined) {
      data.ativo = false;
      data.destaque = false;
    }
    if (input.status !== undefined) {
      this.assertStatus(input.status);
      data.status = input.status;

      if (input.status === "REJEITADO") {
        const motivo =
          input.motivoRejeicao?.trim() ?? atual.motivoRejeicao?.trim();
        if (!motivo) {
          throw new ValidationError("Motivo da rejeição é obrigatório");
        }
        data.motivoRejeicao = this.assertMotivoRejeicao(motivo);
      } else {
        data.motivoRejeicao = null;
      }
    } else if (input.motivoRejeicao !== undefined) {
      throw new ValidationError(
        "Motivo da rejeição só pode ser informado quando o status for REJEITADO",
      );
    }
    if (alterados.length) {
      data.status = "ALTERADO";
      data.ativo = false;
      data.destaque = false;
      data.motivoRejeicao = null;
      data.origemPendencia = "ALTERACAO";
      data.camposAlterados = [...new Set([...((atual.status === "PENDENTE" || atual.status === "ALTERADO") ? atual.camposAlterados ?? [] : []), ...alterados])];
      data.alteradoPor = input.autorId;
      data.alteradoEm = new Date();
    }

    const atualizado = await this.writeRepository.update(id, data);

    if (!atualizado) {
      throw new ConflictError("Produto alterado. Atualize a página antes de continuar");
    }

    return atualizado;
  }

  async remove(id: string): Promise<void> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produto não encontrado");
    }

    if (!atual.ativo) {
      return;
    }

    const atualizado = await this.writeRepository.softDelete(id);

    if (!atualizado) {
      throw new NotFoundError("Produto não encontrado");
    }
  }

  async hardRemove(id: string): Promise<void> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produto não encontrado");
    }

    const removed = await this.writeRepository.hardDelete(id);

    if (!removed) {
      throw new NotFoundError("Produto não encontrado");
    }
  }

  private async produtorEstaVisivel(produtorId: string): Promise<boolean> {
    const produtor = await this.produtorReadRepository.findById(produtorId);
    return produtor !== null && produtor.ativo && produtor.status === "APROVADO";
  }

  private async estaPublico(produto: Produto): Promise<boolean> {
    return (
      produto.ativo &&
      produto.status === "APROVADO" &&
      (await this.produtorEstaVisivel(produto.produtorId))
    );
  }

  private async assertProdutorAprovado(produtorId: string): Promise<void> {
    const produtor = await this.assertProdutorAtivo(produtorId);

    if (produtor.status !== "APROVADO") {
      throw new ValidationError("Produtor deve estar aprovado");
    }
  }

  private async assertProdutorAtivo(produtorId: string) {
    const produtor = await this.produtorReadRepository.findById(produtorId);

    if (!produtor) {
      throw new NotFoundError("Produtor não encontrado");
    }

    if (!produtor.ativo) {
      throw new ValidationError("Produtor inativo");
    }

    return produtor;
  }

  /**
   * O mesmo número de registro pode se repetir entre produtos do MESMO
   * produtor (ex.: SIM do estabelecimento), mas não entre produtores.
   */
  private async assertRegistrosDisponiveis(
    numeros: string[],
    produtorId: string,
  ): Promise<void> {
    const unique = new Set<string>();

    for (const numero of numeros) {
      if (unique.has(numero)) {
        throw new ValidationError(
          "Números de registro duplicados no mesmo cadastro",
        );
      }
      unique.add(numero);

      const existing =
        await this.readRepository.findByRegistroNumeroDeOutroProdutor(
          numero,
          produtorId,
        );
      if (existing) {
        throw new ConflictError(
          "Número de registro já cadastrado por outro produtor",
        );
      }
    }
  }

  private assertProdutorId(produtorId: string): string {
    const trimmed = produtorId.trim();
    if (!trimmed) {
      throw new ValidationError("Produtor é obrigatório");
    }
    return trimmed;
  }

  private assertNome(nome: string): string {
    const trimmed = nome.trim();
    if (!trimmed) {
      throw new ValidationError("Nome do produto é obrigatório");
    }
    return trimmed;
  }

  private assertDescricaoBreve(descricaoBreve: string): string {
    const trimmed = (descricaoBreve ?? "").trim();
    if (!trimmed) {
      throw new ValidationError("Descrição breve é obrigatória");
    }
    if (trimmed.length > MAX_DESCRICAO_BREVE_LENGTH) {
      throw new ValidationError(
        `Descrição breve deve ter no máximo ${MAX_DESCRICAO_BREVE_LENGTH} caracteres`,
      );
    }
    return trimmed;
  }

  private assertDescricao(descricao: string): string {
    const trimmed = descricao.trim();
    if (!trimmed) {
      throw new ValidationError("Descrição é obrigatória");
    }
    return trimmed;
  }

  private assertCategoria(categoria: string): CategoriaProduto {
    if (!isCategoriaProduto(categoria)) {
      throw new ValidationError("Categoria inválida");
    }
    return categoria;
  }

  private assertCertificacao(certificacao: string): CertificacaoCatalogo {
    if (
      !(CERTIFICACAO_CATALOGO as readonly string[]).includes(certificacao)
    ) {
      throw new ValidationError("Certificação inválida");
    }
    return certificacao as CertificacaoCatalogo;
  }

  private async listMunicipiosCatalogo(): Promise<string[]> {
    const agora = Date.now();

    if (this.municipiosCache && this.municipiosCache.expiraEm > agora) {
      return [...this.municipiosCache.municipios];
    }

    this.municipiosEmAndamento ??= this.produtorReadRepository
      .listMunicipiosAprovados()
      .then((municipios) => {
        this.municipiosCache = {
          municipios,
          expiraEm: agora + MUNICIPIOS_CACHE_TTL_MS,
        };
        return municipios;
      })
      .finally(() => {
        this.municipiosEmAndamento = null;
      });

    const municipios = await this.municipiosEmAndamento;
    return [...municipios];
  }

  private mapProdutosCatalogo(
    itens: ProdutoCatalogoItem[],
  ): ProdutoCatalogo[] {
    return itens.flatMap((item) => {
      const produtoCatalogo = this.toProdutoCatalogo(item);
      return produtoCatalogo ? [produtoCatalogo] : [];
    });
  }

  private assertPageSize(pageSize: number, maxPageSize: number): number {
    if (!Number.isInteger(pageSize) || pageSize < 1) {
      throw new ValidationError(
        "pageSize deve ser um inteiro maior ou igual a 1",
      );
    }
    if (pageSize > maxPageSize) {
      throw new ValidationError(`pageSize máximo é ${maxPageSize}`);
    }
    return pageSize;
  }

  private normalizeOptionalId(id?: string): string | undefined {
    const trimmed = id?.trim();
    if (!trimmed) {
      return undefined;
    }
    return trimmed;
  }

  private toCatalogoItem(
    produto: Produto,
    produtor: Produtor,
  ): ProdutoCatalogoItem {
    const fotoDivulgacao = produto.fotosDivulgacao[0];

    return {
      id: produto.id,
      produtorId: produto.produtorId,
      nome: produto.nome,
      descricaoBreve: produto.descricaoBreve,
      categoria: produto.categoria,
      unidadeMedida: produto.unidadeMedida,
      valorCentavos: produto.valorCentavos,
      ...(fotoDivulgacao !== undefined ? { fotoDivulgacao } : {}),
      destaque: produto.destaque,
      premiado: produto.premiacoes.length > 0,
      produtor: {
        id: produtor.id,
        nomeEmpresa: produtor.nomeEmpresa,
        cidade: produtor.endereco.cidade,
        telefone: produtor.contato.telefone,
        ativo: produtor.ativo,
        status: produtor.status,
      },
    };
  }

  private toProdutoCatalogo(item: ProdutoCatalogoItem): ProdutoCatalogo | null {
    const { produtor, fotoDivulgacao } = item;

    if (!fotoDivulgacao || !produtor.ativo || produtor.status !== "APROVADO") {
      return null;
    }

    return {
      id: item.id,
      nome: item.nome,
      descricaoBreve: item.descricaoBreve,
      categoria: item.categoria,
      unidadeMedida: item.unidadeMedida,
      valorCentavos: item.valorCentavos,
      fotoDivulgacao,
      destaque: item.destaque,
      premiado: item.premiado,
      produtor: {
        id: produtor.id,
        nome: produtor.nomeEmpresa,
        municipio: produtor.cidade,
        telefone: produtor.telefone,
      },
    };
  }

  private assertUnidadeMedida(unidadeMedida: string): UnidadeMedida {
    if (!isUnidadeMedida(unidadeMedida)) {
      throw new ValidationError("Unidade de medida inválida");
    }
    return unidadeMedida;
  }

  private assertValorCentavos(valorCentavos: number): number {
    if (!Number.isInteger(valorCentavos)) {
      throw new ValidationError("Valor deve ser um número inteiro em centavos");
    }

    if (valorCentavos < 0) {
      throw new ValidationError("Valor não pode ser negativo");
    }

    return valorCentavos;
  }

  private assertMotivoRejeicao(motivoRejeicao: string): string {
    const trimmed = motivoRejeicao.trim();
    if (!trimmed) {
      throw new ValidationError("Motivo da rejeição é obrigatório");
    }
    return trimmed;
  }

  private normalizeObservacoes(observacoes?: string): string | undefined {
    if (observacoes === undefined) {
      return undefined;
    }

    const trimmed = observacoes.trim();
    return trimmed || undefined;
  }

  private normalizeRegistros(registros: RegistroProduto[]): RegistroProduto[] {
    if (!Array.isArray(registros)) {
      throw new ValidationError("Registros inválidos");
    }

    if (MIN_REGISTROS > 0 && registros.length < MIN_REGISTROS) {
      throw new ValidationError(`Mínimo de ${MIN_REGISTROS} registros`);
    }

    if (registros.length > MAX_REGISTROS) {
      throw new ValidationError(`Máximo de ${MAX_REGISTROS} registros`);
    }

    return registros.map((registro) => this.normalizeRegistro(registro));
  }

  private normalizeRegistro(registro: RegistroProduto): RegistroProduto {
    if (!REGISTRO_PRODUTO_TIPO.includes(registro.tipo)) {
      throw new ValidationError("Tipo de registro inválido");
    }

    const numero = registro.numero.trim();
    if (!numero) {
      throw new ValidationError("Número do registro é obrigatório");
    }

    if (registro.tipo === "Outro") {
      const tipoOutros = registro.tipoOutros?.trim();
      if (!tipoOutros) {
        throw new ValidationError(
          "tipoOutros é obrigatório quando o tipo for Outro",
        );
      }
      return {
        tipo: "Outro",
        tipoOutros,
        numero,
        ...(registro.dataEmissao !== undefined
          ? { dataEmissao: registro.dataEmissao }
          : {}),
        ...(registro.dataValidade !== undefined
          ? { dataValidade: registro.dataValidade }
          : {}),
      };
    }

    return {
      tipo: registro.tipo as RegistroProdutoTipo,
      numero,
      ...(registro.dataEmissao !== undefined
        ? { dataEmissao: registro.dataEmissao }
        : {}),
      ...(registro.dataValidade !== undefined
        ? { dataValidade: registro.dataValidade }
        : {}),
    };
  }

  private normalizeFotos(
    fotos: Arquivo[],
    campo: "fotosAvaliacao" | "fotosDivulgacao",
    arquivosExistentes: ReadonlyMap<string, string> = new Map(),
  ): Arquivo[] {
    if (!Array.isArray(fotos)) {
      throw new ValidationError(`${campo} inválidas`);
    }

    if (fotos.length < MIN_FOTOS || fotos.length > MAX_FOTOS) {
      throw new ValidationError(
        `${campo} deve ter entre ${MIN_FOTOS} e ${MAX_FOTOS} itens`,
      );
    }

    return fotos.map((foto) =>
      this.normalizeArquivo(foto, CONTENT_TYPES_IMAGEM, arquivosExistentes),
    );
  }

  private normalizePremiacoes(
    premiacoes: Premiacao[],
    arquivosExistentes: ReadonlyMap<string, string> = new Map(),
  ): Premiacao[] {
    if (!Array.isArray(premiacoes)) {
      throw new ValidationError("Premiações inválidas");
    }

    if (premiacoes.length > MAX_PREMIACOES) {
      throw new ValidationError(`Máximo de ${MAX_PREMIACOES} premiações`);
    }

    return premiacoes.map((premiacao) =>
      this.normalizePremiacao(premiacao, arquivosExistentes),
    );
  }

  private normalizePremiacao(
    premiacao: Premiacao,
    arquivosExistentes: ReadonlyMap<string, string>,
  ): Premiacao {
    const nome = premiacao.nome.trim();
    const descricao = premiacao.descricao.trim();

    if (!nome) {
      throw new ValidationError("Nome da premiação é obrigatório");
    }

    if (!descricao) {
      throw new ValidationError("Descrição da premiação é obrigatória");
    }

    this.assertAno(premiacao.ano);

    return {
      nome,
      descricao,
      ano: premiacao.ano,
      comprovante: this.normalizeArquivo(
        premiacao.comprovante,
        CONTENT_TYPES_COMPROVANTE,
        arquivosExistentes,
      ),
    };
  }

  private normalizeArquivo(
    arquivo: Arquivo,
    allowedContentTypes: readonly string[],
    arquivosExistentes: ReadonlyMap<string, string> = new Map(),
  ): Arquivo {
    const url = arquivo.url.trim();
    const contentType = arquivo.contentType.trim().toLowerCase();
    const nomeOriginal = arquivo.nomeOriginal.trim();

    if (!url) {
      throw new ValidationError("URL do arquivo é obrigatória");
    }

    if (!allowedContentTypes.includes(contentType)) {
      throw new ValidationError("Tipo de conteúdo do arquivo inválido");
    }

    if (!nomeOriginal) {
      throw new ValidationError("Nome original do arquivo é obrigatório");
    }

    if (arquivosExistentes.get(url) !== contentType) {
      validarArquivoDataUrl(url, {
        contentType,
        maxBytes: MAX_ARQUIVO_BYTES,
      });
    }

    return { url, contentType, nomeOriginal };
  }

  private erroLimiteDestaques(): ValidationError {
    return new ValidationError(
      `Limite de ${MAX_DESTAQUES} destaques atingido — remova um destaque antes`,
    );
  }

  private assertAno(ano: number): void {
    const anoAtual = new Date().getFullYear();

    if (!Number.isInteger(ano) || ano < ANO_MIN || ano > anoAtual) {
      throw new ValidationError(
        `Ano da premiação deve estar entre ${ANO_MIN} e ${anoAtual}`,
      );
    }
  }

  private assertStatus(status: StatusProduto): void {
    if (!STATUS_PRODUTO.includes(status)) {
      throw new ValidationError("Status inválido");
    }
  }
}
