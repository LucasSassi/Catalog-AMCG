import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import {
  MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
  MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
  RecuperacaoSenhaService,
} from "../../../../application/services/recuperacao-senha.service";
import {
  CODIGO_VERIFICACAO_MAX_ENVIOS,
  CODIGO_VERIFICACAO_MAX_TENTATIVAS,
} from "../../../../application/services/verificacao/codigo-verificacao";
import type { Usuario } from "../../../../domain/usuario/entity/usuario.entity";
import { UsuarioService } from "../../../../domain/usuario/service/usuario.service";
import {
  FakeEmailSender,
  InMemoryCodigoVerificacaoRepository,
} from "../../../mocks/codigo-verificacao.repository.mock";
import { InMemoryUsuarioRepository } from "../../../mocks/usuario.repository.mock";

const JWT_SECRET = "recuperacao-senha-test";
const EMAIL = "ana@amcg.org";
const RESPOSTA_PADRAO = { reenvioEmSegundos: 60 };

let agora: Date;
let sequenciaCodigo: number;
let usuarios: InMemoryUsuarioRepository;
let codigos: InMemoryCodigoVerificacaoRepository;
let emailSender: FakeEmailSender;
let service: RecuperacaoSenhaService;
let usuario: Usuario;
let consoleError: jest.SpyInstance;

