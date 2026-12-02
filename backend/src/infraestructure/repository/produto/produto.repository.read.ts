import { reviewStatusFilter } from "../../../domain/common/review-status";
import { Types, type PipelineStage } from "mongoose";
import { PRODUTOR_COLLECTION } from "../../../domain/produtor/entity/produtor.constants";
import { isCategoriaProduto } from "../../../domain/produto/entity/produto.constants";
import type { IProdutoRepositoryRead } from "../../../domain/produto/repository/produto.repository.read";
import type {
  CatalogoCursorFiltros,
  CatalogoCursorPage,
  CatalogoResumo,
  CatalogoSimilaresSorteioFiltros,
  ListarProdutosFiltros,
  Produto,
  ProdutoCatalogoItem,
} from "../../../domain/produto/entity/produto.entity";
import { ProdutoModel } from "../../db/mongo/models/produto.model";
import {
  toProdutoCatalogoItem,
  toProdutoEntity,
  type ProdutoCatalogoItemDocument,
} from "./adapters/produto.adapter";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toObjectIdOrNull(id: string): Types.ObjectId | null {
  if (!Types.ObjectId.isValid(id)) {
    return null;
  }
  return new Types.ObjectId(id);
}

function buildProducerLookupPipeline(): PipelineStage.Lookup["$lookup"] {
  return {
    from: PRODUTOR_COLLECTION,
    let: { produtorId: "$produtorId" },
    pipeline: [
      {
        $match: {
          $expr: { $eq: [{ $toString: "$_id" }, "$$produtorId"] },
          ativo: true,
          status: "APROVADO",
        },
      },
      {
        $project: {
          nomeEmpresa: 1,
          "endereco.cidade": 1,
          "contato.telefone": 1,
          registros: 1,
          ativo: 1,
          status: 1,
        },
      },
    ],
    as: "produtorDoc",
  };
}

function buildCatalogMatch(
  filtros: CatalogoCursorFiltros,
): Record<string, unknown> {
  const match: Record<string, unknown> = {
    ativo: true,
    status: "APROVADO",
    "fotosDivulgacao.0": { $exists: true },
  };

  if (filtros.categoria !== undefined) {
    match.categoria = filtros.categoria;
  }

  if (filtros.destaque !== undefined) {
    match.destaque = filtros.destaque;
  }

  if (filtros.produtorId !== undefined) {
    match.produtorId = filtros.produtorId;
  }

  if (filtros.premiado === true) {
    match["premiacoes.0"] = { $exists: true };
  }

  if (filtros.certificacao !== undefined && filtros.certificacao !== "SIM") {
    match["registros.tipo"] = filtros.certificacao;
  }

  const excludeObjectIds = (filtros.excludeIds ?? [])
    .map(toObjectIdOrNull)
    .filter((id): id is Types.ObjectId => id !== null);

  if (excludeObjectIds.length > 0) {
    match._id = { $nin: excludeObjectIds };
  }

  return match;
}

const catalogItemProjection: PipelineStage.Project = {
  $project: {
    produtorId: 1,
    nome: 1,
    descricaoBreve: {
      $cond: [
        { $gt: [{ $strLenCP: { $ifNull: ["$descricaoBreve", ""] } }, 0] },
        "$descricaoBreve",
        "$descricao",
      ],
    },
    categoria: 1,
    unidadeMedida: 1,
    valorCentavos: 1,
    fotosDivulgacao: { $slice: ["$fotosDivulgacao", 1] },
    destaque: { $ifNull: ["$destaque", false] },
    premiado: {
      $gt: [{ $size: { $ifNull: ["$premiacoes", []] } }, 0],
    },
    produtor: {
      id: { $toString: "$produtorDoc._id" },
      nomeEmpresa: "$produtorDoc.nomeEmpresa",
      cidade: "$produtorDoc.endereco.cidade",
      telefone: "$produtorDoc.contato.telefone",
      ativo: "$produtorDoc.ativo",
      status: "$produtorDoc.status",
    },
  },
};

function toCatalogItems(documents: unknown[]): ProdutoCatalogoItem[] {
  return documents.map((document) =>
    toProdutoCatalogoItem(document as ProdutoCatalogoItemDocument),
  );
}

function buildCatalogFilterStages(
  filtros: CatalogoCursorFiltros,
): PipelineStage[] {
  const stages: PipelineStage[] = [
    { $match: buildCatalogMatch(filtros) },
    { $lookup: buildProducerLookupPipeline() },
    { $unwind: "$produtorDoc" },
  ];

  if (filtros.municipio?.trim()) {
    stages.push({
      $match: { "produtorDoc.endereco.cidade": filtros.municipio.trim() },
    });
  }

  if (filtros.certificacao === "SIM") {
    stages.push({
      $match: { "produtorDoc.registros.tipo": "SIM" },
    });
  }

  if (filtros.busca?.trim()) {
    const regex = {
      $regex: escapeRegex(filtros.busca.trim()),
      $options: "i",
    };
    stages.push({
      $match: {
        $or: [
          { nome: regex },
          { descricaoBreve: regex },
          { descricao: regex },
          { "produtorDoc.nomeEmpresa": regex },
        ],
      },
    });
  }

  return stages;
}

export class ProdutoRepositoryRead implements IProdutoRepositoryRead {
  async findById(id: string): Promise<Produto | null> {
    const document = await ProdutoModel.findById(id).exec();
    return document ? toProdutoEntity(document) : null;
  }

