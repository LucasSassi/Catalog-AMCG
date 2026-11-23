import { ProdutorService } from "../../../../domain/produtor/service/produtor.service";
import type { CadastrarProdutorInput } from "../../../../domain/produtor/entity/produtor.entity";
import { InMemoryProdutorRepository } from "../../../mocks/produtor.repository.mock";

const fotoPadrao = {
  url: "https://cdn.example.com/foto-1.jpg",
  contentType: "image/jpeg",
  nomeOriginal: "foto-1.jpg",
};

const logoPadrao = {
  url: "https://cdn.example.com/logo.jpg",
  contentType: "image/jpeg",
  nomeOriginal: "logo.jpg",
};

function buildInput(
  overrides: Partial<CadastrarProdutorInput> = {},
): CadastrarProdutorInput {
  return {
    nomeEmpresa: "Fazenda Campos Gerais",
    municipioId: "municipio-1",
    documento: { tipo: "CNPJ", numero: "12345678000199" },
    registros: [{ tipo: "SIM", numero: "REG-001" }],
    contato: {
      telefone: "+5542999999999",
      email: "contato@fazenda.com",
    },
    endereco: {
      cep: "84010000",
      rua: "Rua das Flores",
      bairro: "Centro",
      cidade: "Ponta Grossa",
      estado: "PR",
    },
    exibirEndereco: true,
    historia: "Produtor familiar dos Campos Gerais com tradição artesanal.",
    logo: logoPadrao,
    fotos: [fotoPadrao],
    ...overrides,
  };
}

