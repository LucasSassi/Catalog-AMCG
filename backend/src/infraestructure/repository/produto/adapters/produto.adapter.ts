import type { Types } from "mongoose";
import type {
  Produto,
  ProdutoCatalogoItem,
} from "../../../../domain/produto/entity/produto.entity";
import type { StatusProdutor } from "../../../../domain/produtor/entity/produtor.constants";
import type { ProdutoModelDocument } from "../../../db/mongo/models/produto.model";
import type { ProdutoDocument } from "../../../db/mongo/schema/produto.schema";

export interface ProdutoCatalogoItemDocument
  extends Pick<
    ProdutoDocument,
    "produtorId" | "nome" | "categoria" | "unidadeMedida" | "valorCentavos"
  > {
  _id: Types.ObjectId;
  descricaoBreve: string;
  fotosDivulgacao: ProdutoDocument["fotosDivulgacao"];
  destaque: boolean;
  premiado: boolean;
  produtor: {
    id: string;
    nomeEmpresa: string;
    cidade: string;
    telefone: string;
    ativo: boolean;
    status: StatusProdutor;
  };
}

function mapArquivo(arquivo: ProdutoModelDocument["fotosAvaliacao"][number]) {
  return {
    url: arquivo.url,
    contentType: arquivo.contentType,
    nomeOriginal: arquivo.nomeOriginal,
  };
}

function mapRegistro(
  registro: ProdutoModelDocument["registros"][number],
): Produto["registros"][number] {
  return {
    tipo: registro.tipo,
    ...(registro.tipoOutros !== undefined
      ? { tipoOutros: registro.tipoOutros }
      : {}),
    numero: registro.numero,
    ...(registro.dataEmissao !== undefined
      ? { dataEmissao: registro.dataEmissao }
      : {}),
    ...(registro.dataValidade !== undefined
      ? { dataValidade: registro.dataValidade }
      : {}),
  };
}

function mapPremiacao(
  premiacao: ProdutoModelDocument["premiacoes"][number],
): Produto["premiacoes"][number] {
  return {
    nome: premiacao.nome,
    descricao: premiacao.descricao,
    ano: premiacao.ano,
    comprovante: mapArquivo(premiacao.comprovante),
  };
}

export function toProdutoEntity(document: ProdutoModelDocument): Produto {
  return {
    id: document._id.toString(),
    revisao: document.revisao ?? 0,
    origemPendencia: document.origemPendencia ?? "CADASTRO",
    camposAlterados: document.camposAlterados ?? [],
    alteradoPor: document.alteradoPor,
    alteradoEm: document.alteradoEm,
    produtorId: document.produtorId,
    nome: document.nome,
    descricaoBreve: document.descricaoBreve || document.descricao,
    descricao: document.descricao,
    categoria: document.categoria,
    unidadeMedida: document.unidadeMedida,
    registros: document.registros.map(mapRegistro),
    fotosAvaliacao: document.fotosAvaliacao.map(mapArquivo),
    fotosDivulgacao: document.fotosDivulgacao.map(mapArquivo),
    premiacoes: document.premiacoes.map(mapPremiacao),
    valorCentavos: document.valorCentavos,
    ...(document.observacoes !== undefined
      ? { observacoes: document.observacoes }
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

export function toProdutoCatalogoItem(
  document: ProdutoCatalogoItemDocument,
): ProdutoCatalogoItem {
  const fotoDivulgacao = document.fotosDivulgacao[0];

  return {
    id: document._id.toString(),
    produtorId: document.produtorId,
    nome: document.nome,
    descricaoBreve: document.descricaoBreve,
    categoria: document.categoria,
    unidadeMedida: document.unidadeMedida,
    valorCentavos: document.valorCentavos,
    ...(fotoDivulgacao !== undefined
      ? { fotoDivulgacao: mapArquivo(fotoDivulgacao) }
      : {}),
    destaque: document.destaque,
    premiado: document.premiado,
    produtor: {
      id: document.produtor.id,
      nomeEmpresa: document.produtor.nomeEmpresa,
      cidade: document.produtor.cidade,
      telefone: document.produtor.telefone,
      ativo: document.produtor.ativo,
      status: document.produtor.status,
    },
  };
}
