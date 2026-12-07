import { Schema } from "mongoose";
import {
  CONFIGURACAO_COLLECTION,
  CONFIGURACAO_SITE_CHAVE,
  MODO_SITE,
  MODO_SITE_PADRAO,
  type ModoSite,
} from "../../../../domain/configuracao/entity/configuracao.constants";

export interface ConfiguracaoDocument {
  chave: string;
  modo: ModoSite;
  createdAt: Date;
  updatedAt: Date;
}

export const configuracaoSchema = new Schema<ConfiguracaoDocument>(
  {
    chave: {
      type: String,
      required: true,
      unique: true,
      default: CONFIGURACAO_SITE_CHAVE,
    },
    modo: {
      type: String,
      required: true,
      enum: MODO_SITE,
      default: MODO_SITE_PADRAO,
    },
  },
  {
    collection: CONFIGURACAO_COLLECTION,
    timestamps: true,
  },
);
