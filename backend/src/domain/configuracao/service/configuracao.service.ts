import { ValidationError } from "../../common/errors/app-error";
import {
  MODO_SITE,
  MODO_SITE_PADRAO,
  type ModoSite,
} from "../entity/configuracao.constants";
import type { ConfiguracaoSite } from "../entity/configuracao.entity";
import type { IConfiguracaoService } from "../entity/interfaces/configuracao.service.interface";
import type { IConfiguracaoRepositoryRead } from "../repository/configuracao.repository.read";
import type { IConfiguracaoRepositoryWrite } from "../repository/configuracao.repository.write";

export interface ConfiguracaoServiceDeps {
  readRepository: IConfiguracaoRepositoryRead;
  writeRepository: IConfiguracaoRepositoryWrite;
}

export class ConfiguracaoService implements IConfiguracaoService {
  private readonly readRepository: IConfiguracaoRepositoryRead;
  private readonly writeRepository: IConfiguracaoRepositoryWrite;

  constructor(deps: ConfiguracaoServiceDeps) {
    this.readRepository = deps.readRepository;
    this.writeRepository = deps.writeRepository;
  }

  async obter(): Promise<ConfiguracaoSite> {
    const configuracao = await this.readRepository.obter();
    return { modo: configuracao?.modo ?? MODO_SITE_PADRAO };
  }

  async alterarModo(modo: ModoSite): Promise<ConfiguracaoSite> {
    if (!(MODO_SITE as readonly string[]).includes(modo)) {
      throw new ValidationError("Modo do site inválido");
    }

    const configuracao = await this.writeRepository.salvarModo(modo);
    return { modo: configuracao.modo };
  }

  async catalogoAberto(): Promise<boolean> {
    const { modo } = await this.obter();
    return modo === "CATALOGO";
  }
}
