import type { ModoSite } from "../configuracao.constants";
import type { ConfiguracaoSite } from "../configuracao.entity";

export interface IConfiguracaoService {
  obter(): Promise<ConfiguracaoSite>;
  alterarModo(modo: ModoSite): Promise<ConfiguracaoSite>;
  /** `false` no período de inscrições: o catálogo público não expõe produtos nem produtores. */
  catalogoAberto(): Promise<boolean>;
}
