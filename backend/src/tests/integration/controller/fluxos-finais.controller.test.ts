import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../../app";
import { ProdutorService } from "../../../domain/produtor/service/produtor.service";
import { ProdutoService } from "../../../domain/produto/service/produto.service";
import { InMemoryProdutorRepository } from "../../mocks/produtor.repository.mock";
import { InMemoryProdutoRepository } from "../../mocks/produto.repository.mock";
import { InMemoryUsuarioRepository } from "../../mocks/usuario.repository.mock";
import { UsuarioService } from "../../../domain/usuario/service/usuario.service";
import { UsuarioModel } from "../../../infraestructure/db/mongo/models/usuario.model";
import { JPEG_DATA_URL, JPEG_DATA_URL_2 } from "../../mocks/arquivo.mock";
import { criarConfiguracaoServiceEmMemoria } from "../../mocks/configuracao.repository.mock";

const JWT_SECRET = "test-secret";
const ADMIN_ID = "admin-1";
const PRODUTOR_USER_ID = "507f1f77bcf86cd799439011";

function authHeader(sub: string, role: "admin" | "usuario"): string {
  return `Bearer ${jwt.sign({ sub, email: `${sub}@amcg.org`, role }, JWT_SECRET, { expiresIn: "1h" })}`;
}

const arquivo = (url: string, nome: string) => ({
  url,
  contentType: "image/jpeg",
  nomeOriginal: nome,
});

function payloadProdutor(indice: number) {
  return {
    nomeEmpresa: `Fazenda ${indice}`,
    municipioId: "municipio-1",
    documento: { tipo: "CNPJ", numero: `1234567800019${indice}` },
    registros: [{ tipo: "SIM", numero: `REG-00${indice}` }],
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
    logo: arquivo(JPEG_DATA_URL, "logo.jpg"),
    fotos: [arquivo(JPEG_DATA_URL_2, "foto.jpg")],
  };
}

class ProdutorRepositoryComObjectId extends InMemoryProdutorRepository {
  async create(data: Parameters<InMemoryProdutorRepository["create"]>[0]) {
    const produtor = await super.create(data);
    const items = (this as unknown as { items: Map<string, typeof produtor> }).items;
    items.delete(produtor.id);
    produtor.id = produtor.id.padStart(24, "0");
    items.set(produtor.id, produtor);
    return produtor;
  }
}

function montar() {
  const produtorRepository = new ProdutorRepositoryComObjectId();
  const produtoRepository = new InMemoryProdutoRepository(produtorRepository);
  const usuarioRepository = new InMemoryUsuarioRepository();
  usuarioRepository.seed({ id: ADMIN_ID, email: "admin@amcg.org", role: "admin" });
  const usuarioService = new UsuarioService({
    readRepository: usuarioRepository,
    writeRepository: usuarioRepository,
    jwtSecret: JWT_SECRET,
  });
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
  const app = createApp({ jwtSecret: JWT_SECRET, configuracaoService: criarConfiguracaoServiceEmMemoria(), produtorService, produtoService, usuarioService });
  return { app, usuarioRepository };
}

async function cadastrarAprovado(app: ReturnType<typeof createApp>, indice: number) {
  const admin = authHeader(ADMIN_ID, "admin");
  const cadastro = await request(app)
    .post("/api/produtores")
    .set("Authorization", admin)
    .send(payloadProdutor(indice));
  const aprovado = await request(app)
    .put(`/api/produtores/${cadastro.body.id}`)
    .set("Authorization", admin)
    .send({ status: "APROVADO", revisao: 0 });
  return aprovado.body;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Quando paginar o catálogo público de produtores por várias páginas", () => {
  it("Deve percorrer todas as páginas pelo cursor sem repetir nem perder produtores", async () => {
    const { app } = montar();
    const ids: string[] = [];
    for (let indice = 1; indice <= 5; indice += 1) {
      ids.push((await cadastrarAprovado(app, indice)).id);
    }

    const vistos: string[] = [];
    let cursor: string | undefined;
    let paginas = 0;
    let hasNext = true;
    while (hasNext) {
      const response = await request(app)
        .get("/api/produtores/catalogo")
        .query({ pageSize: 2, ...(cursor ? { lastItemId: cursor } : {}) });
      expect(response.status).toBe(200);
      expect(response.body.produtores.length).toBeLessThanOrEqual(2);
      vistos.push(...response.body.produtores.map((p: { id: string }) => p.id));
      hasNext = response.body.hasNext;
      cursor = response.body.nextLastItemId;
      paginas += 1;
      expect(paginas).toBeLessThanOrEqual(5);
    }

    expect(paginas).toBe(3);
    expect(new Set(vistos).size).toBe(5);
    expect([...vistos].sort()).toEqual([...ids].sort());
  });
});

describe("Quando um administrador for rebaixado no meio da sessão", () => {
  it("Deve responder 403 em PATCH /api/produtos/:id/destaque com o token antigo de admin", async () => {
    const { app, usuarioRepository } = montar();
    const admin = authHeader(ADMIN_ID, "admin");

    const antes = await request(app)
      .patch("/api/produtos/id-inexistente/destaque")
      .set("Authorization", admin)
      .send({ destaque: true });
    expect(antes.status).not.toBe(403);
    expect(antes.status).not.toBe(401);

    await usuarioRepository.update(ADMIN_ID, { role: "usuario" });

    const depois = await request(app)
      .patch("/api/produtos/id-inexistente/destaque")
      .set("Authorization", admin)
      .send({ destaque: true });
    expect(depois.status).toBe(403);
  });
});

describe("Quando o produtor aprovado editar o próprio perfil com arquivos", () => {
  async function prepararProdutor() {
    const { app } = montar();
    const produtor = await cadastrarAprovado(app, 1);
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: PRODUTOR_USER_ID, produtorId: produtor.id } as never);
    return { app, produtor };
  }

  it("Deve responder 400 para arquivo novo cujos bytes não batem com o tipo declarado", async () => {
    const { app, produtor } = await prepararProdutor();
    const pngComoJpeg = `data:image/jpeg;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64")}`;

    const response = await request(app)
      .patch("/api/minha-conta/perfil")
      .set("Authorization", authHeader(PRODUTOR_USER_ID, "usuario"))
      .send({
        logo: arquivo(pngComoJpeg, "falso.jpg"),
        revisao: produtor.revisao,
      });

    expect(response.status).toBe(400);
    const atual = await request(app)
      .get(`/api/produtores/${produtor.id}`)
      .set("Authorization", authHeader(ADMIN_ID, "admin"));
    expect(atual.status).toBe(200);
    expect(atual.body.logo.url).toBe(JPEG_DATA_URL);
  });

  it("Deve responder 200 ao reenviar arquivos já existentes do perfil", async () => {
    const { app, produtor } = await prepararProdutor();

    const response = await request(app)
      .patch("/api/minha-conta/perfil")
      .set("Authorization", authHeader(PRODUTOR_USER_ID, "usuario"))
      .send({
        logo: arquivo(JPEG_DATA_URL, "logo.jpg"),
        fotos: [arquivo(JPEG_DATA_URL_2, "foto.jpg")],
        historia: "História atualizada pelo próprio produtor para a vitrine.",
        revisao: produtor.revisao,
      });

    expect(response.status).toBe(200);
    expect(response.body.historia).toBe(
      "História atualizada pelo próprio produtor para a vitrine.",
    );
  });
});
