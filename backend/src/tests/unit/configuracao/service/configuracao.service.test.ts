import { ValidationError } from "../../../../domain/common/errors/app-error";
import type { ModoSite } from "../../../../domain/configuracao/entity/configuracao.constants";
import { ConfiguracaoService } from "../../../../domain/configuracao/service/configuracao.service";
import { InMemoryConfiguracaoRepository } from "../../../mocks/configuracao.repository.mock";

describe("Quando usar o ConfiguracaoService", () => {
  let repository: InMemoryConfiguracaoRepository;
  let service: ConfiguracaoService;

  beforeEach(() => {
    repository = new InMemoryConfiguracaoRepository();
    service = new ConfiguracaoService({
      readRepository: repository,
      writeRepository: repository,
    });
  });

  describe("Quando não houver configuração salva", () => {
    it("Deve usar o modo CATALOGO", async () => {
      await expect(service.obter()).resolves.toEqual({ modo: "CATALOGO" });
    });

    it("Deve considerar o catálogo aberto", async () => {
      await expect(service.catalogoAberto()).resolves.toBe(true);
    });
  });

  describe("Quando alterar o modo", () => {
    it("Deve salvar o período de inscrições e fechar o catálogo", async () => {
      await expect(service.alterarModo("INSCRICOES")).resolves.toEqual({
        modo: "INSCRICOES",
      });
      await expect(service.obter()).resolves.toEqual({ modo: "INSCRICOES" });
      await expect(service.catalogoAberto()).resolves.toBe(false);
    });

    it("Deve reabrir o catálogo ao voltar para CATALOGO", async () => {
      await service.alterarModo("INSCRICOES");
      await service.alterarModo("CATALOGO");

      await expect(service.catalogoAberto()).resolves.toBe(true);
    });

    it("Deve rejeitar modo inválido sem alterar a configuração", async () => {
      await expect(
        service.alterarModo("FECHADO" as ModoSite),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(repository.obter()).resolves.toBeNull();
    });
  });
});
