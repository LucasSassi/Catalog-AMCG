import { reviewStatusFilter } from "../../../domain/common/review-status";
import { Types } from "mongoose";
import type { IProdutorRepositoryRead } from "../../../domain/produtor/repository/produtor.repository.read";
import type {
  CatalogoProdutoresCursorFiltros,
  CatalogoProdutoresCursorPage,
  ListarProdutoresFiltros,
  Produtor,
} from "../../../domain/produtor/entity/produtor.entity";
import { ProdutorModel } from "../../db/mongo/models/produtor.model";
import {
  toProdutorEntity,
  toProdutorResumo,
  type ProdutorResumoDocument,
} from "./adapters/produtor.adapter";
import {
  normalizarNumeroCadPro,
  type TipoDocumento,
} from "../../../domain/produtor/entity/produtor.constants";

const SEPARADORES_CAD_PRO = "[^0-9A-Za-z]*";

export function buildCadProRegex(numeroNormalizado: string): string {
  const caracteres = [...numeroNormalizado].map((caractere) =>
    caractere.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  return `^\\s*(CAD(${SEPARADORES_CAD_PRO}PRO)?)?${SEPARADORES_CAD_PRO}${caracteres.join(SEPARADORES_CAD_PRO)}${SEPARADORES_CAD_PRO}$`;
}

export class ProdutorRepositoryRead implements IProdutorRepositoryRead {
  async findById(id: string): Promise<Produtor | null> {
    const document = await ProdutorModel.findById(id).exec();
    return document ? toProdutorEntity(document) : null;
  }

  async listMunicipiosAprovados(): Promise<string[]> {
    const cidades = await ProdutorModel.distinct("endereco.cidade", {
      ativo: true,
      status: "APROVADO",
    }).exec();

    return cidades
      .filter((cidade): cidade is string => typeof cidade === "string")
      .map((cidade) => cidade.trim())
      .filter((cidade) => cidade.length > 0)
      .sort((cidadeA, cidadeB) => cidadeA.localeCompare(cidadeB, "pt-BR"));
  }

  async list(filtros?: ListarProdutoresFiltros): Promise<Produtor[]> {
    const query = this.buildListQuery(filtros);
    const documents = await ProdutorModel.find(query)
      .sort({ createdAt: -1 })
      .exec();
    return documents.map(toProdutorEntity);
  }

  async listLimited(
    filtros: ListarProdutoresFiltros,
    limit: number,
  ): Promise<Produtor[]> {
    const query = this.buildListQuery(filtros);
    const documents = await ProdutorModel.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
    return documents.map(toProdutorEntity);
  }

  async sampleApproved(
    excludeIds: string[],
    size: number,
  ): Promise<Produtor[]> {
    if (size <= 0) {
      return [];
    }

    const excludeObjectIds = excludeIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    const match: Record<string, unknown> = {
      ativo: true,
      status: "APROVADO",
    };

    if (excludeObjectIds.length > 0) {
      match._id = { $nin: excludeObjectIds };
    }

    const documents = await ProdutorModel.aggregate([
      { $match: match },
      { $sample: { size } },
    ]).exec();

    return documents.map((document) =>
      toProdutorEntity(document as Parameters<typeof toProdutorEntity>[0]),
    );
  }

  async listCatalogResumoCursor(
    filtros: CatalogoProdutoresCursorFiltros,
  ): Promise<CatalogoProdutoresCursorPage> {
    const query: Record<string, unknown> = {
      ativo: true,
      status: "APROVADO",
    };

    if (filtros.lastItemId) {
      if (!Types.ObjectId.isValid(filtros.lastItemId)) {
        return { items: [], nextLastItemId: null };
      }
      query._id = { $lt: new Types.ObjectId(filtros.lastItemId) };
    }

    const documents = await ProdutorModel.find(query)
      .select({
        nomeEmpresa: 1,
        "endereco.cidade": 1,
        destaque: 1,
        ativo: 1,
        status: 1,
        logo: 1,
        fotos: { $slice: 1 },
      })
      .sort({ _id: -1 })
      .limit(filtros.pageSize + 1)
      .lean<ProdutorResumoDocument[]>()
      .exec();

    const hasExtra = documents.length > filtros.pageSize;
    const items = (
      hasExtra ? documents.slice(0, filtros.pageSize) : documents
    ).map(toProdutorResumo);
    const lastItem = items[items.length - 1];

    return {
      items,
      nextLastItemId: hasExtra && lastItem ? lastItem.id : null,
    };
  }

  private buildListQuery(
    filtros?: ListarProdutoresFiltros,
  ): Record<string, unknown> {
    const query: Record<string, unknown> = {};

    if (filtros?.ativo !== undefined) {
      query.ativo = filtros.ativo;
    }

    if (filtros?.status !== undefined) {
      Object.assign(query, reviewStatusFilter(filtros.status));
    }

    if (filtros?.destaque !== undefined) {
      query.destaque = filtros.destaque;
    }

    return query;
  }

  async findByDocumentoNumero(
    numero: string,
    tipo?: TipoDocumento,
  ): Promise<Produtor | null> {
    const query: Record<string, unknown> =
      tipo === "CAD_PRO"
        ? {
            $or: [
              { "documento.numero": numero },
              {
                "documento.tipo": "CAD_PRO",
                "documento.numero": {
                  $regex: buildCadProRegex(normalizarNumeroCadPro(numero)),
                  $options: "i",
                },
              },
            ],
          }
        : { "documento.numero": numero };
    const document = await ProdutorModel.findOne(query).exec();
    return document ? toProdutorEntity(document) : null;
  }

  async findByRegistroNumero(numero: string): Promise<Produtor | null> {
    const document = await ProdutorModel.findOne({
      "registros.numero": numero,
    }).exec();
    return document ? toProdutorEntity(document) : null;
  }

  async countDestaques(): Promise<number> {
    return ProdutorModel.countDocuments({
      destaque: true,
      ativo: true,
      status: "APROVADO",
    }).exec();
  }
}
