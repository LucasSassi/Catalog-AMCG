import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp, type CreateAppRateLimits } from "../../../app";
import {
  RATE_LIMIT_MESSAGE,
  REDEFINIR_SENHA_RATE_LIMIT,
  SOLICITAR_RECUPERACAO_RATE_LIMIT,
} from "../../../application/middleware/rate-limit.middleware";
import {
  MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
  MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
  RecuperacaoSenhaService,
} from "../../../application/services/recuperacao-senha.service";
import { UsuarioService } from "../../../domain/usuario/service/usuario.service";
import {
  FakeEmailSender,
  InMemoryCodigoVerificacaoRepository,
} from "../../mocks/codigo-verificacao.repository.mock";
import { InMemoryUsuarioRepository } from "../../mocks/usuario.repository.mock";

const JWT_SECRET = "test-secret";
const CODIGO = "123456";
const EMAIL = "ana@amcg.org";
const BASE = "/api/usuarios/recuperar-senha";

describe("Quando recuperar a senha pela API", () => {
  let usuarioService: UsuarioService;
  let recuperacaoSenhaService: RecuperacaoSenhaService;
  let emailSender: FakeEmailSender;
  let app: ReturnType<typeof createApp>;

  function criarApp(rateLimits?: CreateAppRateLimits) {
    return createApp({
      jwtSecret: JWT_SECRET,
      usuarioService,
      recuperacaoSenhaService,
      ...(rateLimits ? { rateLimits } : {}),
    });
  }

  beforeEach(async () => {
    const usuarios = new InMemoryUsuarioRepository();
    emailSender = new FakeEmailSender();
    usuarioService = new UsuarioService({
      readRepository: usuarios,
      writeRepository: usuarios,
      jwtSecret: JWT_SECRET,
    });
    recuperacaoSenhaService = new RecuperacaoSenhaService({
      jwtSecret: JWT_SECRET,
      usuarios,
      usuarioService,
      emailSender,
      codigos: new InMemoryCodigoVerificacaoRepository(),
      gerarCodigo: () => CODIGO,
    });
    await usuarioService.cadastrar({
      nome: "Ana",
      email: EMAIL,
      senha: "senha-antiga",
    });
    app = criarApp();
  });

  afterEach(() => jest.restoreAllMocks());

  function postar(rota: string, body: object) {
    return request(app).post(`${BASE}/${rota}`).send(body);
  }

  function login(senha: string) {
    return request(app)
      .post("/api/usuarios/login")
      .send({ email: EMAIL, senha });
  }

  async function obterToken(): Promise<string> {
    await postar("solicitar", { email: EMAIL });
    const resposta = await postar("verificar", { email: EMAIL, codigo: CODIGO });
    return resposta.body.redefinicaoToken;
  }

  function redefinir(redefinicaoToken: string, novaSenha = "senha-nova") {
    return postar("redefinir", {
      redefinicaoToken,
      novaSenha,
      confirmacaoSenha: novaSenha,
    });
  }

  it("Deve trocar a senha e aceitar o login só com a senha nova", async () => {
    const solicitacao = await postar("solicitar", { email: EMAIL });
    expect(solicitacao.status).toBe(200);
    expect(solicitacao.body).toEqual({ reenvioEmSegundos: 60 });
    expect(emailSender.enviados[0].text).toContain(CODIGO);

    const verificacao = await postar("verificar", {
      email: EMAIL,
      codigo: CODIGO,
    });
    expect(verificacao.status).toBe(200);
    expect(verificacao.body).toEqual({ redefinicaoToken: expect.any(String) });

    const redefinicao = await redefinir(verificacao.body.redefinicaoToken);
    expect(redefinicao.status).toBe(204);

    expect((await login("senha-nova")).status).toBe(200);
    expect((await login("senha-antiga")).status).toBe(401);
  });

  it("Deve dar a mesma resposta para conta existente, inexistente e com falha de SMTP", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const inexistente = await postar("solicitar", { email: "x@amcg.org" });
    expect(emailSender.enviados).toHaveLength(0);

    emailSender.falhar = true;
    const comFalha = await postar("solicitar", { email: EMAIL });
    emailSender.falhar = false;
    const existente = await postar("solicitar", { email: EMAIL });
    const reenvio = await postar("solicitar", { email: EMAIL });

    expect(emailSender.enviados).toHaveLength(1);
    for (const resposta of [inexistente, comFalha, existente, reenvio]) {
      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ reenvioEmSegundos: 60 });
    }
  });

  it("Deve recusar e-mail malformado e código fora do formato", async () => {
    const emailInvalido = await postar("solicitar", { email: "sem-arroba" });
    const codigoInvalido = await postar("verificar", {
      email: EMAIL,
      codigo: "12a456",
    });

    expect(emailInvalido.status).toBe(400);
    expect(emailInvalido.body).toEqual({ error: "E-mail inválido" });
    expect(codigoInvalido.status).toBe(400);
  });

  it("Deve responder a mesma mensagem para código errado, usado ou conta inexistente", async () => {
    await postar("solicitar", { email: EMAIL });
    const errado = await postar("verificar", { email: EMAIL, codigo: "000000" });
    await postar("verificar", { email: EMAIL, codigo: CODIGO });
    const usado = await postar("verificar", { email: EMAIL, codigo: CODIGO });
    const inexistente = await postar("verificar", {
      email: "x@amcg.org",
      codigo: CODIGO,
    });

    for (const resposta of [errado, usado, inexistente]) {
      expect(resposta.status).toBe(400);
      expect(resposta.body).toEqual({
        error: MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
      });
    }
  });

  it("Deve recusar senhas diferentes e senha curta sem gastar o token", async () => {
    const redefinicaoToken = await obterToken();

    const diferentes = await postar("redefinir", {
      redefinicaoToken,
      novaSenha: "senha-nova",
      confirmacaoSenha: "senha-outra",
    });
    const curta = await redefinir(redefinicaoToken, "12345");

    expect(diferentes.status).toBe(400);
    expect(diferentes.body).toEqual({ error: "As senhas não coincidem" });
    expect(curta.status).toBe(400);
    expect(curta.body).toEqual({
      error: "Senha deve ter no mínimo 6 caracteres",
    });
    expect((await redefinir(redefinicaoToken)).status).toBe(204);
  });

  it("Deve recusar token de outra audience e aceitar o original ainda válido", async () => {
    const valido = await obterToken();
    const { sub, senha } = jwt.decode(valido) as { sub: string; senha: string };
    const outraAudience = jwt.sign({ senha }, JWT_SECRET, {
      subject: sub,
      audience: "vinculo-pre-cadastro",
      expiresIn: "10m",
    });

    const recusada = await redefinir(outraAudience, "senha-invasora");
    expect(recusada.status).toBe(400);
    expect(recusada.body).toEqual({
      error: MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
    });

    expect((await redefinir(valido)).status).toBe(204);
    expect((await login("senha-nova")).status).toBe(200);
  });

  it("Deve recusar token reutilizado, ausente ou de login", async () => {
    const usado = await obterToken();
    await redefinir(usado);
    const deLogin = (await login("senha-nova")).body.token;

    for (const token of [usado, "", deLogin]) {
      const resposta = await redefinir(token, "senha-invasora");
      expect(resposta.status).toBe(400);
      expect(resposta.body).toEqual({
        error: MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
      });
    }
    expect((await login("senha-nova")).status).toBe(200);
  });

  it("Deve recusar o redefinicaoToken como token de login", async () => {
    const redefinicaoToken = await obterToken();

    const resposta = await request(app)
      .get("/api/minha-conta/perfil")
      .set("Authorization", `Bearer ${redefinicaoToken}`);

    expect(resposta.status).toBe(401);
  });

  it("Deve responder 429 ao exceder o limite de solicitações por IP", async () => {
    for (let i = 0; i < SOLICITAR_RECUPERACAO_RATE_LIMIT.limit; i += 1) {
      const resposta = await postar("solicitar", { email: "x@amcg.org" });
      expect(resposta.status).toBe(200);
    }

    const bloqueada = await postar("solicitar", { email: "x@amcg.org" });

    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body).toEqual({ error: RATE_LIMIT_MESSAGE });
  });

  it("Deve somar verificar e redefinir no mesmo limite por IP", async () => {
    expect(REDEFINIR_SENHA_RATE_LIMIT).toEqual({
      windowMs: 15 * 60 * 1000,
      limit: 20,
    });
    app = criarApp({ redefinirSenha: { windowMs: 60_000, limit: 2 } });

    const verificacao = await postar("verificar", {
      email: EMAIL,
      codigo: CODIGO,
    });
    const redefinicao = await redefinir("invalido");
    const bloqueada = await postar("verificar", {
      email: EMAIL,
      codigo: CODIGO,
    });

    expect(verificacao.status).toBe(400);
    expect(redefinicao.status).toBe(400);
    expect(bloqueada.status).toBe(429);
  });
});
