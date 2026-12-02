import type { Types } from "mongoose";
import type {
  Produtor,
  ProdutorResumo,
} from "../../../../domain/produtor/entity/produtor.entity";
import type { ProdutorModelDocument } from "../../../db/mongo/models/produtor.model";
import type {
  ArquivoDocument,
  ProdutorDocument,
} from "../../../db/mongo/schema/produtor.schema";

export interface ProdutorResumoDocument
  extends Pick<ProdutorDocument, "nomeEmpresa" | "ativo" | "status"> {
  _id: Types.ObjectId;
  endereco?: { cidade?: string };
  destaque?: boolean;
  logo?: ArquivoDocument | null;
  fotos?: ArquivoDocument[];
}

function mapArquivo(arquivo: ArquivoDocument) {
  return {
    url: arquivo.url,
    contentType: arquivo.contentType,
    nomeOriginal: arquivo.nomeOriginal,
  };
}

export function toProdutorEntity(document: ProdutorModelDocument): Produtor {
  return {
    id: document._id.toString(),
    revisao: document.revisao ?? 0,
    origemPendencia: document.origemPendencia ?? "CADASTRO",
    camposAlterados: document.camposAlterados ?? [],
    alteradoPor: document.alteradoPor,
    alteradoEm: document.alteradoEm,
    nomeEmpresa: document.nomeEmpresa,
    municipioId: document.municipioId,
    documento: {
      tipo: document.documento.tipo,
      numero: document.documento.numero,
    },
    registros: document.registros.map((registro) => ({
      tipo: registro.tipo,
      ...(registro.tipoOutros !== undefined && registro.tipoOutros !== ""
        ? { tipoOutros: registro.tipoOutros }
        : {}),
      numero: registro.numero,
      ...(registro.dataEmissao !== undefined
        ? { dataEmissao: registro.dataEmissao }
        : {}),
      ...(registro.dataValidade !== undefined
        ? { dataValidade: registro.dataValidade }
        : {}),
    })),
    contato: {
      telefone: document.contato.telefone,
      email: document.contato.email,
    },
    endereco: {
      cep: document.endereco.cep ?? "",
      rua: document.endereco.rua,
      bairro: document.endereco.bairro,
      cidade: document.endereco.cidade,
      estado: document.endereco.estado,
    },
    exibirEndereco: document.exibirEndereco ?? false,
    historia: document.historia ?? "",
    ...(document.logo !== undefined
      ? {
          logo: {
            url: document.logo.url,
            contentType: document.logo.contentType,
            nomeOriginal: document.logo.nomeOriginal,
          },
        }
      : {}),
    fotos: (document.fotos ?? []).map((foto) => ({
      url: foto.url,
      contentType: foto.contentType,
      nomeOriginal: foto.nomeOriginal,
    })),
    ...(document.banner
      ? {
          banner: {
            url: document.banner.url,
            contentType: document.banner.contentType,
            nomeOriginal: document.banner.nomeOriginal,
          },
        }
      : {}),
    redesSociais: (document.redesSociais ?? []).map((rede) => ({
      tipo: rede.tipo,
      handle: rede.handle,
    })),
    ...(document.site !== undefined && document.site !== ""
      ? { site: document.site }
      : {}),
    ativo: document.ativo,
    status: document.status === "PENDENTE" && document.origemPendencia === "ALTERACAO" ? "ALTERADO" : document.status,
    destaque: document.destaque ?? false,
    ...(document.motivoRejeicao !== undefined
      ? { motivoRejeicao: document.motivoRejeicao }
      : {}),
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

export function toProdutorResumo(
  document: ProdutorResumoDocument,
): ProdutorResumo {
  const primeiraFoto = document.fotos?.[0];

  return {
    id: document._id.toString(),
    nomeEmpresa: document.nomeEmpresa,
    cidade: document.endereco?.cidade ?? "",
    destaque: document.destaque ?? false,
    ativo: document.ativo,
    status: document.status,
    ...(document.logo ? { logo: mapArquivo(document.logo) } : {}),
    ...(primeiraFoto ? { primeiraFoto: mapArquivo(primeiraFoto) } : {}),
  };
}
