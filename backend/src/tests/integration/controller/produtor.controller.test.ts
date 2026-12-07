import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../../app";
import { ProdutorService } from "../../../domain/produtor/service/produtor.service";
import { InMemoryProdutorRepository } from "../../mocks/produtor.repository.mock";
import { criarUsuarioServiceComAdmins } from "../../mocks/usuario.service.mock";
import { InMemoryProdutoRepository } from "../../mocks/produto.repository.mock";
import {
  JPEG_DATA_URL,
  JPEG_DATA_URL_2,
  PNG_DATA_URL,
} from "../../mocks/arquivo.mock";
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

const payloadBase = {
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
  logo: {
    url: JPEG_DATA_URL,
    contentType: "image/jpeg",
    nomeOriginal: "logo.jpg",
  },
  fotos: [
    {
      url: JPEG_DATA_URL_2,
      contentType: "image/jpeg",
      nomeOriginal: "foto-1.jpg",
    },
  ],
};

describe("Quando usar o ProdutorController (integration)", () => {
  let repository: InMemoryProdutorRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repository = new InMemoryProdutorRepository();
    const produtorService = new ProdutorService({
      readRepository: repository,
      writeRepository: repository,
      produtoWriteRepository: new InMemoryProdutoRepository(),
    });
    app = createApp({
      jwtSecret: JWT_SECRET,
      configuracaoService: criarConfiguracaoServiceEmMemoria(),
      produtorService,
      usuarioService: criarUsuarioServiceComAdmins(JWT_SECRET, ["user-1"]),
    });
  });

  it("Deve exigir JWT para as rotas de produtores", async () => {
    const semToken = await request(app).get("/api/produtores");
    expect(semToken.status).toBe(401);

    const ufsSemToken = await request(app).get("/api/produtores/ufs");
    expect(ufsSemToken.status).toBe(401);

    const criarSemToken = await request(app)
      .post("/api/produtores")
      .send(payloadBase);
    expect(criarSemToken.status).toBe(401);
  });

  it("Deve bloquear cadastro e listagem administrativa para role usuario", async () => {
    const usuarioAuth = authHeader("user-comum", "usuario@amcg.org", "usuario");

    const cadastrarComoUsuario = await request(app)
      .post("/api/produtores")
      .set("Authorization", usuarioAuth)
      .send(payloadBase);

    expect(cadastrarComoUsuario.status).toBe(403);
    expect(await repository.list()).toHaveLength(0);

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", authHeader())
      .send(payloadBase);
    expect(cadastrar.status).toBe(201);

    const listar = await request(app)
      .get("/api/produtores")
      .set("Authorization", usuarioAuth);
    expect(listar.status).toBe(403);

    const aprovar = await request(app)
      .put(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", usuarioAuth)
      .send({ status: "APROVADO", revisao: 0 });
    expect(aprovar.status).toBe(403);
  });

  it("Deve retornar a lista de UFs brasileiras", async () => {
    const response = await request(app)
      .get("/api/produtores/ufs")
      .set("Authorization", authHeader());

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(27);
    expect(response.body).toEqual(expect.arrayContaining(["PR", "SP"]));
  });

  it("Deve cadastrar, listar, buscar, atualizar e soft-deletar", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(payloadBase);

    expect(cadastrar.status).toBe(201);
    expect(cadastrar.body).toMatchObject({
      nomeEmpresa: "Fazenda Campos Gerais",
      status: "PENDENTE",
      ativo: true,
      historia: payloadBase.historia,
      logo: payloadBase.logo,
      fotos: payloadBase.fotos,
    });

    const listar = await request(app)
      .get("/api/produtores")
      .set("Authorization", auth);
    expect(listar.status).toBe(200);
    expect(listar.body).toHaveLength(1);

    const buscar = await request(app)
      .get(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(buscar.status).toBe(200);
    expect(buscar.body.id).toBe(cadastrar.body.id);

    const atualizar = await request(app)
      .put(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ nomeEmpresa: "Fazenda Atualizada" });
    expect(atualizar.status).toBe(200);
    expect(atualizar.body.nomeEmpresa).toBe("Fazenda Atualizada");
    expect(atualizar.body.status).toBe("ALTERADO");

    const remover = await request(app)
      .delete(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(remover.status).toBe(204);

    const aposDelete = await request(app)
      .get(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth);
    expect(aposDelete.status).toBe(200);
    expect(aposDelete.body.ativo).toBe(false);
  });

  it("Deve retornar 400 para body inválido no cadastro", async () => {
    const response = await request(app)
      .post("/api/produtores")
      .set("Authorization", authHeader())
      .send({
        nomeEmpresa: "",
        municipioId: "m1",
        documento: { tipo: "CNPJ", numero: "123" },
        registros: [],
        contato: { telefone: "123", email: "invalido" },
        endereco: {
          cep: "84010000",
          rua: "",
          bairro: "",
          cidade: "",
          estado: "XX",
        },
      });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("Deve rejeitar cadastro sem fotos", async () => {
    const response = await request(app)
      .post("/api/produtores")
      .set("Authorization", authHeader())
      .send({
        ...payloadBase,
        fotos: [],
      });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  it("Deve filtrar listagem por query ativo", async () => {
    const auth = authHeader();

    const criado = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(payloadBase);

    await request(app)
      .delete(`/api/produtores/${criado.body.id}`)
      .set("Authorization", auth);

    const ativos = await request(app)
      .get("/api/produtores")
      .query({ ativo: "true" })
      .set("Authorization", auth);

    expect(ativos.status).toBe(200);
    expect(ativos.body).toHaveLength(0);

    const inativos = await request(app)
      .get("/api/produtores")
      .query({ ativo: "false" })
      .set("Authorization", auth);

    expect(inativos.status).toBe(200);
    expect(inativos.body).toHaveLength(1);
  });

  it("Deve aprovar e rejeitar produtor via PUT", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(payloadBase);

    const aprovar = await request(app)
      .put(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    expect(aprovar.status).toBe(200);
    expect(aprovar.body.status).toBe("APROVADO");

    const rejeitar = await request(app)
      .put(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({
        status: "REJEITADO",
        revisao: aprovar.body.revisao,
        motivoRejeicao: "Documentação incompleta",
      });

    expect(rejeitar.status).toBe(200);
    expect(rejeitar.body.status).toBe("REJEITADO");
    expect(rejeitar.body.motivoRejeicao).toBe("Documentação incompleta");
  });

  it("Deve listar o resumo no catálogo e o perfil completo no detalhe", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send({
        ...payloadBase,
        fotos: [
          ...payloadBase.fotos,
          {
            url: PNG_DATA_URL,
            contentType: "image/png",
            nomeOriginal: "foto-2.png",
          },
        ],
        redesSociais: [
          { tipo: "INSTAGRAM", handle: "@fazenda" },
          { tipo: "FACEBOOK", handle: "fazenda.oficial" },
        ],
        site: "https://fazenda.example.com",
      });

    await request(app)
      .put(`/api/produtores/${cadastrar.body.id}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });

    const catalogo = await request(app).get("/api/produtores/catalogo");
    expect(catalogo.status).toBe(200);
    expect(catalogo.body).toMatchObject({
      pageSize: 12,
      nextLastItemId: null,
      hasNext: false,
    });
    expect(catalogo.body.produtores).toEqual([
      {
        id: cadastrar.body.id,
        nome: "Fazenda Campos Gerais",
        municipio: "Ponta Grossa",
        destaque: false,
        logo: payloadBase.logo,
      },
    ]);

    const detalhe = await request(app).get(
      `/api/produtores/catalogo/${cadastrar.body.id}`,
    );
    expect(detalhe.status).toBe(200);
    expect(detalhe.body).toMatchObject({
      id: cadastrar.body.id,
      historia: payloadBase.historia,
      logo: payloadBase.logo,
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
    expect(detalhe.body.fotos).toHaveLength(2);
  });

  it("Deve paginar o catálogo público e devolver o cursor da próxima página", async () => {
    const auth = authHeader();

    for (let indice = 1; indice <= 3; indice += 1) {
      const cadastrar = await request(app)
        .post("/api/produtores")
        .set("Authorization", auth)
        .send({
          ...payloadBase,
          nomeEmpresa: `Fazenda ${indice}`,
          documento: { tipo: "CNPJ", numero: `1234567800019${indice}` },
          registros: [{ tipo: "SIM", numero: `REG-00${indice}` }],
        });
      await request(app)
        .put(`/api/produtores/${cadastrar.body.id}`)
        .set("Authorization", auth)
        .send({ status: "APROVADO", revisao: 0 });
    }

    const primeira = await request(app)
      .get("/api/produtores/catalogo")
      .query({ pageSize: 2 });

    expect(primeira.status).toBe(200);
    expect(primeira.body.produtores).toHaveLength(2);
    expect(primeira.body).toMatchObject({ pageSize: 2, hasNext: true });
    expect(primeira.body.nextLastItemId).toBe(primeira.body.produtores[1].id);
  });

  it.each([
    { pageSize: 0 },
    { pageSize: 25 },
    { lastItemId: "invalido" },
  ])("Deve retornar 400 para parâmetros inválidos no catálogo: %j", async (query) => {
    const response = await request(app)
      .get("/api/produtores/catalogo")
      .query(query);

    expect(response.status).toBe(400);
  });

  it("Deve aceitar lastItemId no formato de ObjectId no catálogo", async () => {
    const response = await request(app)
      .get("/api/produtores/catalogo")
      .query({ lastItemId: "64b7f0c2a1b2c3d4e5f60718" });

    expect(response.status).toBe(200);
    expect(response.body.produtores).toEqual([]);
  });

  it("Deve retornar 404 no catálogo para produtor não aprovado", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(payloadBase);

    const response = await request(app).get(
      `/api/produtores/catalogo/${cadastrar.body.id}`,
    );

    expect(response.status).toBe(404);
  });

  it("Deve retornar 400 para site com javascript: no cadastro e na edição", async () => {
    const auth = authHeader();

    const cadastrar = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send({ ...payloadBase, site: "javascript:alert(1)" });
    expect(cadastrar.status).toBe(400);

    const criado = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(payloadBase);
    const editar = await request(app)
      .put(`/api/produtores/${criado.body.id}`)
      .set("Authorization", auth)
      .send({ site: "javascript:alert(1)" });
    expect(editar.status).toBe(400);
  });
});