  async list(filtros?: ListarProdutosFiltros): Promise<Produto[]> {
    const query: Record<string, unknown> = {};

    if (filtros?.produtorId !== undefined) {
      query.produtorId = filtros.produtorId;
    }

    if (filtros?.categoria !== undefined) {
      query.categoria = filtros.categoria;
    }

    if (filtros?.ativo !== undefined) {
      query.ativo = filtros.ativo;
    }

    if (filtros?.status !== undefined) {
      Object.assign(query, reviewStatusFilter(filtros.status));
    }

    if (filtros?.destaque !== undefined) {
      query.destaque = filtros.destaque;
    }

    const documents = await ProdutoModel.find(query)
      .sort({ createdAt: -1 })
      .exec();
    return documents.map(toProdutoEntity);
  }

  async listCatalogCursor(
    filtros: CatalogoCursorFiltros,
  ): Promise<CatalogoCursorPage> {
    const pipeline: PipelineStage[] = [
      ...buildCatalogFilterStages(filtros),
      { $sort: { _id: -1 } },
    ];

    if (filtros.lastItemId) {
      const lastObjectId = toObjectIdOrNull(filtros.lastItemId);
      if (!lastObjectId) {
        return { items: [], nextLastItemId: null };
      }
      pipeline.push({ $match: { _id: { $lt: lastObjectId } } });
    }

    pipeline.push({ $limit: filtros.pageSize + 1 });
    pipeline.push(catalogItemProjection);

    const documents = await ProdutoModel.aggregate(pipeline).exec();
    const hasExtra = documents.length > filtros.pageSize;
    const pageDocuments = hasExtra
      ? documents.slice(0, filtros.pageSize)
      : documents;
    const items = toCatalogItems(pageDocuments);
    const lastItem = items[items.length - 1];

    return {
      items,
      nextLastItemId: hasExtra && lastItem ? lastItem.id : null,
    };
  }

  async sampleApproved(
    excludeIds: string[],
    size: number,
  ): Promise<ProdutoCatalogoItem[]> {
    if (size <= 0) {
      return [];
    }

    const pipeline: PipelineStage[] = [
      ...buildCatalogFilterStages({
        pageSize: size,
        excludeIds,
      }),
      { $sample: { size } },
      catalogItemProjection,
    ];

    const documents = await ProdutoModel.aggregate(pipeline).exec();
    return toCatalogItems(documents);
  }

  async sampleSimilares(
    filtros: CatalogoSimilaresSorteioFiltros,
  ): Promise<ProdutoCatalogoItem[]> {
    if (filtros.size <= 0) {
      return [];
    }

    const pipeline: PipelineStage[] = [
      ...buildCatalogFilterStages({
        pageSize: filtros.size,
        categoria: filtros.categoria,
      }),
      { $match: { produtorId: { $ne: filtros.excludeProdutorId } } },
      catalogItemProjection,
      // Embaralha antes de agrupar para que o produto escolhido de cada
      // produtor também seja aleatório, e depois sorteia entre os produtores.
      { $set: { _sorteio: { $rand: {} } } },
      { $sort: { _sorteio: 1 } },
      { $group: { _id: "$produtorId", produto: { $first: "$$ROOT" } } },
      { $sample: { size: filtros.size } },
      { $replaceRoot: { newRoot: "$produto" } },
      { $project: { _sorteio: 0 } },
    ];

    const documents = await ProdutoModel.aggregate(pipeline).exec();
    return toCatalogItems(documents);
  }

  async findByRegistroNumeroDeOutroProdutor(
    numero: string,
    produtorId: string,
  ): Promise<Produto | null> {
    const document = await ProdutoModel.findOne({
      "registros.numero": numero,
      produtorId: { $ne: produtorId },
    }).exec();
    return document ? toProdutoEntity(document) : null;
  }

  async countDestaques(): Promise<number> {
    return ProdutoModel.countDocuments({
      destaque: true,
      ativo: true,
      status: "APROVADO",
    }).exec();
  }

  async getCatalogResumo(): Promise<CatalogoResumo> {
    const pipeline: PipelineStage[] = [
      ...buildCatalogFilterStages({ pageSize: 1 }),
      {
        $facet: {
          totais: [
            {
              $group: {
                _id: null,
                produtos: { $sum: 1 },
                produtores: { $addToSet: "$produtorId" },
                municipios: {
                  $addToSet: {
                    $trim: {
                      input: { $ifNull: ["$produtorDoc.endereco.cidade", ""] },
                    },
                  },
                },
              },
            },
            {
              $project: {
                _id: 0,
                produtos: 1,
                produtores: { $size: "$produtores" },
                municipios: {
                  $size: {
                    $filter: {
                      input: "$municipios",
                      cond: { $ne: ["$$this", ""] },
                    },
                  },
                },
              },
            },
          ],
          categorias: [
            { $group: { _id: "$categoria", total: { $sum: 1 } } },
            { $sort: { total: -1, _id: 1 } },
          ],
        },
      },
    ];

    const [resultado] = await ProdutoModel.aggregate<{
      totais: Array<{ produtos: number; produtores: number; municipios: number }>;
      categorias: Array<{ _id: string; total: number }>;
    }>(pipeline).exec();
    const totais = resultado?.totais[0];

    return {
      produtos: totais?.produtos ?? 0,
      produtores: totais?.produtores ?? 0,
      municipios: totais?.municipios ?? 0,
      categorias: (resultado?.categorias ?? [])
        .map((categoria) => categoria._id)
        .filter(isCategoriaProduto),
    };
  }
}
