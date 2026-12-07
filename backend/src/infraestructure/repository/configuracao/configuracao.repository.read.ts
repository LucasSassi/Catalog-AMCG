import { CONFIGURACAO_SITE_CHAVE } from "../../../domain/configuracao/entity/configuracao.constants";
import type { ConfiguracaoSite } from "../../../domain/configuracao/entity/configuracao.entity";
import type { IConfiguracaoRepositoryRead } from "../../../domain/configuracao/repository/configuracao.repository.read";
import { ConfiguracaoModel } from "../../db/mongo/models/configuracao.model";
import { toConfiguracaoEntity } from "./adapters/configuracao.adapter";

export class ConfiguracaoRepositoryRead implements IConfiguracaoRepositoryRead {
  async obter(): Promise<ConfiguracaoSite | null> {
    const document = await ConfiguracaoModel.findOne({
      chave: CONFIGURACAO_SITE_CHAVE,
    }).exec();
    return document ? toConfiguracaoEntity(document) : null;
  }
}
