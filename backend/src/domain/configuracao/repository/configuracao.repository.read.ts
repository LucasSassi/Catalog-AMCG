import type { ConfiguracaoSite } from "../entity/configuracao.entity";

export interface IConfiguracaoRepositoryRead {
  /** Configuração salva, ou `null` se ainda não existir. */
  obter(): Promise<ConfiguracaoSite | null>;
}
