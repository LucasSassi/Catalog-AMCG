import { model, type HydratedDocument } from "mongoose";
import {
  configuracaoSchema,
  type ConfiguracaoDocument,
} from "../schema/configuracao.schema";

export type ConfiguracaoModelDocument = HydratedDocument<ConfiguracaoDocument>;

export const ConfiguracaoModel = model<ConfiguracaoDocument>(
  "Configuracao",
  configuracaoSchema,
);
