import { ConfiguracaoService } from "../../domain/configuracao/service/configuracao.service";
import { ConfiguracaoRepositoryRead } from "../../infraestructure/repository/configuracao/configuracao.repository.read";
import { ConfiguracaoRepositoryWrite } from "../../infraestructure/repository/configuracao/configuracao.repository.write";

export function createConfiguracaoService(): ConfiguracaoService {
  return new ConfiguracaoService({
    readRepository: new ConfiguracaoRepositoryRead(),
    writeRepository: new ConfiguracaoRepositoryWrite(),
  });
}
