import type { ModoSite } from "../../domain/configuracao/entity/configuracao.constants";
import type { ConfiguracaoSite } from "../../domain/configuracao/entity/configuracao.entity";
import type { IConfiguracaoRepositoryRead } from "../../domain/configuracao/repository/configuracao.repository.read";
import type { IConfiguracaoRepositoryWrite } from "../../domain/configuracao/repository/configuracao.repository.write";
import { ConfiguracaoService } from "../../domain/configuracao/service/configuracao.service";

export class InMemoryConfiguracaoRepository
  implements IConfiguracaoRepositoryRead, IConfiguracaoRepositoryWrite
{
  private configuracao: ConfiguracaoSite | null = null;

  async obter(): Promise<ConfiguracaoSite | null> {
    return this.configuracao ? { ...this.configuracao } : null;
  }

  async salvarModo(modo: ModoSite): Promise<ConfiguracaoSite> {
    this.configuracao = { modo };
    return { ...this.configuracao };
  }
}

export function criarConfiguracaoServiceEmMemoria(
  modo?: ModoSite,
): ConfiguracaoService {
  const repository = new InMemoryConfiguracaoRepository();

  if (modo) {
    void repository.salvarModo(modo);
  }

  return new ConfiguracaoService({
    readRepository: repository,
    writeRepository: repository,
  });
}
