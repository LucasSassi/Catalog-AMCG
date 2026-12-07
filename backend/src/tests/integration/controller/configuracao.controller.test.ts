import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../../../app";
import { BannerService } from "../../../domain/banner/service/banner.service";
import { ProdutorService } from "../../../domain/produtor/service/produtor.service";
import { ProdutoService } from "../../../domain/produto/service/produto.service";
import { JPEG_DATA_URL, PNG_DATA_URL } from "../../mocks/arquivo.mock";
import { InMemoryBannerRepository } from "../../mocks/banner.repository.mock";
import { criarConfiguracaoServiceEmMemoria } from "../../mocks/configuracao.repository.mock";
import { InMemoryProdutorRepository } from "../../mocks/produtor.repository.mock";
import { InMemoryProdutoRepository } from "../../mocks/produto.repository.mock";
import { criarUsuarioServiceComAdmins } from "../../mocks/usuario.service.mock";

const JWT_SECRET = "test-secret";
const ADMIN_ID = "admin-1";

function authHeader(role: "admin" | "usuario" = "admin"): string {
  const token = jwt.sign(
    { sub: role === "admin" ? ADMIN_ID : "user-1", email: "a@amcg.org", role },
    JWT_SECRET,
    { expiresIn: "1h" },
  );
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
  contato: { telefone: "+5542999999999", email: "contato@fazenda.com" },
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

describe("Quando usar o ConfiguracaoController (integration)", () => {
  let app: ReturnType<typeof createApp>;
  let produtorId: string;
  let produtoId: string;

  beforeEach(async () => {
    const produtorRepository = new InMemoryProdutorRepository();
    const produtoRepository = new InMemoryProdutoRepository(produtorRepository);
    const bannerRepository = new InMemoryBannerRepository();

    app = createApp({
      jwtSecret: JWT_SECRET,
      usuarioService: criarUsuarioServiceComAdmins(JWT_SECRET, [ADMIN_ID]),
      configuracaoService: criarConfiguracaoServiceEmMemoria(),
      produtorService: new ProdutorService({
        readRepository: produtorRepository,
        writeRepository: produtorRepository,
        produtoWriteRepository: produtoRepository,
      }),
      produtoService: new ProdutoService({
        readRepository: produtoRepository,
        writeRepository: produtoRepository,
        produtorReadRepository: produtorRepository,
      }),
      bannerService: new BannerService({
        readRepository: bannerRepository,
        writeRepository: bannerRepository,
      }),
    });

    const auth = authHeader();
    const produtor = await request(app)
      .post("/api/produtores")
      .set("Authorization", auth)
      .send(produtorPayload);
    produtorId = produtor.body.id;
    await request(app)
      .put(`/api/produtores/${produtorId}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });
    await request(app)
      .patch(`/api/produtores/${produtorId}/destaque`)
      .set("Authorization", auth)
      .send({ destaque: true });

    const produto = await request(app)
      .post("/api/produtos")
      .set("Authorization", auth)
      .send(buildProdutoPayload(produtorId));
    produtoId = produto.body.id;
    await request(app)
      .put(`/api/produtos/${produtoId}`)
      .set("Authorization", auth)
      .send({ status: "APROVADO", revisao: 0 });
    await request(app)
      .patch(`/api/produtos/${produtoId}/destaque`)
      .set("Authorization", auth)
      .send({ destaque: true });

    await request(app)
      .post("/api/banners")
      .set("Authorization", auth)
      .send({
        titulo: "Queijo Gouda",
        textoAlternativo: "Queijo gouda fatiado",
        imagem: {
          url: PNG_DATA_URL,
          contentType: "image/png",
          nomeOriginal: "q.png",
        },
      });
  });

  describe("Quando consultar a configuração", () => {
    it("Deve responder o modo CATALOGO sem exigir JWT", async () => {
      const response = await request(app).get("/api/configuracao");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ modo: "CATALOGO" });
    });
  });

  describe("Quando alterar o modo", () => {
    it("Deve exigir JWT de admin", async () => {
      const semToken = await request(app)
        .put("/api/configuracao/modo")
        .send({ modo: "INSCRICOES" });
      const usuario = await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader("usuario"))
        .send({ modo: "INSCRICOES" });

      expect(semToken.status).toBe(401);
      expect(usuario.status).toBe(403);
      expect((await request(app).get("/api/configuracao")).body).toEqual({
        modo: "CATALOGO",
      });
    });

    it("Deve rejeitar modo inválido com 400", async () => {
      const invalido = await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader())
        .send({ modo: "FECHADO" });
      const ausente = await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader())
        .send({});

      expect(invalido.status).toBe(400);
      expect(invalido.body).toEqual({ error: "Modo do site inválido" });
      expect(ausente.status).toBe(400);
    });

    it("Deve salvar o modo informado pelo admin", async () => {
      const response = await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader())
        .send({ modo: "INSCRICOES" });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ modo: "INSCRICOES" });
      expect((await request(app).get("/api/configuracao")).body).toEqual({
        modo: "INSCRICOES",
      });
    });
  });

  describe("Quando o site estiver no período de inscrições", () => {
    beforeEach(async () => {
      const catalogo = await request(app).get("/api/produtos/catalogo");
      expect(catalogo.body.produtos).toHaveLength(1);

      await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader())
        .send({ modo: "INSCRICOES" });
    });

    it("Deve responder os catálogos vazios mantendo a paginação", async () => {
      const produtos = await request(app).get(
        "/api/produtos/catalogo?pageSize=5",
      );
      const produtores = await request(app).get("/api/produtores/catalogo");

      expect(produtos.status).toBe(200);
      expect(produtos.body).toEqual({
        produtos: [],
        categorias: [],
        municipios: [],
        certificacoes: [],
        pageSize: 5,
        nextLastItemId: null,
        hasNext: false,
      });
      expect(produtores.status).toBe(200);
      expect(produtores.body).toEqual({
        produtores: [],
        pageSize: 12,
        nextLastItemId: null,
        hasNext: false,
      });
    });

    it("Deve esconder destaques, resumo, similares e produtos do produtor", async () => {
      const destaquesProdutos = await request(app).get(
        "/api/produtos/catalogo/destaques",
      );
      const destaquesProdutores = await request(app).get(
        "/api/produtores/catalogo/destaques",
      );
      const resumo = await request(app).get("/api/produtos/catalogo/resumo");
      const similares = await request(app)
        .get("/api/produtos/catalogo/similares")
        .query({ produtoId });
      const doProdutor = await request(app)
        .get("/api/produtos/catalogo/do-produtor")
        .query({ produtorId });

      expect(destaquesProdutos.body).toEqual({ produtos: [] });
      expect(destaquesProdutores.body).toEqual({ produtores: [] });
      expect(resumo.body).toEqual({
        produtos: 0,
        produtores: 0,
        municipios: 0,
        categorias: [],
      });
      expect(similares.body).toEqual({ produtos: [] });
      expect(doProdutor.body).toMatchObject({ produtos: [], hasNext: false });
    });

    it("Deve responder 404 nos detalhes públicos", async () => {
      const produto = await request(app).get(
        `/api/produtos/catalogo/${produtoId}`,
      );
      const produtor = await request(app).get(
        `/api/produtores/catalogo/${produtorId}`,
      );

      expect(produto.status).toBe(404);
      expect(produto.body).toEqual({ error: "Produto não encontrado" });
      expect(produtor.status).toBe(404);
      expect(produtor.body).toEqual({ error: "Produtor não encontrado" });
    });

    it("Deve manter banners e rotas de admin funcionando", async () => {
      const banners = await request(app).get("/api/banners/catalogo");
      const produtosAdmin = await request(app)
        .get("/api/produtos")
        .set("Authorization", authHeader());

      expect(banners.status).toBe(200);
      expect(banners.body).toHaveLength(1);
      expect(produtosAdmin.status).toBe(200);
      expect(produtosAdmin.body).toHaveLength(1);
    });

    it("Deve voltar a exibir o catálogo ao retornar para CATALOGO", async () => {
      await request(app)
        .put("/api/configuracao/modo")
        .set("Authorization", authHeader())
        .send({ modo: "CATALOGO" });

      const catalogo = await request(app).get("/api/produtos/catalogo");
      const detalhe = await request(app).get(
        `/api/produtos/catalogo/${produtoId}`,
      );

      expect(catalogo.body.produtos).toHaveLength(1);
      expect(detalhe.status).toBe(200);
    });
  });
});
