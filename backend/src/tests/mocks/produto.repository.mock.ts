import type {
  CreateProdutoData,
  IProdutoRepositoryWrite,
  UpdateProdutoData,
} from "../../domain/produto/repository/produto.repository.write";
import type { IProdutoRepositoryRead } from "../../domain/produto/repository/produto.repository.read";
import type { IProdutorRepositoryRead } from "../../domain/produtor/repository/produtor.repository.read";
import type {
  CatalogoCursorFiltros,
  CatalogoCursorPage,
  CatalogoResumo,
  CatalogoSimilaresSorteioFiltros,
  ListarProdutosFiltros,
  Produto,
  ProdutoCatalogoItem,
} from "../../domain/produto/entity/produto.entity";

export class InMemoryProdutoRepository
  implements IProdutoRepositoryRead, IProdutoRepositoryWrite
{
  private readonly items = new Map<string, Produto>();
  private sequence = 1;

  constructor(private readonly produtores?: IProdutorRepositoryRead) {}

  private async toCatalogItems(
    produtos: Produto[],
  ): Promise<ProdutoCatalogoItem[]> {
    if (!this.produtores) {
      throw new Error(
        "InMemoryProdutoRepository precisa do repositório de produtores para o catálogo",
      );
    }

    const itens: ProdutoCatalogoItem[] = [];
    for (const produto of produtos) {
      const produtor = await this.produtores.findById(produto.produtorId);
      if (!produtor || !produtor.ativo || produtor.status !== "APROVADO") {
        continue;
      }

      const fotoDivulgacao = produto.fotosDivulgacao[0];
      itens.push({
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
      });
    }
    return itens;
  }

  async findById(id: string): Promise<Produto | null> {
    return this.items.get(id) ?? null;
  }

  async list(filtros?: ListarProdutosFiltros): Promise<Produto[]> {
    let items = Array.from(this.items.values());

    if (filtros?.produtorId !== undefined) {
      items = items.filter((item) => item.produtorId === filtros.produtorId);
    }

    if (filtros?.categoria !== undefined) {
      items = items.filter((item) => item.categoria === filtros.categoria);
    }

    if (filtros?.ativo !== undefined) {
      items = items.filter((item) => item.ativo === filtros.ativo);
    }

    if (filtros?.status !== undefined) {
      items = items.filter((item) => item.status === filtros.status);
    }

    if (filtros?.destaque !== undefined) {
      items = items.filter((item) => item.destaque === filtros.destaque);
    }

    return items.sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  async listCatalogCursor(
    filtros: CatalogoCursorFiltros,
  ): Promise<CatalogoCursorPage> {
    let items = await this.list({
      ativo: true,
      status: "APROVADO",
      ...(filtros.categoria !== undefined
        ? { categoria: filtros.categoria }
        : {}),
      ...(filtros.destaque !== undefined ? { destaque: filtros.destaque } : {}),
      ...(filtros.produtorId !== undefined
        ? { produtorId: filtros.produtorId }
        : {}),
    });

    items = items.filter((produto) => produto.fotosDivulgacao.length > 0);

    if (filtros.excludeIds && filtros.excludeIds.length > 0) {
      const excluded = new Set(filtros.excludeIds);
      items = items.filter((produto) => !excluded.has(produto.id));
    }

    if (filtros.premiado === true) {
      items = items.filter((produto) => produto.premiacoes.length > 0);
    }

    if (filtros.certificacao && filtros.certificacao !== "SIM") {
      items = items.filter((produto) =>
        produto.registros.some(
          (registro) => registro.tipo === filtros.certificacao,
        ),
      );
    }

    if (filtros.busca?.trim()) {
      const busca = filtros.busca.trim().toLowerCase();
      items = items.filter((produto) => {
        const conteudo = `${produto.nome} ${produto.descricao}`.toLowerCase();
        return conteudo.includes(busca);
      });
    }

    items = items.sort((a, b) => b.id.localeCompare(a.id));

    if (filtros.lastItemId) {
      items = items.filter((produto) => produto.id < filtros.lastItemId!);
    }

    const visiveis = await this.toCatalogItems(items);
    const pageItems = visiveis.slice(0, filtros.pageSize);
    const hasNext = visiveis.length > filtros.pageSize;
    const lastItem = pageItems[pageItems.length - 1];

    return {
      items: pageItems,
      nextLastItemId: hasNext && lastItem ? lastItem.id : null,
    };
  }

  async sampleApproved(
    excludeIds: string[],
    size: number,
  ): Promise<ProdutoCatalogoItem[]> {
    if (size <= 0) {
      return [];
    }

    const excluded = new Set(excludeIds);
    const candidatos = (await this.list({ ativo: true, status: "APROVADO" }))
      .filter((produto) => produto.fotosDivulgacao.length > 0)
      .filter((produto) => !excluded.has(produto.id));

    const shuffled = [...candidatos];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = shuffled[index];
      shuffled[index] = shuffled[swapIndex];
      shuffled[swapIndex] = current;
    }

    return (await this.toCatalogItems(shuffled)).slice(0, size);
  }

  async sampleSimilares(
    filtros: CatalogoSimilaresSorteioFiltros,
  ): Promise<ProdutoCatalogoItem[]> {
    if (filtros.size <= 0) {
      return [];
    }

    const candidatos = (
      await this.list({
        ativo: true,
        status: "APROVADO",
        categoria: filtros.categoria,
      })
    )
      .filter((produto) => produto.fotosDivulgacao.length > 0)
      .filter((produto) => produto.produtorId !== filtros.excludeProdutorId);

    const shuffled = [...candidatos];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      const current = shuffled[index];
      shuffled[index] = shuffled[swapIndex];
      shuffled[swapIndex] = current;
    }

    const porProdutor = new Map<string, ProdutoCatalogoItem>();
    for (const produto of await this.toCatalogItems(shuffled)) {
      if (!porProdutor.has(produto.produtorId)) {
        porProdutor.set(produto.produtorId, produto);
      }
    }

    return [...porProdutor.values()].slice(0, filtros.size);
  }

  async findByRegistroNumeroDeOutroProdutor(
    numero: string,
    produtorId: string,
  ): Promise<Produto | null> {
    for (const produto of this.items.values()) {
      if (
        produto.produtorId !== produtorId &&
        produto.registros.some((registro) => registro.numero === numero)
      ) {
        return produto;
      }
    }
    return null;
  }

  async countDestaques(): Promise<number> {
    return Array.from(this.items.values()).filter(
      (item) => item.destaque && item.ativo && item.status === "APROVADO",
    ).length;
  }

  async getCatalogResumo(): Promise<CatalogoResumo> {
    const { items } = await this.listCatalogCursor({
      pageSize: Number.MAX_SAFE_INTEGER,
    });
    const porCategoria = new Map<CatalogoResumo["categorias"][number], number>();
    for (const item of items) {
      porCategoria.set(item.categoria, (porCategoria.get(item.categoria) ?? 0) + 1);
    }

    return {
      produtos: items.length,
      produtores: new Set(items.map((item) => item.produtorId)).size,
      municipios: new Set(
        items
          .map((item) => item.produtor.cidade.trim())
          .filter((cidade) => cidade.length > 0),
      ).size,
      categorias: [...porCategoria.entries()]
        .sort(([categoriaA, totalA], [categoriaB, totalB]) =>
          totalB - totalA || categoriaA.localeCompare(categoriaB),
        )
        .map(([categoria]) => categoria),
    };
  }

  async create(data: CreateProdutoData): Promise<Produto> {
    const now = new Date();
    const produto: Produto = {
      id: String(this.sequence++),
      produtorId: data.produtorId,
      nome: data.nome,
      descricaoBreve: data.descricaoBreve,
      descricao: data.descricao,
      categoria: data.categoria,
      unidadeMedida: data.unidadeMedida,
      registros: data.registros,
      fotosAvaliacao: data.fotosAvaliacao,
      fotosDivulgacao: data.fotosDivulgacao,
      premiacoes: data.premiacoes,
      valorCentavos: data.valorCentavos,
      ...(data.observacoes !== undefined ? { observacoes: data.observacoes } : {}),
      ativo: data.ativo,
      status: data.status,
      destaque: data.destaque,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(produto.id, produto);
    return produto;
  }

  async update(id: string, data: UpdateProdutoData): Promise<Produto | null> {
    const atual = this.items.get(id);
    if (!atual) {
      return null;
    }

    if (data.revisaoEsperada !== undefined && data.revisaoEsperada !== (atual.revisao ?? 0)) return null;
    const atualizado: Produto = {
      ...atual,
      revisao: (atual.revisao ?? 0) + 1,
      origemPendencia: data.origemPendencia ?? atual.origemPendencia,
      camposAlterados: data.camposAlterados ?? atual.camposAlterados,
      alteradoPor: data.alteradoPor ?? atual.alteradoPor,
      alteradoEm: data.alteradoEm ?? atual.alteradoEm,
      produtorId: data.produtorId ?? atual.produtorId,
      nome: data.nome ?? atual.nome,
      descricaoBreve: data.descricaoBreve ?? atual.descricaoBreve,
      descricao: data.descricao ?? atual.descricao,
      categoria: data.categoria ?? atual.categoria,
      unidadeMedida: data.unidadeMedida ?? atual.unidadeMedida,
      registros: data.registros ?? atual.registros,
      fotosAvaliacao: data.fotosAvaliacao ?? atual.fotosAvaliacao,
      fotosDivulgacao: data.fotosDivulgacao ?? atual.fotosDivulgacao,
      premiacoes: data.premiacoes ?? atual.premiacoes,
      valorCentavos: data.valorCentavos ?? atual.valorCentavos,
      ativo: data.ativo ?? atual.ativo,
      status: data.status ?? atual.status,
      destaque: data.destaque ?? atual.destaque,
      updatedAt: new Date(),
    };

    if (data.motivoRejeicao === null) {
      delete atualizado.motivoRejeicao;
    } else if (data.motivoRejeicao !== undefined) {
      atualizado.motivoRejeicao = data.motivoRejeicao;
    }

    if (data.observacoes === null) {
      delete atualizado.observacoes;
    } else if (data.observacoes !== undefined) {
      atualizado.observacoes = data.observacoes;
    }

    if (data.origemPendencia === null) {
      delete atualizado.origemPendencia;
    }

    this.items.set(id, atualizado);
    return atualizado;
  }

  async removerDestaquesDoProdutor(produtorId: string): Promise<void> {
    for (const [id, produto] of this.items) {
      if (produto.produtorId === produtorId && produto.destaque) {
        this.items.set(id, { ...produto, destaque: false });
      }
    }
  }

  async softDelete(id: string): Promise<Produto | null> {
    return this.update(id, { ativo: false });
  }

  async hardDelete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  clear(): void {
    this.items.clear();
    this.sequence = 1;
  }
}
