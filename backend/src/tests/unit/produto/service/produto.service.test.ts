import { ProdutorService } from "../../../../domain/produtor/service/produtor.service";
import type { CadastrarProdutorInput } from "../../../../domain/produtor/entity/produtor.entity";
import { ProdutoService } from "../../../../domain/produto/service/produto.service";
import type { CadastrarProdutoInput } from "../../../../domain/produto/entity/produto.entity";
import { InMemoryProdutorRepository } from "../../../mocks/produtor.repository.mock";
import { InMemoryProdutoRepository } from "../../../mocks/produto.repository.mock";
import {
  JPEG_DATA_URL,
  JPEG_DATA_URL_2,
  PDF_DATA_URL,
  PNG_DATA_URL,
  WEBP_DATA_URL,
  dataUrlComTamanho,
} from "../../../mocks/arquivo.mock";
import { MAX_ARQUIVO_BYTES } from "../../../../domain/common/data-url";
import { MAX_DESTAQUES } from "../../../../domain/produto/entity/produto.constants";

const arquivoValido = {
  url: JPEG_DATA_URL,
  contentType: "image/jpeg",
  nomeOriginal: "foto.jpg",
};

function buildProdutorInput(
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
    logo: arquivoValido,
    fotos: [arquivoValido],
    ...overrides,
  };
}

function buildInput(
  produtorId: string,
  overrides: Partial<CadastrarProdutoInput> = {},
): CadastrarProdutoInput {
  return {
    produtorId,
    nome: "Mel Artesanal",
    descricaoBreve: "Produto artesanal dos Campos Gerais",
    descricao: "Mel puro de Campos Gerais",
    categoria: "MEL_E_DERIVADOS",
    unidadeMedida: "KG",
    registros: [{ tipo: "SELO ARTE", numero: "REG-PROD-001" }],
    fotosAvaliacao: [arquivoValido],
    fotosDivulgacao: [arquivoValido],
    premiacoes: [],
    valorCentavos: 3500,
    ...overrides,
  };
}

async function seedProdutorAprovado(
  produtorRepository: InMemoryProdutorRepository,
  produtorService: ProdutorService,
): Promise<string> {
  const produtor = await produtorService.create(buildProdutorInput());
  const aprovado = await produtorService.update(produtor.id, {
    status: "APROVADO",
  });
  return aprovado.id;
}

