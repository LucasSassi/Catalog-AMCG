import type { ModoSite } from "../entity/configuracao.constants";
import type { ConfiguracaoSite } from "../entity/configuracao.entity";

export interface IConfiguracaoRepositoryWrite {
  /** Grava o modo, criando a configuração se ainda não existir. */
  salvarModo(modo: ModoSite): Promise<ConfiguracaoSite>;
}
