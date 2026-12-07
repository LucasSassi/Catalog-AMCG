import type { ConfiguracaoSite } from "../../../../domain/configuracao/entity/configuracao.entity";
import type { ConfiguracaoModelDocument } from "../../../db/mongo/models/configuracao.model";

export function toConfiguracaoEntity(
  document: ConfiguracaoModelDocument,
): ConfiguracaoSite {
  return { modo: document.modo };
}
