import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../../app";
import { ProdutorService } from "../../../domain/produtor/service/produtor.service";
import { ProdutoService } from "../../../domain/produto/service/produto.service";
import { InMemoryProdutorRepository } from "../../mocks/produtor.repository.mock";
import { InMemoryProdutoRepository } from "../../mocks/produto.repository.mock";
import { criarUsuarioServiceComAdmins } from "../../mocks/usuario.service.mock";
import { JPEG_DATA_URL } from "../../mocks/arquivo.mock";
import { criarConfiguracaoServiceEmMemoria } from "../../mocks/configuracao.repository.mock";

const JWT_SECRET = "test-secret";

function authHeader(
  sub = "user-1",
  email = "admin@amcg.org",
  role: "admin" | "usuario" = "admin",
): string {
  const token = jwt.sign({ sub, email, role }, JWT_SECRET, {
    expiresIn: "1h",
  });
  return `Bearer ${token}`;
}

const arquivoValido = {
  url: JPEG_DATA_URL,
  contentType: "image/jpeg",
  nomeOriginal: "foto.jpg",
};

const produtorPayload = {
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
};

function buildProdutoPayload(produtorId: string) {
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
  };
}

describe("Quando usar o ProdutoController (integration)", () => {
  let produtorRepository: InMemoryProdutorRepository;
  let produtoRepository: InMemoryProdutoRepository;
  let app: ReturnType<typeof createApp>;
  let produtorAprovadoId: string;

  beforeEach(async () => {
    produtorRepository = new InMemoryProdutorRepository();
    produtoRepository = new InMemoryProdutoRepository(produtorRepository);

    const produtorService = new ProdutorService({
      readRepository: produtorRepository,
      writeRepository: produtorRepository,
      produtoWriteRepository: produtoRepository,
    });
    const produtoService = new ProdutoService({
      readRepository: produtoRepository,
      writeRepository: produtoRepository,
      produtorReadRepository: produtorRepository,
    });

    app = createApp({
      jwtSecret: JWT_SECRET,
      configuracaoService: criarConfiguracaoServiceEmMemoria(),
      produtorService,
      produtoService,
      usuarioService: criarUsuarioServiceComAdmins(JWT_SECRET, ["user-1"]),
    });

    const auth = authHeader();
    const cadastrarProdutor = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(produtorPayload);

    const aprovarProdutor = await request(app)
      .put(`/api/produtores/${cadastrarProdutor.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    produtorAprovadoId = aprovarProdutor.body.id;
  });

  it("Deve exigir JWT para as rotas de produtos", async () => {
    const semToken = await request(app).get("/api/produtos");
    expect(semToken.status).toBe(401);

    const criarSemToken = await request(app)
      .post("/api/produtos")
      .send(buildProdutoPayload(produtorAprovadoId));
    expect(criarSemToken.status).toBe(401);
  });

  it("Deve bloquear rotas de produtos para role usuario", async () => {
    const usuarioAuth = authHeader("user-comum", "usuario@amcg.org", "usuario");

    const criar = await request(app)
      .post("/api/produtos")
      .set("Authorization", usuarioAuth)
      .send(buildProdutoPayload(produtorAprovadoId));
    expect(criar.status).toBe(403);

    const listar = await request(app)
      .get("/api/produtos")
      .set("Authorization", usuarioAuth);
    expect(listar.status).toBe(403);
  });

  it("Deve disponibilizar o catálogo sem exigir JWT", async () => {
    const auth = authHeader();
    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    const response = await request(app).get(
      "/api/produtos/catalogo?categoria=MEL_E_DERIVADOS&municipio=Ponta%20Grossa",
    );

    expect(response.status).toBe(200);
    expect(response.body.produtos).toHaveLength(1);
    expect(response.body.produtos[0]).toMatchObject({
      nome: "Mel Artesanal",
      produtor: {
        nome: "Fazenda Campos Gerais",
        municipio: "Ponta Grossa",
      },
    });
    expect(Object.keys(response.body.produtos[0]).sort()).toEqual([
      "categoria",
      "descricaoBreve",
      "destaque",
      "fotoDivulgacao",
      "id",
      "nome",
      "premiado",
      "produtor",
      "unidadeMedida",
      "valorCentavos",
    ]);
    expect(Object.keys(response.body.produtos[0].produtor).sort()).toEqual([
      "id",
      "municipio",
      "nome",
      "telefone",
    ]);
  });

  it("Deve retornar a lista de categorias", async () => {
    const response = await request(app)
      .get("/api/produtos/categorias")
      .set("Authorization", authHeader());

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(8);
    expect(response.body).toEqual(
      expect.arrayContaining(["MEL_E_DERIVADOS", "QUEIJOS_E_LACTEOS", "OUTROS"]),
    );
  });

  it("Deve retornar a lista de unidades de medida", async () => {
    const response = await request(app)
      .get("/api/produtos/unidades-medida")
      .set("Authorization", authHeader());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.arrayContaining(["KG", "UNIDADE", "PACOTE"]),
    );
  });

  it("Deve cadastrar, listar, buscar, atualizar, aprovar e soft-deletar", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    expect(cadastrar.status).toBe(201);
    expect(cadastrar.body).toMatchObject({
      nome: "Mel Artesanal",
      status: "PENDENTE",
      ativo: true,
    });

    const listar = await request(app)
      .get("/api/produtos")
      .set("Authorization", auth);
    expect(listar.status).toBe(200);
    expect(listar.body).toHaveLength(1);

    const buscar = await request(app)
      .get(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(buscar.status).toBe(200);
    expect(buscar.body.id).toBe(cadastrar.body.id);

    const aprovar = await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });
    expect(aprovar.status).toBe(200);
    expect(aprovar.body.status).toBe("APROVADO");

    const atualizar = await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ nome: "Mel Premium" });
    expect(atualizar.status).toBe(200);
    expect(atualizar.body.nome).toBe("Mel Premium");
    expect(atualizar.body.status).toBe("ALTERADO");

    const remover = await request(app)
      .delete(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(remover.status).toBe(204);

    const aposDelete = await request(app)
      .get(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(aposDelete.status).toBe(200);
    expect(aposDelete.body.ativo).toBe(false);
  });

  it("Deve retornar 400 para body inválido no cadastro", async () => {
    const response = await request(app)
      .post("/api/produtos")
      .set("Authorization", authHeader())
      .send({
        produtorId: "",
        nome: "",
        descricao: "",
        categoria: "INVALIDO",
        unidadeMedida: "INVALIDO",
        registros: [],
        fotosAvaliacao: [],
        fotosDivulgacao: [],
        premiacoes: [],
        valorCentavos: -1,
      });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("Deve cadastrar e editar produto sem registros", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send({ ...buildProdutoPayload(produtorAprovadoId), registros: [] });
    expect(cadastrar.status).toBe(201);
    expect(cadastrar.body.registros).toEqual([]);

    const { registros: _registros, ...semRegistros } =
      buildProdutoPayload(produtorAprovadoId);
    const cadastrarSemCampo = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send({ ...semRegistros, nome: "Mel Floral" });
    expect(cadastrarSemCampo.status).toBe(201);
    expect(cadastrarSemCampo.body.registros).toEqual([]);

    const atualizar = await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ registros: [{ tipo: "MAPA", numero: "REG-PROD-003" }] });
    expect(atualizar.status).toBe(200);

    const limpar = await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ registros: [] });
    expect(limpar.status).toBe(200);
    expect(limpar.body.registros).toEqual([]);
  });

  it.each([
    {
      caso: "registro com número vazio",
      registros: [{ tipo: "SELO ARTE", numero: "  " }],
    },
    {
      caso: "registro Outro sem tipoOutros",
      registros: [{ tipo: "Outro", numero: "REG-OUTRO" }],
    },
    {
      caso: "mais de 5 registros",
      registros: Array.from({ length: 6 }, (_, indice) => ({
        tipo: "MAPA",
        numero: `REG-EXCESSO-${indice}`,
      })),
    },
  ])("Deve retornar 400 para $caso", async ({ registros }) => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send({ ...buildProdutoPayload(produtorAprovadoId), registros });
    expect(cadastrar.status).toBe(400);

    const criado = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));
    const atualizar = await request(app)
      .put(`/api/produtos/${criado.body.id}`)
      .set("Authorization", auth)
      .send({ registros });
    expect(atualizar.status).toBe(400);
  });

  it("Deve filtrar listagem por produtorId e categoria", async () => {
    const auth = authHeader();

    await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send({
        ...buildProdutoPayload(produtorAprovadoId),
        nome: "Queijo Artesanal",
        categoria: "QUEIJOS_E_LACTEOS",
        registros: [{ tipo: "MAPA", numero: "REG-PROD-002" }],
      });

    const porCategoria = await request(app)
      .get("/api/produtos")
      .query({ categoria: "MEL_E_DERIVADOS" })
      .set("Authorization", auth);

    expect(porCategoria.status).toBe(200);
    expect(porCategoria.body).toHaveLength(1);
    expect(porCategoria.body[0].categoria).toBe("MEL_E_DERIVADOS");

    const porProdutor = await request(app)
      .get("/api/produtos")
      .query({ produtorId: produtorAprovadoId })
      .set("Authorization", auth);

    expect(porProdutor.status).toBe(200);
    expect(porProdutor.body).toHaveLength(2);
  });

  it("Deve rejeitar produto via PUT", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    const rejeitar = await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({
        status: "REJEITADO",
        revisao: 0,
        motivoRejeicao: "Fotos insuficientes",
      });

    expect(rejeitar.status).toBe(200);
    expect(rejeitar.body.status).toBe("REJEITADO");
    expect(rejeitar.body.motivoRejeicao).toBe("Fotos insuficientes");
  });

  it("Deve retornar 404 para rotas PATCH de aprovar e rejeitar removidas", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    const aprovar = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/aprovar`)
      .set("Authorization", auth);

    const rejeitar = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/rejeitar`)
      .set("Authorization", auth)
      .send({ motivoRejeicao: "Motivo" });

    expect(aprovar.status).toBe(404);
    expect(rejeitar.status).toBe(404);
  });

  it("Deve bloquear PATCH /ativo para role usuario", async () => {
    const adminAuth = authHeader();
    const usuarioAuth = authHeader("user-comum", "usuario@amcg.org", "usuario");

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", adminAuth)
      .send(buildProdutoPayload(produtorAprovadoId));

    await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", adminAuth)
      .send({ status: "APROVADO", revisao: 0 });

    const response = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/ativo`)
      .set("Authorization", usuarioAuth)
      .send({ ativo: false });

    expect(response.status).toBe(403);
  });

  it("Deve habilitar e desabilitar produto aprovado no catálogo", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/destaque`)
      .set("Authorization", auth)
      .send({ destaque: true });

    const desativar = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/ativo`)
      .set("Authorization", auth)
      .send({ ativo: false });

    expect(desativar.status).toBe(200);
    expect(desativar.body).toMatchObject({
      ativo: false,
      destaque: false,
      status: "APROVADO",
    });

    const catalogoOculto = await request(app).get("/api/produtos/catalogo");
    expect(catalogoOculto.status).toBe(200);
    expect(catalogoOculto.body.produtos).toHaveLength(0);

    const ativar = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/ativo`)
      .set("Authorization", auth)
      .send({ ativo: true });

    expect(ativar.status).toBe(200);
    expect(ativar.body.ativo).toBe(true);

    const catalogoVisivel = await request(app).get("/api/produtos/catalogo");
    expect(catalogoVisivel.status).toBe(200);
    expect(catalogoVisivel.body.produtos).toHaveLength(1);
  });

  it("Deve rejeitar PATCH /ativo para produto pendente", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    const response = await request(app)
      .patch(`/api/produtos/${cadastrar.body.id}/ativo`)
      .set("Authorization", auth)
      .send({ ativo: false });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/aprovados/i);
  });

  it("Deve listar produtos do produtor no catálogo público", async () => {
    const auth = authHeader();

    const primeiro = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));

    const segundo = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send({
        ...buildProdutoPayload(produtorAprovadoId),
        nome: "Mel Floral",
        registros: [{ tipo: "SELO ARTE", numero: "REG-PROD-002" }],
      });

    await request(app)
      .put(`/api/produtos/${primeiro.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    await request(app)
      .put(`/api/produtos/${segundo.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    const response = await request(app)
      .get("/api/produtos/catalogo/do-produtor")
      .query({
        produtorId: produtorAprovadoId,
        excludeId: primeiro.body.id,
        pageSize: 3,
      });

    expect(response.status).toBe(200);
    expect(response.body.pageSize).toBe(3);
    expect(response.body.produtos).toHaveLength(1);
    expect(response.body.produtos[0]).toMatchObject({
      id: segundo.body.id,
      nome: "Mel Floral",
      produtor: { id: produtorAprovadoId },
    });
    expect(response.body.hasNext).toBe(false);
  });

  it("Deve rejeitar listagem do produtor sem produtorId", async () => {
    const response = await request(app).get(
      "/api/produtos/catalogo/do-produtor",
    );

    expect(response.status).toBe(400);
  });

  it.each([
    { caso: "valorCentavos nulo", campos: { valorCentavos: null } },
    { caso: "valorCentavos vazio", campos: { valorCentavos: "" } },
    { caso: "valorCentavos em texto", campos: { valorCentavos: "3500" } },
  ])("Deve retornar 400 para $caso no cadastro", async ({ campos }) => {
    const response = await request(app)
      .post("/api/produtos")
      .set("Authorization", authHeader())
      .send({ ...buildProdutoPayload(produtorAprovadoId), ...campos });

    expect(response.status).toBe(400);
  });

  it.each([null, ""])("Deve retornar 400 para ano da premiação %p", async (ano) => {
    const response = await request(app)
      .post("/api/produtos")
      .set("Authorization", authHeader())
      .send({
        ...buildProdutoPayload(produtorAprovadoId),
        premiacoes: [
          { nome: "Prêmio", descricao: "Melhor mel", ano, comprovante: arquivoValido },
        ],
      });

    expect(response.status).toBe(400);
  });

  it.each([null, ""])("Deve retornar 400 para valorCentavos %p na edição", async (valorCentavos) => {
    const criado = await request(app)
      .post("/api/produtos")
      .set("Authorization", authHeader())
      .send(buildProdutoPayload(produtorAprovadoId));

    const response = await request(app)
      .put(`/api/produtos/${criado.body.id}`)
      .set("Authorization", authHeader())
      .send({ valorCentavos });

    expect(response.status).toBe(400);
  });

  it.each([
    "/api/produtos/catalogo",
    "/api/produtos/catalogo/do-produtor",
  ])("Deve retornar 400 para lastItemId inválido em %s", async (rota) => {
    const response = await request(app)
      .get(rota)
      .query({ produtorId: produtorAprovadoId, lastItemId: "invalido" });

    expect(response.status).toBe(400);
  });

  it("Deve retornar o resumo do catálogo sem exigir JWT", async () => {
    const auth = authHeader();
    const cadastrar = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorAprovadoId));
    await request(app)
      .put(`/api/produtos/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    const response = await request(app).get("/api/produtos/catalogo/resumo");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      produtos: 1,
      produtores: 1,
      municipios: 1,
      categorias: ["MEL_E_DERIVADOS"],
    });
  });

  it("Deve retornar zeros no resumo quando o catálogo estiver vazio", async () => {
    const response = await request(app).get("/api/produtos/catalogo/resumo");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      produtos: 0,
      produtores: 0,
      municipios: 0,
      categorias: [],
    });
  });

  it("Deve aceitar lastItemId no formato de ObjectId", async () => {
    const response = await request(app)
      .get("/api/produtos/catalogo")
      .query({ lastItemId: "64b7f0c2a1b2c3d4e5f60718" });

    expect(response.status).toBe(200);
  });

  it("Deve responder 404 em similares para produto fora do catálogo", async () => {
    const criado = await request(app)
      .post("/api/produtos")
      .set("Authorization", authHeader())
      .send(buildProdutoPayload(produtorAprovadoId));

    const response = await request(app)
      .get("/api/produtos/catalogo/similares")
      .query({ produtoId: criado.body.id });

    expect(response.status).toBe(404);
  });
});
