import {
  CONFIGURACAO_SITE_CHAVE,
  type ModoSite,
} from "../../../domain/configuracao/entity/configuracao.constants";
import type { ConfiguracaoSite } from "../../../domain/configuracao/entity/configuracao.entity";
import type { IConfiguracaoRepositoryWrite } from "../../../domain/configuracao/repository/configuracao.repository.write";
import { ConfiguracaoModel } from "../../db/mongo/models/configuracao.model";
import { toConfiguracaoEntity } from "./adapters/configuracao.adapter";

export class ConfiguracaoRepositoryWrite implements IConfiguracaoRepositoryWrite {
  async salvarModo(modo: ModoSite): Promise<ConfiguracaoSite> {
    const document = await ConfiguracaoModel.findOneAndUpdate(
      { chave: CONFIGURACAO_SITE_CHAVE },
      { $set: { modo } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).exec();
    return toConfiguracaoEntity(document);
  }
}