describe("Quando usar o ProdutorService", () => {
  let repository: InMemoryProdutorRepository;
  let service: ProdutorService;

  beforeEach(() => {
    repository = new InMemoryProdutorRepository();
    service = new ProdutorService({
      readRepository: repository,
      writeRepository: repository,
    });
  });


  describe("Revisão de alterações do perfil", () => {
    it("Acumula campos modificados até a nova decisão", async () => {
      const criado = await service.create(buildInput());
      await service.update(criado.id, { status: "APROVADO" });
      await service.update(criado.id, { nomeEmpresa: "Nome revisado" });
      const alterado = await service.update(criado.id, { historia: "História revisada" });
      expect(alterado).toMatchObject({ status: "ALTERADO", ativo: false });
      expect(alterado.camposAlterados).toEqual(["nomeEmpresa", "historia"]);
      expect(await service.list({ status: "PENDENTE" })).toHaveLength(0);
      expect(await service.list({ status: "ALTERADO" })).toHaveLength(1);
    });

    it("Permite remover logo e fotos na edição e exige reaprovação", async () => {
      const created = await service.create(buildInput());
      const approved = await service.update(created.id, { status: "APROVADO" });
      const edited = await service.update(created.id, { logo: null, fotos: [], revisao: approved.revisao });
      expect(edited.logo).toBeUndefined();
      expect(edited.fotos).toEqual([]);
      expect(edited).toMatchObject({ status: "ALTERADO", ativo: false, camposAlterados: ["logo", "fotos"] });
      const reviewed = await service.update(created.id, { status: "APROVADO", revisao: edited.revisao });
      const unchanged = await service.update(created.id, { logo: null, fotos: [], revisao: reviewed.revisao });
      expect(unchanged).toMatchObject({ status: "APROVADO", ativo: true, fotos: [] });
      expect(unchanged.logo).toBeUndefined();
    });
    it("Mantém imagens existentes quando não são enviadas na edição", async () => {
      const created = await service.create(buildInput());
      const edited = await service.update(created.id, { historia: "História atualizada" });
      expect(edited.logo).toEqual(created.logo);
      expect(edited.fotos).toEqual(created.fotos);
    });

    it.each([
      { nomeEmpresa: "Novo nome" }, { historia: "Nova história" },
      { logo: { ...logoPadrao, url: "https://example.com/nova-logo.jpg" } },
      { fotos: [{ ...fotoPadrao, url: "https://example.com/nova-foto.jpg" }] },
      { contato: { telefone: "+5542988888888", email: "novo@example.com" } },
      { municipioId: "Castro" },
      { documento: { tipo: "CPF" as const, numero: "12345678901" } },
      { registros: [{ tipo: "Outro" as const, tipoOutros: "Licença", numero: "LIC-123", dataValidade: new Date("2028-01-02") }] },
      { endereco: { cep: "84165000", rua: "Rua Nova", bairro: "Rural", cidade: "Castro", estado: "PR" as const } },
      { exibirEndereco: false },
      { redesSociais: [{ tipo: "INSTAGRAM" as const, handle: "@fazenda" }] },
      { site: "https://fazenda.example.com" },
    ])("Oculta perfil alterado até reaprovação: %j", async input => {
      const created = await service.create(buildInput());
      const approved = await service.update(created.id, { status: "APROVADO" });
      const edited = await service.update(created.id, { ...input, autorId: "usuario-1", revisao: approved.revisao });
      expect(edited).toMatchObject({ status: "ALTERADO", ativo: false, destaque: false, origemPendencia: "ALTERACAO", alteradoPor: "usuario-1", camposAlterados: Object.keys(input) });
      expect((await service.listCatalog()).produtores).toHaveLength(0);
      await expect(service.update(created.id, { status: "APROVADO", revisao: approved.revisao })).rejects.toMatchObject({ statusCode: 409 });
      const reviewed = await service.update(created.id, { status: "APROVADO", revisao: edited.revisao });
      expect(reviewed).toMatchObject({ status: "APROVADO", ativo: true });
    });
    it("Mantém publicação quando os dados normalizados não mudam", async () => {
      const created = await service.create(buildInput());
      const approved = await service.update(created.id, { status: "APROVADO" });
      const edited = await service.update(created.id, { nomeEmpresa: ` ${created.nomeEmpresa} `, historia: ` ${created.historia} `, revisao: approved.revisao });
      expect(edited).toMatchObject({ status: "APROVADO", ativo: true });
    });
    it("Mantém a aprovação ao reenviar todo o perfil sem alterações", async () => {
      const input = buildInput({
        registros: [{ tipo: "SIM", numero: "SIM-123", dataEmissao: new Date("2025-01-02"), dataValidade: new Date("2028-01-02") }],
        redesSociais: [{ tipo: "INSTAGRAM", handle: "@fazenda" }],
        site: "https://fazenda.example.com",
      });
      const created = await service.create(input);
      const approved = await service.update(created.id, { status: "APROVADO" });
      const unchanged = await service.update(created.id, { ...input, banner: null, revisao: approved.revisao });
      expect(unchanged).toMatchObject({ status: "APROVADO", ativo: true });
    });
    it("Remove site, redes e datas de registro e exige aprovação", async () => {
      const created = await service.create(buildInput({
        registros: [{ tipo: "SIM", numero: "SIM-123", dataValidade: new Date("2028-01-02") }],
        redesSociais: [{ tipo: "FACEBOOK", handle: "fazenda" }],
        site: "https://fazenda.example.com",
      }));
      const approved = await service.update(created.id, { status: "APROVADO" });
      const edited = await service.update(created.id, {
        registros: [{ tipo: "SIM", numero: "SIM-123" }], redesSociais: [], site: null, revisao: approved.revisao,
      });
      expect(edited).toMatchObject({ status: "ALTERADO", ativo: false, redesSociais: [] });
      expect(edited.site).toBeUndefined();
      expect(edited.registros[0].dataValidade).toBeUndefined();
      expect(edited.camposAlterados).toEqual(expect.arrayContaining(["registros", "redesSociais", "site"]));
    });
    it("Impede publicação de conteúdo alterado na mesma operação", async () => {
      const created = await service.create(buildInput());
      await expect(service.update(created.id, { nomeEmpresa: "Alterado", status: "APROVADO" })).rejects.toMatchObject({ statusCode: 400 });
    });
    it("Permite corrigir perfil rejeitado e reenviar para revisão", async () => {
      const created = await service.create(buildInput());
      await service.update(created.id, { status: "REJEITADO", motivoRejeicao: "Corrigir história" });
      const edited = await service.update(created.id, { historia: "História corrigida" });
      expect(edited).toMatchObject({ status: "ALTERADO", ativo: false });
      expect(edited.motivoRejeicao).toBeUndefined();
    });
  });
  describe("Quando cadastrar um produtor", () => {
    it("Deve criar o produtor com status PENDENTE e ativo true", async () => {
      const produtor = await service.create(buildInput());

      expect(produtor).toMatchObject({
        nomeEmpresa: "Fazenda Campos Gerais",
        status: "PENDENTE",
        ativo: true,
        documento: { tipo: "CNPJ", numero: "12345678000199" },
        historia: "Produtor familiar dos Campos Gerais com tradição artesanal.",
        logo: logoPadrao,
        fotos: [fotoPadrao],
      });
      expect(produtor.id).toEqual(expect.any(String));
    });

    it("Deve lançar conflito quando o documento já existe", async () => {
      await service.create(buildInput());

      await expect(
        service.create(
          buildInput({
            registros: [{ tipo: "SIM", numero: "REG-002" }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("Deve lançar conflito quando o número de registro já existe", async () => {
      await service.create(buildInput());

      await expect(
        service.create(
          buildInput({
            documento: { tipo: "CPF", numero: "12345678901" },
            registros: [{ tipo: "SIM", numero: "REG-001" }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("Deve rejeitar tipo de registro inválido", async () => {
      await expect(
        service.create(
          buildInput({
            registros: [{ tipo: "XYZ" as "SIM", numero: "REG-OUTRO" }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve aceitar registros de produtor além do SIM", async () => {
      const produtor = await service.create(
        buildInput({
          registros: [
            { tipo: "SIF", numero: "SIF-001" },
            { tipo: "VIGILÂNCIA SANITÁRIA", numero: "VISA-001" },
          ],
        }),
      );

      expect(produtor.registros.map((registro) => registro.tipo)).toEqual([
        "SIF",
        "VIGILÂNCIA SANITÁRIA",
      ]);
    });

    it("Deve exigir tipoOutros quando o registro do produtor for Outro", async () => {
      await expect(
        service.create(
          buildInput({ registros: [{ tipo: "Outro", numero: "REG-OUTRO" }] }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });

      const produtor = await service.create(
        buildInput({
          registros: [
            { tipo: "Outro", tipoOutros: "SESA-PR", numero: "REG-OUTRO" },
          ],
        }),
      );
      expect(produtor.registros[0]).toMatchObject({
        tipo: "Outro",
        tipoOutros: "SESA-PR",
      });
    });

    it("Deve normalizar o CEP para 8 dígitos", async () => {
      const produtor = await service.create(
        buildInput({
          endereco: {
            cep: "84010-000",
            rua: "Rua das Flores",
            bairro: "Centro",
            cidade: "Ponta Grossa",
            estado: "PR",
          },
        }),
      );

      expect(produtor.endereco.cep).toBe("84010000");
    });

    it("Deve rejeitar CEP com quantidade de dígitos inválida", async () => {
      await expect(
        service.create(
          buildInput({
            endereco: {
              cep: "8401",
              rua: "Rua das Flores",
              bairro: "Centro",
              cidade: "Ponta Grossa",
              estado: "PR",
            },
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve exigir a resposta sobre exibir o endereço no site", async () => {
      await expect(
        service.create(
          buildInput({ exibirEndereco: undefined as unknown as boolean }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar telefone que não está em E.164", async () => {
      await expect(
        service.create(
          buildInput({
            contato: {
              telefone: "42999999999",
              email: "contato@fazenda.com",
            },
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar UF inválida no endereço", async () => {
      await expect(
        service.create(
          buildInput({
            endereco: {
              cep: "84010000",
              rua: "Rua das Flores",
              bairro: "Centro",
              cidade: "Ponta Grossa",
              estado: "XX" as "PR",
            },
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar cadastro sem fotos", async () => {
      await expect(
        service.create(buildInput({ fotos: [] })),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar cadastro sem logo", async () => {
      await expect(
        service.create(
          buildInput({
            logo: {
              url: "",
              contentType: "image/jpeg",
              nomeOriginal: "logo.jpg",
            },
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar cadastro sem história", async () => {
      await expect(
        service.create(buildInput({ historia: "   " })),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar redes sociais com tipo duplicado", async () => {
      await expect(
        service.create(
          buildInput({
            redesSociais: [
              { tipo: "INSTAGRAM", handle: "@um" },
              { tipo: "INSTAGRAM", handle: "@dois" },
            ],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar tipo de rede social inválido", async () => {
      await expect(
        service.create(
          buildInput({
            redesSociais: [
              { tipo: "TWITTER" as "INSTAGRAM", handle: "@fazenda" },
            ],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("Quando listar produtores", () => {
    it("Deve retornar produtores e filtrar por ativo", async () => {
      const primeiro = await service.create(buildInput());
      await service.create(
        buildInput({
          documento: { tipo: "CPF", numero: "12345678901" },
          registros: [{ tipo: "SIM", numero: "REG-002" }],
        }),
      );
      await service.remove(primeiro.id);

      const todos = await service.list();
      expect(todos).toHaveLength(2);

      const ativos = await service.list({ ativo: true });
      expect(ativos).toHaveLength(1);
      expect(ativos[0].ativo).toBe(true);
    });
  });

  describe("Quando listar o catálogo público", () => {
    it("Deve retornar perfil público com várias fotos", async () => {
      const fotos = [
        fotoPadrao,
        {
          url: "https://cdn.example.com/foto-2.jpg",
          contentType: "image/png",
          nomeOriginal: "foto-2.png",
        },
      ];
      const criado = await service.create(
        buildInput({
          fotos,
          redesSociais: [
            { tipo: "INSTAGRAM", handle: "@fazenda" },
            { tipo: "FACEBOOK", handle: "fazenda.oficial" },
          ],
          site: "https://fazenda.example.com",
        }),
      );
      await service.update(criado.id, { status: "APROVADO" });

      const catalogo = await service.listCatalog();

      expect(catalogo.produtores).toHaveLength(1);
      expect(catalogo.produtores[0]).toMatchObject({
        id: criado.id,
        nome: "Fazenda Campos Gerais",
        municipio: "Ponta Grossa",
        historia: "Produtor familiar dos Campos Gerais com tradição artesanal.",
        logo: logoPadrao,
        fotos,
        endereco: {
          bairro: "Centro",
          cidade: "Ponta Grossa",
          estado: "PR",
        },
        redesSociais: [
          { tipo: "INSTAGRAM", handle: "@fazenda" },
          { tipo: "FACEBOOK", handle: "fazenda.oficial" },
        ],
        site: "https://fazenda.example.com",
      });
      expect(catalogo.produtores[0]).not.toHaveProperty("documento");
      expect(catalogo.produtores[0]).not.toHaveProperty("contato");
    });
  });

  describe("Quando buscar produtor do catálogo por id", () => {
    it("Deve retornar o perfil público de produtor aprovado", async () => {
      const criado = await service.create(buildInput());
      await service.update(criado.id, { status: "APROVADO" });

      const catalogo = await service.getCatalogById(criado.id);
      expect(catalogo.nome).toBe("Fazenda Campos Gerais");
      expect(catalogo.fotos).toHaveLength(1);
    });

    it("Deve exibir o endereço completo quando o produtor autorizou", async () => {
      const criado = await service.create(buildInput({ exibirEndereco: true }));
      await service.update(criado.id, { status: "APROVADO" });

      const catalogo = await service.getCatalogById(criado.id);
      expect(catalogo.endereco).toEqual({
        cep: "84010000",
        rua: "Rua das Flores",
        bairro: "Centro",
        cidade: "Ponta Grossa",
        estado: "PR",
      });
    });

    it("Deve omitir o endereço quando o produtor não autorizou", async () => {
      const criado = await service.create(buildInput({ exibirEndereco: false }));
      await service.update(criado.id, { status: "APROVADO" });

      const catalogo = await service.getCatalogById(criado.id);
      expect(catalogo.endereco).toBeUndefined();
      expect(catalogo.municipio).toBe("Ponta Grossa");
    });

    it("Deve lançar not found quando o produtor não está aprovado", async () => {
      const criado = await service.create(buildInput());

      await expect(service.getCatalogById(criado.id)).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("Quando buscar produtor por id", () => {
    it("Deve retornar o produtor existente", async () => {
      const criado = await service.create(buildInput());
      const encontrado = await service.getById(criado.id);
      expect(encontrado.nomeEmpresa).toBe("Fazenda Campos Gerais");
    });

    it("Deve lançar not found quando o id não existe", async () => {
      await expect(service.getById("inexistente")).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("Quando atualizar um produtor", () => {
    it("Deve salvar, expor no catálogo e remover o banner do produtor", async () => {
      const banner = {
        url: "data:image/jpeg;base64,AAAA",
        contentType: "image/jpeg",
        nomeOriginal: "banner.jpg",
      };
      const criado = await service.create(buildInput());
      const comBanner = await service.update(criado.id, { banner });
      expect(comBanner.banner).toEqual(banner);
      expect(comBanner.camposAlterados).toContain("banner");

      await service.update(criado.id, { status: "APROVADO" });
      expect((await service.getCatalogById(criado.id)).banner).toEqual(banner);

      const semBanner = await service.update(criado.id, { banner: null });
      expect(semBanner.banner).toBeUndefined();
    });

    it("Deve separar uma alteração dos novos cadastros", async () => {
      const criado = await service.create(buildInput());
      const atualizado = await service.update(criado.id, {
        nomeEmpresa: "Fazenda Nova",
      });

      expect(atualizado.nomeEmpresa).toBe("Fazenda Nova");
      expect(atualizado.status).toBe("ALTERADO");
    });

    it("Deve aprovar o produtor via status APROVADO", async () => {
      const criado = await service.create(buildInput());
      const aprovado = await service.update(criado.id, {
        status: "APROVADO",
      });

      expect(aprovado.status).toBe("APROVADO");
      expect(aprovado.motivoRejeicao).toBeUndefined();
    });

    it("Deve rejeitar o produtor com motivo via status REJEITADO", async () => {
      const criado = await service.create(buildInput());
      const rejeitado = await service.update(criado.id, {
        status: "REJEITADO",
        motivoRejeicao: "Documentação incompleta",
      });

      expect(rejeitado.status).toBe("REJEITADO");
      expect(rejeitado.motivoRejeicao).toBe("Documentação incompleta");
    });

    it("Deve exigir motivo quando o status for REJEITADO", async () => {
      const criado = await service.create(buildInput());

      await expect(
        service.update(criado.id, { status: "REJEITADO" }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve impedir atualizar para documento já usado", async () => {
      const primeiro = await service.create(buildInput());
      await service.create(
        buildInput({
          documento: { tipo: "CPF", numero: "12345678901" },
          registros: [{ tipo: "SIM", numero: "REG-002" }],
        }),
      );

      await expect(
        service.update(primeiro.id, {
          documento: { tipo: "CPF", numero: "12345678901" },
        }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });
    it("Deve impedir atualizar para registro de outro produtor", async () => {
      const primeiro = await service.create(buildInput());
      await service.create(buildInput({
        documento: { tipo: "CPF", numero: "12345678901" },
        registros: [{ tipo: "SIM", numero: "REG-OUTRO" }],
      }));
      await expect(service.update(primeiro.id, {
        registros: [{ tipo: "SIM", numero: "REG-OUTRO" }],
      })).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe("Quando remover um produtor", () => {
    it("Deve marcar ativo como false", async () => {
      const criado = await service.create(buildInput());
      await service.remove(criado.id);

      const encontrado = await service.getById(criado.id);
      expect(encontrado.ativo).toBe(false);
    });

    it("Deve ser idempotente quando já estiver inativo", async () => {
      const criado = await service.create(buildInput());
      await service.remove(criado.id);
      await expect(service.remove(criado.id)).resolves.toBeUndefined();
    });
  });

  describe("Quando destacar um produtor", () => {
    it("Deve destacar produtor aprovado", async () => {
      const criado = await service.create(buildInput());
      await service.update(criado.id, { status: "APROVADO" });

      const destacado = await service.setDestaque(criado.id, true);
      expect(destacado.destaque).toBe(true);
    });

    it("Deve rejeitar destaque de produtor pendente", async () => {
      const criado = await service.create(buildInput());

      await expect(service.setDestaque(criado.id, true)).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    it("Deve limitar a 3 destaques", async () => {
      for (let index = 0; index < 3; index += 1) {
        const criado = await service.create(
          buildInput({
            documento: {
              tipo: "CPF",
              numero: `1234567890${index}`,
            },
            registros: [{ tipo: "SIM", numero: `REG-D-${index}` }],
          }),
        );
        await service.update(criado.id, { status: "APROVADO" });
        await service.setDestaque(criado.id, true);
      }

      const quarto = await service.create(
        buildInput({
          documento: { tipo: "CPF", numero: "12345678909" },
          registros: [{ tipo: "SIM", numero: "REG-D-3" }],
        }),
      );
      await service.update(quarto.id, { status: "APROVADO" });

      await expect(service.setDestaque(quarto.id, true)).rejects.toMatchObject({
        statusCode: 400,
      });
    });
  });
});
