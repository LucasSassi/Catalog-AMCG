import { isValidObjectId, model, Schema } from "mongoose";
import type {
  CodigoVerificacao,
  CriarCodigoVerificacaoData,
  ICodigoVerificacaoRepository,
} from "../../../application/services/verificacao/codigo-verificacao.repository";

interface CodigoVerificacaoDocument {
  produtorId: string;
  codigoHash: string;
  tentativas: number;
  substituido: boolean;
  expiraEm: Date;
  removerEm: Date;
  createdAt: Date;
}

const codigoVerificacaoSchema = new Schema<CodigoVerificacaoDocument>(
  {
    produtorId: { type: String, required: true, index: true },
    codigoHash: { type: String, required: true },
    tentativas: { type: Number, required: true, default: 0 },
    substituido: { type: Boolean, required: true, default: false },
    expiraEm: { type: Date, required: true },
    // Índice TTL: o MongoDB apaga o desafio sozinho depois da janela de contagem de envios.
    removerEm: { type: Date, required: true, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const CodigoVerificacaoModel = model<CodigoVerificacaoDocument>(
  "CodigoVerificacao",
  codigoVerificacaoSchema,
  "codigos_verificacao",
);

const valido = { substituido: { $ne: true } };

function toEntity(
  document: CodigoVerificacaoDocument & { _id: unknown },
): CodigoVerificacao {
  return {
    id: String(document._id),
    produtorId: document.produtorId,
    codigoHash: document.codigoHash,
    tentativas: document.tentativas,
    expiraEm: document.expiraEm,
    criadoEm: document.createdAt,
  };
}

export class CodigoVerificacaoRepository
  implements ICodigoVerificacaoRepository
{
  async findPrimeiroRecentePorProdutor(
    produtorId: string,
    desde: Date,
    maximoTentativas: number,
  ): Promise<CodigoVerificacao | null> {
    const document = await CodigoVerificacaoModel.findOne({
      produtorId,
      ...valido,
      createdAt: { $gt: desde },
      tentativas: { $lt: maximoTentativas },
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    return document ? toEntity(document) : null;
  }

  async findById(id: string): Promise<CodigoVerificacao | null> {
    if (!isValidObjectId(id)) return null;
    const document = await CodigoVerificacaoModel.findOne({
      _id: id,
      ...valido,
    }).lean();
    return document ? toEntity(document) : null;
  }

  async criar(data: CriarCodigoVerificacaoData): Promise<CodigoVerificacao> {
    const document = await CodigoVerificacaoModel.create(data);
    return toEntity(document.toObject());
  }

  async invalidarOutros(produtorId: string, manterId: string): Promise<void> {
    await CodigoVerificacaoModel.updateMany(
      { produtorId, _id: { $ne: manterId }, ...valido },
      { $set: { substituido: true } },
    );
  }

  async invalidar(id: string): Promise<boolean> {
    if (!isValidObjectId(id)) return false;
    const result = await CodigoVerificacaoModel.updateOne(
      { _id: id, ...valido },
      { $set: { substituido: true } },
    );
    return result.modifiedCount === 1;
  }

  async contarDesde(
    produtorId: string,
    desde: Date,
    ate?: Pick<CodigoVerificacao, "id" | "criadoEm">,
  ): Promise<number> {
    return CodigoVerificacaoModel.countDocuments({
      produtorId,
      createdAt: { $gte: desde },
      ...(ate
        ? {
            $or: [
              { createdAt: { $lt: ate.criadoEm } },
              { createdAt: ate.criadoEm, _id: { $lte: ate.id } },
            ],
          }
        : {}),
    });
  }

  async registrarTentativa(id: string, maximo: number): Promise<number | null> {
    if (!isValidObjectId(id)) return null;
    const document = await CodigoVerificacaoModel.findOneAndUpdate(
      { _id: id, ...valido, tentativas: { $lt: maximo } },
      { $inc: { tentativas: 1 } },
      { new: true },
    ).lean();
    return document?.tentativas ?? null;
  }

  async delete(id: string): Promise<void> {
    await CodigoVerificacaoModel.deleteOne({ _id: id });
  }
}