describe("Quando usar o ProdutoService", () => {
  let produtorRepository: InMemoryProdutorRepository;
  let produtoRepository: InMemoryProdutoRepository;
  let produtorService: ProdutorService;
  let service: ProdutoService;
  let produtorAprovadoId: string;

  beforeEach(async () => {
    produtorRepository = new InMemoryProdutorRepository();
    produtoRepository = new InMemoryProdutoRepository(produtorRepository);
    produtorService = new ProdutorService({
      readRepository: produtorRepository,
      writeRepository: produtorRepository,
      produtoWriteRepository: produtoRepository,
    });
    service = new ProdutoService({
      readRepository: produtoRepository,
      writeRepository: produtoRepository,
      produtorReadRepository: produtorRepository,
    });
    produtorAprovadoId = await seedProdutorAprovado(
      produtorRepository,
      produtorService,
    );
  });


  it("Deve ocultar produtos públicos enquanto o perfil do produtor aguarda reaprovação", async () => {
    const product = await service.create(buildInput(produtorAprovadoId));
    await service.update(product.id, { status: "APROVADO" });
    await produtorService.update(produtorAprovadoId, { historia: "História atualizada" });
    expect((await service.listCatalog()).produtos).toHaveLength(0);
    await expect(service.getCatalogById(product.id)).rejects.toMatchObject({ statusCode: 404 });
    await produtorService.update(produtorAprovadoId, { status: "APROVADO" });
    expect((await service.listCatalog()).produtos).toHaveLength(1);
  });
  describe("Quando cadastrar um produto", () => {
    it.each([
      { caso: "URL http", arquivo: { ...arquivoValido, url: "https://example.com/foto.jpg" } },
      { caso: "URL javascript", arquivo: { ...arquivoValido, url: "javascript:alert(1)" } },
      { caso: "tipo do data URL diferente do declarado", arquivo: { ...arquivoValido, url: PNG_DATA_URL } },
      { caso: "conteúdo que não é JPEG", arquivo: { ...arquivoValido, url: `data:image/jpeg;base64,${Buffer.from("texto").toString("base64")}` } },
      { caso: "arquivo acima do limite", arquivo: { ...arquivoValido, url: dataUrlComTamanho(MAX_ARQUIVO_BYTES + 1) } },
      { caso: "PDF como foto", arquivo: { url: PDF_DATA_URL, contentType: "application/pdf", nomeOriginal: "foto.pdf" } },
    ])("Deve rejeitar foto inválida: $caso", async ({ arquivo }) => {
      await expect(
        service.create(buildInput(produtorAprovadoId, { fotosDivulgacao: [arquivo] })),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve aceitar fotos PNG e WebP e comprovante em PDF", async () => {
      const produto = await service.create(
        buildInput(produtorAprovadoId, {
          fotosDivulgacao: [
            { url: PNG_DATA_URL, contentType: "image/png", nomeOriginal: "foto.png" },
            { url: WEBP_DATA_URL, contentType: "image/webp", nomeOriginal: "foto.webp" },
          ],
          premiacoes: [
            {
              nome: "Prêmio",
              descricao: "Melhor produto",
              ano: 2024,
              comprovante: { url: PDF_DATA_URL, contentType: "application/pdf", nomeOriginal: "premio.pdf" },
            },
          ],
        }),
      );

      expect(produto.fotosDivulgacao).toHaveLength(2);
      expect(produto.premiacoes[0]?.comprovante.contentType).toBe("application/pdf");
    });

    it("Deve criar o produto com status PENDENTE e ativo true", async () => {
      const produto = await service.create(buildInput(produtorAprovadoId));

      expect(produto).toMatchObject({
        nome: "Mel Artesanal",
        status: "PENDENTE",
        ativo: true,
        valorCentavos: 3500,
        categoria: "MEL_E_DERIVADOS",
      });
      expect(produto.id).toEqual(expect.any(String));
    });

    it("Deve rejeitar quando o produtor não existe", async () => {
      await expect(
        service.create(buildInput("inexistente")),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("Deve rejeitar quando o produtor não está aprovado", async () => {
      const pendente = await produtorService.create(
        buildProdutorInput({
          documento: { tipo: "CPF", numero: "12345678901" },
          registros: [{ tipo: "SIM", numero: "REG-002" }],
        }),
      );

      await expect(
        service.create(buildInput(pendente.id)),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar valorCentavos negativo", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, { valorCentavos: -100 }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar fotosAvaliacao vazias", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, { fotosAvaliacao: [] }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar fotosDivulgacao vazias", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, { fotosDivulgacao: [] }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve aceitar produto sem registros", async () => {
      const produto = await service.create(
        buildInput(produtorAprovadoId, { registros: [] }),
      );

      expect(produto.registros).toEqual([]);
      expect(produto.status).toBe("PENDENTE");
    });

    it("Deve rejeitar registro com número vazio", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, {
            registros: [{ tipo: "SELO ARTE", numero: "   " }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar mais de 5 registros", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, {
            registros: Array.from({ length: 6 }, (_, indice) => ({
              tipo: "SELO ARTE" as const,
              numero: `REG-EXCESSO-${indice}`,
            })),
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve exigir tipoOutros quando o tipo for Outro", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, {
            registros: [{ tipo: "Outro", numero: "REG-OUTRO" }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve lançar conflito quando o número de registro já é de outro produtor", async () => {
      await service.create(buildInput(produtorAprovadoId));

      const outroProdutor = await produtorService.create(
        buildProdutorInput({
          documento: { tipo: "CNPJ", numero: "98765432000155" },
          registros: [{ tipo: "SIM", numero: "REG-OUTRO-PRODUTOR" }],
        }),
      );
      await produtorService.update(outroProdutor.id, { status: "APROVADO" });

      await expect(
        service.create(
          buildInput(outroProdutor.id, {
            registros: [{ tipo: "MAPA", numero: "REG-PROD-001" }],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("Deve permitir o mesmo número de registro em produtos do mesmo produtor", async () => {
      await service.create(buildInput(produtorAprovadoId));

      const segundo = await service.create(
        buildInput(produtorAprovadoId, { nome: "Mel Silvestre" }),
      );

      expect(segundo.registros[0].numero).toBe("REG-PROD-001");
    });

    it("Deve exigir descrição breve", async () => {
      await expect(
        service.create(buildInput(produtorAprovadoId, { descricaoBreve: "  " })),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve rejeitar descrição breve acima do limite", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, { descricaoBreve: "a".repeat(201) }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve aceitar premiacoes vazio", async () => {
      const produto = await service.create(
        buildInput(produtorAprovadoId, { premiacoes: [] }),
      );

      expect(produto.premiacoes).toEqual([]);
    });

    it("Deve rejeitar premiação com ano inválido", async () => {
      await expect(
        service.create(
          buildInput(produtorAprovadoId, {
            premiacoes: [
              {
                nome: "Prêmio",
                descricao: "Melhor mel",
                ano: 3000,
                comprovante: arquivoValido,
              },
            ],
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("Quando listar o catálogo público", () => {
    it("Deve retornar apenas produtos publicáveis com dados do produtor", async () => {
      const produto = await service.create(buildInput(produtorAprovadoId));
      await service.update(produto.id, { status: "APROVADO" });
      await service.create(
        buildInput(produtorAprovadoId, {
          nome: "Queijo pendente",
          categoria: "QUEIJOS_E_LACTEOS",
          registros: [{ tipo: "MAPA", numero: "REG-PROD-002" }],
        }),
      );

      const catalogo = await service.listCatalog({
        busca: "Mel",
        categoria: "MEL_E_DERIVADOS",
      });

      expect(catalogo.produtos).toHaveLength(1);
      expect(catalogo.produtos[0]).toMatchObject({
        nome: "Mel Artesanal",
        produtor: {
          nome: "Fazenda Campos Gerais",
          municipio: "Ponta Grossa",
          telefone: "+5542999999999",
        },
      });
      expect(catalogo.categorias).toContain("MEL_E_DERIVADOS");
      expect(catalogo.municipios).toEqual(["Ponta Grossa"]);
      expect(catalogo.pageSize).toBe(12);
      expect(catalogo.hasNext).toBe(false);
    });

    it("Deve retornar apenas produtos premiados quando filtrar por premiado", async () => {
      const comum = await service.create(buildInput(produtorAprovadoId));
      await service.update(comum.id, { status: "APROVADO" });
      const premiado = await service.create(
        buildInput(produtorAprovadoId, {
          nome: "Mel Premiado",
          registros: [{ tipo: "MAPA", numero: "REG-PREMIADO-001" }],
          premiacoes: [
            {
              nome: "Prêmio Campos Gerais",
              descricao: "Melhor mel artesanal da região",
              ano: 2024,
              comprovante: arquivoValido,
            },
          ],
        }),
      );
      await service.update(premiado.id, { status: "APROVADO" });

      const filtrado = await service.listCatalog({ premiado: true });
      const todos = await service.listCatalog({});

      expect(filtrado.produtos.map((produto) => produto.nome)).toEqual([
        "Mel Premiado",
      ]);
      expect(filtrado.produtos[0]?.premiado).toBe(true);
      expect(todos.produtos).toHaveLength(2);
    });

    it("Deve descartar item cujo produtor não está ativo e aprovado mesmo que o repositório o devolva", async () => {
      const produto = await service.create(buildInput(produtorAprovadoId));
      await service.update(produto.id, { status: "APROVADO" });
      const pagina = await produtoRepository.listCatalogCursor({ pageSize: 12 });
      jest.spyOn(produtoRepository, "listCatalogCursor").mockResolvedValue({
        items: pagina.items.map((item) => ({
          ...item,
          produtor: { ...item.produtor, ativo: false },
        })),
        nextLastItemId: null,
      });

      expect((await service.listCatalog()).produtos).toEqual([]);
    });

    it("Deve reaproveitar a lista de municípios entre páginas por alguns minutos", async () => {
      const listMunicipios = jest.spyOn(
        produtorRepository,
        "listMunicipiosAprovados",
      );
      const agora = jest.spyOn(Date, "now").mockReturnValue(1_000_000);

      try {
        const primeira = await service.listCatalog();
        const segunda = await service.listCatalog({
          lastItemId: "64b7f0c2a1b2c3d4e5f60718",
        });

        expect(primeira.municipios).toEqual(["Ponta Grossa"]);
        expect(segunda.municipios).toEqual(["Ponta Grossa"]);
        expect(listMunicipios).toHaveBeenCalledTimes(1);

        agora.mockReturnValue(1_000_000 + 5 * 60 * 1000 + 1);
        await service.listCatalog();

        expect(listMunicipios).toHaveBeenCalledTimes(2);
      } finally {
        agora.mockRestore();
      }
    });

    it("Deve consultar os municípios uma única vez em requisições simultâneas", async () => {
      const listMunicipios = jest.spyOn(
        produtorRepository,
        "listMunicipiosAprovados",
      );

      const [primeira, segunda] = await Promise.all([
        service.listCatalog(),
        service.listCatalog(),
      ]);

      expect(primeira.municipios).toEqual(["Ponta Grossa"]);
      expect(segunda.municipios).toEqual(["Ponta Grossa"]);
      expect(listMunicipios).toHaveBeenCalledTimes(1);
    });

    it("Deve consultar os municípios de novo depois de uma falha", async () => {
      const listMunicipios = jest
        .spyOn(produtorRepository, "listMunicipiosAprovados")
        .mockRejectedValueOnce(new Error("falha no banco"));

      await expect(service.listCatalog()).rejects.toThrow("falha no banco");
      const catalogo = await service.listCatalog();

      expect(catalogo.municipios).toEqual(["Ponta Grossa"]);
      expect(listMunicipios).toHaveBeenCalledTimes(2);
    });
  });

  describe("Quando obter o resumo do catálogo público", () => {
    async function seedProdutorAprovadoEm(
      cidade: string,
      sufixo: string,
    ): Promise<string> {
      const produtor = await produtorService.create(
        buildProdutorInput({
          nomeEmpresa: `Produtor ${sufixo}`,
          documento: { tipo: "CNPJ", numero: `987654320001${sufixo}` },
          registros: [{ tipo: "SIM", numero: `REG-${sufixo}` }],
          endereco: { ...buildProdutorInput().endereco, cidade },
        }),
      );
      const aprovado = await produtorService.update(produtor.id, {
        status: "APROVADO",
      });
      return aprovado.id;
    }

    async function seedProdutoAprovado(
      produtorId: string,
      numeroRegistro: string,
      overrides: Partial<CadastrarProdutoInput> = {},
    ): Promise<void> {
      const produto = await service.create(
        buildInput(produtorId, {
          registros: [{ tipo: "SELO ARTE", numero: numeroRegistro }],
          ...overrides,
        }),
      );
      await service.update(produto.id, { status: "APROVADO" });
    }

    it("Deve contar apenas produtos visíveis e ignorar os de produtor inativo", async () => {
      const castroId = await seedProdutorAprovadoEm("Castro", "01");
      const inativoId = await seedProdutorAprovadoEm("Carambeí", "02");

      await seedProdutoAprovado(produtorAprovadoId, "RES-001");
      await seedProdutoAprovado(produtorAprovadoId, "RES-002");
      await seedProdutoAprovado(produtorAprovadoId, "RES-003", {
        categoria: "QUEIJOS_E_LACTEOS",
      });
      await seedProdutoAprovado(castroId, "RES-004", {
        categoria: "MEL_E_DERIVADOS",
      });
      await seedProdutoAprovado(castroId, "RES-005", {
        categoria: "PANIFICADOS",
      });
      await seedProdutoAprovado(inativoId, "RES-006", {
        categoria: "EMBUTIDOS_E_DEFUMADOS",
      });
      await service.create(
        buildInput(produtorAprovadoId, {
          categoria: "CONSERVAS",
          registros: [{ tipo: "SELO ARTE", numero: "RES-007" }],
        }),
      );
      await produtorRepository.update(inativoId, { ativo: false });

      const resumo = await service.getCatalogResumo();

      expect(resumo).toEqual({
        produtos: 5,
        produtores: 2,
        municipios: 2,
        categorias: ["MEL_E_DERIVADOS", "PANIFICADOS", "QUEIJOS_E_LACTEOS"],
      });
    });

    it("Deve retornar zeros quando o catálogo estiver vazio", async () => {
      expect(await service.getCatalogResumo()).toEqual({
        produtos: 0,
        produtores: 0,
        municipios: 0,
        categorias: [],
      });
    });

    it("Deve reaproveitar o resumo por alguns minutos", async () => {
      const getResumo = jest.spyOn(produtoRepository, "getCatalogResumo");
      const agora = jest.spyOn(Date, "now").mockReturnValue(1_000_000);

      try {
        await service.getCatalogResumo();
        await seedProdutoAprovado(produtorAprovadoId, "RES-010");
        const emCache = await service.getCatalogResumo();

        expect(emCache.produtos).toBe(0);
        expect(getResumo).toHaveBeenCalledTimes(1);

        agora.mockReturnValue(1_000_000 + 5 * 60 * 1000 + 1);
        const atualizado = await service.getCatalogResumo();

        expect(atualizado.produtos).toBe(1);
        expect(getResumo).toHaveBeenCalledTimes(2);
      } finally {
        agora.mockRestore();
      }
    });

    it("Deve consultar o resumo uma única vez em requisições simultâneas", async () => {
      const getResumo = jest.spyOn(produtoRepository, "getCatalogResumo");

      await Promise.all([service.getCatalogResumo(), service.getCatalogResumo()]);

      expect(getResumo).toHaveBeenCalledTimes(1);
    });

    it("Deve consultar o resumo de novo depois de uma falha", async () => {
      const getResumo = jest
        .spyOn(produtoRepository, "getCatalogResumo")
        .mockRejectedValueOnce(new Error("falha no banco"));

      await expect(service.getCatalogResumo()).rejects.toThrow("falha no banco");
      expect((await service.getCatalogResumo()).produtos).toBe(0);
      expect(getResumo).toHaveBeenCalledTimes(2);
    });
  });

  describe("Quando buscar o detalhe do catálogo público", () => {
    it("Deve retornar fotos, registros, SIM, logo do produtor e premiações sem comprovante", async () => {
      const produto = await service.create(
        buildInput(produtorAprovadoId, {
          registros: [
            { tipo: "MAPA", numero: "REG-MAPA-001" },
            { tipo: "SIF", numero: "REG-SIF-001" },
          ],
          fotosDivulgacao: [
            arquivoValido,
            {
              url: JPEG_DATA_URL_2,
              contentType: "image/jpeg",
              nomeOriginal: "foto-2.jpg",
            },
          ],
          premiacoes: [
            {
              nome: "Prêmio Campos Gerais",
              descricao: "Melhor mel artesanal da região",
              ano: 2024,
              comprovante: arquivoValido,
            },
          ],
        }),
      );
      await service.update(produto.id, { status: "APROVADO" });

      const detalhe = await service.getCatalogById(produto.id);

      expect(detalhe.fotosDivulgacao).toHaveLength(2);
      expect(detalhe.registros).toEqual([
        { tipo: "MAPA" },
        { tipo: "SIF" },
      ]);
      expect(detalhe.premiacoes).toEqual([
        {
          nome: "Prêmio Campos Gerais",
          descricao: "Melhor mel artesanal da região",
          ano: 2024,
        },
      ]);
      expect(detalhe.premiacoes[0]).not.toHaveProperty("comprovante");
      expect(detalhe.premiado).toBe(true);
      expect(detalhe.produtor).toMatchObject({
        nome: "Fazenda Campos Gerais",
        municipio: "Ponta Grossa",
        temRegistroSim: true,
        logo: arquivoValido,
      });
    });
  });

  describe("Quando listar produtos similares no catálogo público", () => {
    async function seedOutroProdutor(indice: number): Promise<string> {
      const produtor = await produtorService.create(
        buildProdutorInput({
          nomeEmpresa: `Fazenda Similar ${indice}`,
          documento: { tipo: "CNPJ", numero: `1111111100010${indice}` },
          registros: [{ tipo: "SIM", numero: `REG-SIMILAR-${indice}` }],
          contato: {
            telefone: `+554298888000${indice}`,
            email: `similar${indice}@fazenda.com`,
          },
        }),
      );
      await produtorService.update(produtor.id, { status: "APROVADO" });
      return produtor.id;
    }

    async function seedProdutoAprovado(
      produtorId: string,
      nome: string,
      overrides: Partial<CadastrarProdutoInput> = {},
    ) {
      const produto = await service.create(
        buildInput(produtorId, {
          nome,
          registros: [{ tipo: "SELO ARTE", numero: `REG-${nome}` }],
          ...overrides,
        }),
      );
      await service.update(produto.id, { status: "APROVADO" });
      return produto;
    }

    it("Deve retornar até 3 produtos da mesma categoria, de outros produtores e um por produtor", async () => {
      const atual = await seedProdutoAprovado(produtorAprovadoId, "ATUAL");
      await seedProdutoAprovado(produtorAprovadoId, "MESMO-PRODUTOR");

      const outrosProdutores = [];
      for (let indice = 1; indice <= 4; indice += 1) {
        const produtorId = await seedOutroProdutor(indice);
        outrosProdutores.push(produtorId);
        await seedProdutoAprovado(produtorId, `OUTRO-${indice}-A`);
        await seedProdutoAprovado(produtorId, `OUTRO-${indice}-B`);
      }
      await seedProdutoAprovado(outrosProdutores[0], "OUTRA-CATEGORIA", {
        categoria: "QUEIJOS_E_LACTEOS",
      });

      const { produtos } = await service.listSimilares({ produtoId: atual.id });

      expect(produtos).toHaveLength(3);
      expect(
        produtos.every(
          (produto) =>
            produto.categoria === "MEL_E_DERIVADOS" &&
            produto.produtor.id !== produtorAprovadoId,
        ),
      ).toBe(true);
      expect(new Set(produtos.map((produto) => produto.produtor.id)).size).toBe(3);
    });

    it("Deve retornar menos de 3 quando não houver produtores suficientes", async () => {
      const atual = await seedProdutoAprovado(produtorAprovadoId, "ATUAL");
      const outroId = await seedOutroProdutor(1);
      await seedProdutoAprovado(outroId, "OUTRO-A");
      await seedProdutoAprovado(outroId, "OUTRO-B");

      const { produtos } = await service.listSimilares({ produtoId: atual.id });

      expect(produtos).toHaveLength(1);
      expect(produtos[0]?.produtor.id).toBe(outroId);
    });

    it("Deve lançar não encontrado quando o produto não existe", async () => {
      await expect(
        service.listSimilares({ produtoId: "inexistente" }),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("Deve lançar não encontrado quando o produto não está no catálogo público", async () => {
      const pendente = await service.create(buildInput(produtorAprovadoId));
      const aprovado = await seedProdutoAprovado(produtorAprovadoId, "APROVADO");
      await produtorService.update(produtorAprovadoId, {
        status: "REJEITADO",
        motivoRejeicao: "Documentação vencida",
      });

      await expect(
        service.listSimilares({ produtoId: pendente.id }),
      ).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        service.listSimilares({ produtoId: aprovado.id }),
      ).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe("Quando listar produtos do produtor no catálogo público", () => {
    it("Deve retornar apenas produtos aprovados do produtor, excluir o id informado e paginar de 3", async () => {
      const outrosProdutor = await produtorService.create(
        buildProdutorInput({
          nomeEmpresa: "Outra Fazenda",
          documento: { tipo: "CNPJ", numero: "98765432000188" },
          registros: [{ tipo: "SIM", numero: "REG-OUTRO-001" }],
          contato: {
            telefone: "+5542888888888",
            email: "outra@fazenda.com",
          },
        }),
      );
      await produtorService.update(outrosProdutor.id, { status: "APROVADO" });

      const produtosDoProdutor = [];
      for (let index = 1; index <= 5; index += 1) {
        const produto = await service.create(
          buildInput(produtorAprovadoId, {
            nome: `Produto ${index}`,
            registros: [{ tipo: "SELO ARTE", numero: `REG-DO-PROD-${index}` }],
          }),
        );
        await service.update(produto.id, { status: "APROVADO" });
        produtosDoProdutor.push(produto);
      }

      const pendente = await service.create(
        buildInput(produtorAprovadoId, {
          nome: "Produto Pendente",
          registros: [{ tipo: "SELO ARTE", numero: "REG-DO-PROD-PENDENTE" }],
        }),
      );

      const deOutro = await service.create(
        buildInput(outrosProdutor.id, {
          nome: "Produto de Outro",
          registros: [{ tipo: "SELO ARTE", numero: "REG-OUTRO-PROD-001" }],
        }),
      );
      await service.update(deOutro.id, { status: "APROVADO" });

      const excludeId = produtosDoProdutor[0].id;
      const pagina = await service.listDoProdutor({
        produtorId: produtorAprovadoId,
        excludeId,
        pageSize: 3,
      });

      expect(pagina.pageSize).toBe(3);
      expect(pagina.produtos).toHaveLength(3);
      expect(pagina.hasNext).toBe(true);
      expect(
        pagina.produtos.every(
          (produto) =>
            produto.produtor.id === produtorAprovadoId &&
            produto.id !== excludeId &&
            produto.id !== pendente.id,
        ),
      ).toBe(true);
      expect(
        pagina.produtos.some((produto) => produto.id === deOutro.id),
      ).toBe(false);
    });
  });

  describe("Quando listar produtos", () => {
    it("Deve filtrar por produtorId e categoria", async () => {
      await service.create(buildInput(produtorAprovadoId));
      await service.create(
        buildInput(produtorAprovadoId, {
          nome: "Queijo Artesanal",
          categoria: "QUEIJOS_E_LACTEOS",
          registros: [{ tipo: "MAPA", numero: "REG-PROD-002" }],
        }),
      );

      const porProdutor = await service.list({ produtorId: produtorAprovadoId });
      expect(porProdutor).toHaveLength(2);

      const porCategoria = await service.list({ categoria: "MEL_E_DERIVADOS" });
      expect(porCategoria).toHaveLength(1);
      expect(porCategoria[0].categoria).toBe("MEL_E_DERIVADOS");
    });
  });

  describe("Quando buscar produto por id", () => {
    it("Deve retornar o produto existente", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      const encontrado = await service.getById(criado.id);
      expect(encontrado.nome).toBe("Mel Artesanal");
    });

    it("Deve lançar not found quando o id não existe", async () => {
      await expect(service.getById("inexistente")).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("Quando atualizar um produto", () => {
    it("Deve acumular alterações e manter o produto na fila própria", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      await service.update(criado.id, { nome: "Nome revisado" });
      const alterado = await service.update(criado.id, { valorCentavos: 9900 });
      expect(alterado).toMatchObject({ status: "ALTERADO", ativo: false });
      expect(alterado.camposAlterados).toEqual(["nome", "valorCentavos"]);
      expect(await service.list({ status: "PENDENTE" })).toHaveLength(0);
      expect(await service.list({ status: "ALTERADO" })).toHaveLength(1);
    });

    it("Deve permitir remover todos os registros do produto", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      const atualizado = await service.update(criado.id, { registros: [] });
      expect(atualizado.registros).toEqual([]);
    });

    it.each([
      { nome: "Novo nome" },
      { descricaoBreve: "Nova descrição breve" },
      { descricao: "Nova descrição completa do produto" },
      { valorCentavos: 9900 },
      { fotosDivulgacao: [{ ...arquivoValido, url: JPEG_DATA_URL_2 }] },
      { fotosAvaliacao: [{ ...arquivoValido, url: JPEG_DATA_URL_2 }] },
    ])("Deve retirar do catálogo e registrar alteração: %j", async (input) => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      await service.setDestaque(criado.id, true);
      const atualizado = await service.update(criado.id, { ...input, autorId: "conta-1" });
      expect(atualizado).toMatchObject({ status: "ALTERADO", ativo: false, destaque: false, origemPendencia: "ALTERACAO", alteradoPor: "conta-1" });
      expect(atualizado.camposAlterados).toEqual(Object.keys(input));
      expect((await service.listCatalog()).produtos).toHaveLength(0);
      expect((await service.listDestaques()).produtos).toHaveLength(0);
      await expect(service.getCatalogById(criado.id)).rejects.toMatchObject({ statusCode: 404 });
      const aprovado = await service.update(criado.id, { status: "APROVADO", revisao: atualizado.revisao });
      expect(aprovado).toMatchObject({ ativo: true, status: "APROVADO", destaque: false });
    });
    describe("Quando alterar premiações", () => {
      const premiacaoValida = {
        nome: "Prêmio Regional",
        descricao: "Melhor mel da região",
        ano: 2024,
        comprovante: { url: PDF_DATA_URL, contentType: "application/pdf", nomeOriginal: "premio.pdf" },
      };

      it("Deve marcar o produto como alterado ao adicionar premiação", async () => {
        const criado = await service.create(buildInput(produtorAprovadoId));
        await service.update(criado.id, { status: "APROVADO" });
        const atualizado = await service.update(criado.id, { premiacoes: [premiacaoValida], autorId: "conta-1" });
        expect(atualizado).toMatchObject({ status: "ALTERADO", ativo: false, origemPendencia: "ALTERACAO" });
        expect(atualizado.camposAlterados).toContain("premiacoes");
        expect(atualizado.premiacoes).toEqual([premiacaoValida]);
      });

      it("Deve marcar o produto como alterado ao remover todas as premiações", async () => {
        const criado = await service.create(buildInput(produtorAprovadoId, { premiacoes: [premiacaoValida] }));
        await service.update(criado.id, { status: "APROVADO" });
        const atualizado = await service.update(criado.id, { premiacoes: [] });
        expect(atualizado).toMatchObject({ status: "ALTERADO", ativo: false, premiacoes: [] });
        expect(atualizado.camposAlterados).toContain("premiacoes");
      });

      it("Deve manter aprovação ao reenviar as mesmas premiações", async () => {
        const criado = await service.create(buildInput(produtorAprovadoId, { premiacoes: [premiacaoValida] }));
        await service.update(criado.id, { status: "APROVADO" });
        const atualizado = await service.update(criado.id, {
          premiacoes: JSON.parse(JSON.stringify(criado.premiacoes)),
        });
        expect(atualizado).toMatchObject({ status: "APROVADO", ativo: true });
        expect(atualizado.camposAlterados ?? []).not.toContain("premiacoes");
      });

      it("Deve rejeitar mais de 5 premiações", async () => {
        const criado = await service.create(buildInput(produtorAprovadoId));
        await expect(
          service.update(criado.id, { premiacoes: Array.from({ length: 6 }, () => premiacaoValida) }),
        ).rejects.toMatchObject({ statusCode: 400 });
        await expect(
          service.create(buildInput(produtorAprovadoId, { premiacoes: Array.from({ length: 6 }, () => premiacaoValida) })),
        ).rejects.toMatchObject({ statusCode: 400 });
      });

      it.each([
        { url: "data:application/pdf;base64,AAAA", contentType: "application/pdf", nomeOriginal: "x.pdf" },
        { url: "data:text/plain;base64,QUJD", contentType: "text/plain", nomeOriginal: "x.txt" },
      ])("Deve rejeitar premiação nova com comprovante inválido: $contentType", async (comprovante) => {
        const criado = await service.create(buildInput(produtorAprovadoId));
        await expect(
          service.update(criado.id, { premiacoes: [{ ...premiacaoValida, comprovante }] }),
        ).rejects.toMatchObject({ statusCode: 400 });
      });
    });
    it("Deve manter aprovação quando não há mudança efetiva", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      const aprovado = await service.update(criado.id, { status: "APROVADO" });
      const atualizado = await service.update(criado.id, { nome: `  ${criado.nome}  `, valorCentavos: criado.valorCentavos, fotosDivulgacao: criado.fotosDivulgacao, descricao: `  ${criado.descricao}  `, descricaoBreve: `  ${criado.descricaoBreve}  ` });
      expect(atualizado.status).toBe("APROVADO");
      expect(atualizado.ativo).toBe(true);
      await expect(service.update(criado.id, { status: "APROVADO", revisao: aprovado.revisao })).rejects.toMatchObject({ statusCode: 409 });
    });
    it.each([{ descricaoBreve: "   " }, { descricaoBreve: "a".repeat(201) }, { descricao: "  " }])("Deve rejeitar descrição inválida sem alterar o produto: %j", async (input) => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      await expect(service.update(criado.id, input)).rejects.toMatchObject({ statusCode: 400 });
      expect(await service.getById(criado.id)).toMatchObject({ status: "APROVADO", ativo: true, descricao: criado.descricao, descricaoBreve: criado.descricaoBreve });
    });
    it("Deve impedir edição e aprovação na mesma operação", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await expect(service.update(criado.id, { nome: "Novo nome", status: "APROVADO" })).rejects.toMatchObject({ statusCode: 400 });
    });
    it("Deve permitir correção de rejeitado com nova pendência e remover motivo", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "REJEITADO", motivoRejeicao: "Corrigir preço" });
      const atualizado = await service.update(criado.id, { valorCentavos: 4000 });
      expect(atualizado).toMatchObject({ status: "ALTERADO", ativo: false });
      expect(atualizado.motivoRejeicao).toBeUndefined();
    });

    it("Deve mover para ALTERADO quando estava APROVADO", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });

      const atualizado = await service.update(criado.id, {
        nome: "Mel Premium",
      });

      expect(atualizado.nome).toBe("Mel Premium");
      expect(atualizado.status).toBe("ALTERADO");
    });

    it("Deve rejeitar body vazio", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));

      await expect(service.update(criado.id, {})).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    it("Deve aprovar produto via status APROVADO", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      const aprovado = await service.update(criado.id, {
        status: "APROVADO",
      });

      expect(aprovado.status).toBe("APROVADO");
      expect(aprovado.motivoRejeicao).toBeUndefined();
    });

    it("Deve rejeitar produto com motivo via status REJEITADO", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      const rejeitado = await service.update(criado.id, {
        status: "REJEITADO",
        motivoRejeicao: "Documentação incompleta",
      });

      expect(rejeitado.status).toBe("REJEITADO");
      expect(rejeitado.motivoRejeicao).toBe("Documentação incompleta");
    });

    it("Deve exigir motivo quando o status for REJEITADO", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));

      await expect(
        service.update(criado.id, { status: "REJEITADO" }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve impedir motivoRejeicao sem status REJEITADO", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));

      await expect(
        service.update(criado.id, { motivoRejeicao: "Motivo inválido" }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve remover as observações quando enviadas vazias", async () => {
      const criado = await service.create(
        buildInput(produtorAprovadoId, { observacoes: "Texto interno" }),
      );

      const atualizado = await service.update(criado.id, { observacoes: "  " });

      expect(atualizado).not.toHaveProperty("observacoes");
      expect(await service.getById(criado.id)).not.toHaveProperty("observacoes");
    });

    it("Deve limpar a origem da pendência e os campos alterados ao aprovar", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      const alterado = await service.update(criado.id, { nome: "Mel Premium" });
      expect(alterado).toMatchObject({ origemPendencia: "ALTERACAO", camposAlterados: ["nome"] });

      const aprovado = await service.update(criado.id, {
        status: "APROVADO",
        revisao: alterado.revisao,
      });

      expect(aprovado.origemPendencia).toBeUndefined();
      expect(aprovado.camposAlterados).toEqual([]);
      expect(aprovado.alteradoPor).toBe(alterado.alteradoPor);
    });

    it("Deve aceitar reenviar arquivo já salvo e validar arquivo novo", async () => {
      const legado = { ...arquivoValido, url: "https://cdn.example.com/legado.jpg" };
      const criado = await produtoRepository.create({
        ...buildInput(produtorAprovadoId, { fotosDivulgacao: [legado] }),
        ativo: true,
        status: "PENDENTE",
        destaque: false,
      });

      const mantido = await service.update(criado.id, {
        fotosDivulgacao: [legado],
        nome: "Mel Atualizado",
      });
      expect(mantido.fotosDivulgacao).toEqual([legado]);

      await expect(
        service.update(criado.id, {
          fotosDivulgacao: [{ ...legado, url: "https://cdn.example.com/nova.jpg" }],
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve validar arquivo já salvo reenviado com outro tipo de conteúdo", async () => {
      const comprovante = {
        url: PDF_DATA_URL,
        contentType: "application/pdf",
        nomeOriginal: "premio.pdf",
      };
      const criado = await service.create(
        buildInput(produtorAprovadoId, {
          premiacoes: [
            { nome: "Prêmio", descricao: "Melhor produto", ano: 2024, comprovante },
          ],
        }),
      );

      await expect(
        service.update(criado.id, {
          fotosAvaliacao: [{ ...comprovante, contentType: "image/jpeg" }],
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("Quando remover um produto", () => {
    it("Deve marcar ativo como false", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.remove(criado.id);

      const encontrado = await service.getById(criado.id);
      expect(encontrado.ativo).toBe(false);
    });

    it("Deve ser idempotente quando já estiver inativo", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.remove(criado.id);
      await expect(service.remove(criado.id)).resolves.toBeUndefined();
    });
  });

  describe("Quando destacar um produto", () => {
    it("Deve destacar produto aprovado", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });

      const destacado = await service.setDestaque(criado.id, true);
      expect(destacado.destaque).toBe(true);
    });

    it("Deve rejeitar destaque de produto pendente", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));

      await expect(service.setDestaque(criado.id, true)).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    it("Deve rejeitar destaque de produto cujo produtor não está no catálogo", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      await produtorRepository.update(produtorAprovadoId, { ativo: false });

      await expect(service.setDestaque(criado.id, true)).rejects.toMatchObject({
        statusCode: 400,
      });
      await expect(service.setDestaque(criado.id, false)).resolves.toMatchObject({
        destaque: false,
      });
    });

    it("Deve desfazer o destaque quando a recontagem passa do limite", async () => {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      jest
        .spyOn(produtoRepository, "countDestaques")
        .mockResolvedValueOnce(MAX_DESTAQUES - 1)
        .mockResolvedValueOnce(MAX_DESTAQUES + 1);

      await expect(service.setDestaque(criado.id, true)).rejects.toMatchObject({
        statusCode: 400,
        message: `Limite de ${MAX_DESTAQUES} destaques atingido — remova um destaque antes`,
      });
      expect((await service.getById(criado.id)).destaque).toBe(false);
    });
  });

  describe("Quando o produtor sai do catálogo", () => {
    async function seedProdutoDestacado(): Promise<string> {
      const criado = await service.create(buildInput(produtorAprovadoId));
      await service.update(criado.id, { status: "APROVADO" });
      await service.setDestaque(criado.id, true);
      return criado.id;
    }

    it.each([
      {
        caso: "rejeitado",
        acao: (id: string, revisao: number) =>
          produtorService.update(id, { status: "REJEITADO", motivoRejeicao: "Documentação", revisao }),
      },
      {
        caso: "editado",
        acao: (id: string, revisao: number) =>
          produtorService.update(id, { historia: "Nova história", revisao }),
      },
      {
        caso: "excluído",
        acao: (id: string) => produtorService.remove(id),
      },
    ])("Deve tirar o destaque dos produtos quando o produtor é $caso", async ({ acao }) => {
      const produtoId = await seedProdutoDestacado();
      const produtor = await produtorService.getById(produtorAprovadoId);

      await acao(produtorAprovadoId, produtor.revisao ?? 0);

      expect((await service.getById(produtoId)).destaque).toBe(false);
      await produtorRepository.update(produtorAprovadoId, { ativo: true, status: "APROVADO" });
      expect((await service.listDestaques()).produtos.every((produto) => !produto.destaque)).toBe(true);
    });
  });
});