beforeEach(async () => {
  agora = new Date("2026-11-17T12:00:00Z");
  sequenciaCodigo = 100000;
  usuarios = new InMemoryUsuarioRepository();
  codigos = new InMemoryCodigoVerificacaoRepository(() => agora);
  emailSender = new FakeEmailSender();
  usuario = usuarios.seed({
    id: "1",
    nome: "Ana <b>",
    email: EMAIL,
    role: "usuario",
    senhaHash: await bcrypt.hash("senha-antiga", 4),
  });
  service = new RecuperacaoSenhaService({
    jwtSecret: JWT_SECRET,
    usuarios,
    usuarioService: new UsuarioService({
      readRepository: usuarios,
      writeRepository: usuarios,
      jwtSecret: JWT_SECRET,
    }),
    emailSender,
    codigos,
    agora: () => agora,
    gerarCodigo: () => String(++sequenciaCodigo),
  });
  consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

function avancar(segundos: number): void {
  agora = new Date(agora.getTime() + segundos * 1000);
}

function aguardarEnvio(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function ultimoCodigo(): string {
  return String(sequenciaCodigo);
}

async function obterToken(): Promise<string> {
  await service.solicitar(EMAIL);
  const { redefinicaoToken } = await service.verificar(EMAIL, ultimoCodigo());
  return redefinicaoToken;
}

describe("Quando solicitar a recuperação de senha", () => {
  it("Deve enviar o código para o e-mail da conta com o nome escapado no HTML", async () => {
    await expect(service.solicitar("  ANA@amcg.org ")).resolves.toEqual(
      RESPOSTA_PADRAO,
    );

    expect(emailSender.enviados).toHaveLength(1);
    const [mensagem] = emailSender.enviados;
    expect(mensagem.to).toBe(EMAIL);
    expect(mensagem.subject).toBe(
      "Recuperação de senha — Catálogo dos Campos Gerais",
    );
    expect(mensagem.text).toContain(ultimoCodigo());
    expect(mensagem.text).toContain("ignore este e-mail");
    expect(mensagem.html).toContain("Ana &lt;b&gt;");
    expect(mensagem.html).not.toContain("<b>");
  });

  it("Deve guardar o código só como hash na chave da conta", async () => {
    await service.solicitar(EMAIL);

    const [desafio] = [...codigos.items.values()];
    expect(desafio.produtorId).toBe("recuperacao-senha:1");
    expect(desafio.codigoHash).not.toContain(ultimoCodigo());
  });

  it("Deve dar a mesma resposta sem enviar quando a conta não existe", async () => {
    await expect(service.solicitar("ninguem@amcg.org")).resolves.toEqual(
      RESPOSTA_PADRAO,
    );

    expect(emailSender.enviados).toHaveLength(0);
    expect(codigos.items.size).toBe(0);
  });

  it("Deve manter o código vigente e não reenviar dentro de 60 segundos", async () => {
    await service.solicitar(EMAIL);
    const primeiroCodigo = ultimoCodigo();
    avancar(59);

    await expect(service.solicitar(EMAIL)).resolves.toEqual(RESPOSTA_PADRAO);

    expect(emailSender.enviados).toHaveLength(1);
    await expect(
      service.verificar(EMAIL, primeiroCodigo),
    ).resolves.toHaveProperty("redefinicaoToken");
  });

  it("Deve enviar um único e-mail quando os pedidos são simultâneos", async () => {
    await Promise.all([service.solicitar(EMAIL), service.solicitar(EMAIL)]);

    expect(emailSender.enviados).toHaveLength(1);
    expect(codigos.items.size).toBe(1);
  });

  it("Deve trocar o código anterior pelo novo depois de 60 segundos", async () => {
    await service.solicitar(EMAIL);
    const primeiroCodigo = ultimoCodigo();
    avancar(60);
    await service.solicitar(EMAIL);

    expect(emailSender.enviados).toHaveLength(2);
    await expect(service.verificar(EMAIL, primeiroCodigo)).rejects.toThrow(
      MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
    );
    await expect(
      service.verificar(EMAIL, ultimoCodigo()),
    ).resolves.toHaveProperty("redefinicaoToken");
  });

  it("Deve parar de enviar no limite por hora sem invalidar o código vigente", async () => {
    for (let envio = 0; envio < CODIGO_VERIFICACAO_MAX_ENVIOS; envio += 1) {
      await service.solicitar(EMAIL);
      avancar(61);
    }
    const codigoVigente = ultimoCodigo();

    await expect(service.solicitar(EMAIL)).resolves.toEqual(RESPOSTA_PADRAO);

    expect(emailSender.enviados).toHaveLength(CODIGO_VERIFICACAO_MAX_ENVIOS);
    await expect(
      service.verificar(EMAIL, codigoVigente),
    ).resolves.toHaveProperty("redefinicaoToken");

    avancar(60 * 60);
    await service.solicitar(EMAIL);
    expect(emailSender.enviados).toHaveLength(CODIGO_VERIFICACAO_MAX_ENVIOS + 1);
  });

  it("Deve responder sem esperar o SMTP terminar", async () => {
    jest.spyOn(emailSender, "send").mockReturnValue(new Promise(() => {}));

    await expect(service.solicitar(EMAIL)).resolves.toEqual(RESPOSTA_PADRAO);
  });

  it("Deve apagar o desafio e registrar a falha sem o código quando o SMTP falhar", async () => {
    emailSender.falhar = true;

    await expect(service.solicitar(EMAIL)).resolves.toEqual(RESPOSTA_PADRAO);
    await aguardarEnvio();

    expect(codigos.items.size).toBe(0);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
      ultimoCodigo(),
    );
  });

  it("Deve tratar a falha ao apagar o desafio depois da falha de SMTP", async () => {
    emailSender.falhar = true;
    jest.spyOn(codigos, "delete").mockRejectedValue(new Error("Mongo fora"));

    await expect(service.solicitar(EMAIL)).resolves.toEqual(RESPOSTA_PADRAO);
    await aguardarEnvio();

    expect(consoleError).toHaveBeenCalledTimes(2);
  });
});

describe("Quando verificar o código de recuperação", () => {
  it("Deve recusar com a mensagem genérica conta inexistente e conta sem desafio", async () => {
    await expect(
      service.verificar("ninguem@amcg.org", "123456"),
    ).rejects.toThrow(MENSAGEM_CODIGO_RECUPERACAO_INVALIDO);
    await expect(service.verificar(EMAIL, "123456")).rejects.toThrow(
      MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
    );
  });

  it("Deve recusar o código expirado", async () => {
    await service.solicitar(EMAIL);
    avancar(10 * 60);

    await expect(service.verificar(EMAIL, ultimoCodigo())).rejects.toThrow(
      MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
    );
  });

  it("Deve recusar o código certo depois de 5 tentativas erradas", async () => {
    await service.solicitar(EMAIL);
    for (
      let tentativa = 0;
      tentativa < CODIGO_VERIFICACAO_MAX_TENTATIVAS;
      tentativa += 1
    ) {
      await expect(service.verificar(EMAIL, "000000")).rejects.toThrow(
        MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
      );
    }

    await expect(service.verificar(EMAIL, ultimoCodigo())).rejects.toThrow(
      MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
    );
  });

  it("Deve aceitar o código certo na 5ª tentativa", async () => {
    await service.solicitar(EMAIL);
    for (
      let tentativa = 1;
      tentativa < CODIGO_VERIFICACAO_MAX_TENTATIVAS;
      tentativa += 1
    ) {
      await expect(service.verificar(EMAIL, "000000")).rejects.toThrow();
    }

    await expect(
      service.verificar(EMAIL, ultimoCodigo()),
    ).resolves.toHaveProperty("redefinicaoToken");
  });

  it("Deve aceitar o código uma única vez, mesmo em pedidos simultâneos", async () => {
    await service.solicitar(EMAIL);

    const resultados = await Promise.allSettled([
      service.verificar(EMAIL, ultimoCodigo()),
      service.verificar(EMAIL, ultimoCodigo()),
    ]);

    expect(
      resultados.filter((resultado) => resultado.status === "fulfilled"),
    ).toHaveLength(1);
    await expect(service.verificar(EMAIL, ultimoCodigo())).rejects.toThrow(
      MENSAGEM_CODIGO_RECUPERACAO_INVALIDO,
    );
  });

  it("Deve recusar o código enviado para outra conta", async () => {
    usuarios.seed({ id: "2", email: "bia@amcg.org", role: "usuario" });
    await service.solicitar(EMAIL);
    const codigoDaAna = ultimoCodigo();
    await service.solicitar("bia@amcg.org");

    await expect(
      service.verificar("bia@amcg.org", codigoDaAna),
    ).rejects.toThrow(MENSAGEM_CODIGO_RECUPERACAO_INVALIDO);
  });
});

describe("Quando redefinir a senha com o token de recuperação", () => {
  it("Deve gravar a senha nova e recusar o token reutilizado", async () => {
    const token = await obterToken();

    await service.redefinir(token, "senha-nova");

    const atualizado = await usuarios.findById(usuario.id);
    await expect(
      bcrypt.compare("senha-nova", atualizado!.senhaHash),
    ).resolves.toBe(true);
    await expect(service.redefinir(token, "outra-senha")).rejects.toThrow(
      MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
    );
  });

  it("Deve recusar o token expirado", async () => {
    const token = await obterToken();
    avancar(10 * 60);

    await expect(service.redefinir(token, "senha-nova")).rejects.toThrow(
      MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
    );
  });

  it("Deve recusar o token quando a conta foi apagada", async () => {
    const token = await obterToken();
    await usuarios.delete(usuario.id);

    await expect(service.redefinir(token, "senha-nova")).rejects.toThrow(
      MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
    );
  });

  it.each([
    ["outra audience", { audience: "vinculo-pre-cadastro" }, JWT_SECRET],
    ["sem audience, como o de login", {}, JWT_SECRET],
    ["outro segredo", { audience: "recuperacao-senha" }, "outro-segredo"],
    [
      "outro algoritmo",
      { audience: "recuperacao-senha", algorithm: "HS512" as const },
      JWT_SECRET,
    ],
  ])("Deve recusar token com %s", async (_caso, opcoes, segredo) => {
    const { senha } = jwt.decode(await obterToken()) as { senha: string };
    const token = jwt.sign(
      { senha, iat: Math.floor(agora.getTime() / 1000) },
      segredo,
      { subject: usuario.id, expiresIn: "10m", ...opcoes },
    );

    await expect(service.redefinir(token, "senha-nova")).rejects.toThrow(
      MENSAGEM_SESSAO_RECUPERACAO_INVALIDA,
    );
  });
});
