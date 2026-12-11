import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  NotFoundError,
  ValidationError,
} from "../../domain/common/errors/app-error";
import type { IUsuarioService } from "../../domain/usuario/entity/interfaces/usuario.service.interface";
import type { Usuario } from "../../domain/usuario/entity/usuario.entity";
import type { IUsuarioRepositoryRead } from "../../domain/usuario/repository/usuario.repository.read";
import type { EmailMessage, IEmailSender } from "./email/email-sender";
import {
  CODIGO_VERIFICACAO_JANELA_ENVIOS_MINUTOS,
  CODIGO_VERIFICACAO_MAX_ENVIOS,
  CODIGO_VERIFICACAO_MAX_TENTATIVAS,
  CODIGO_VERIFICACAO_REENVIO_SEGUNDOS,
  CODIGO_VERIFICACAO_VALIDADE_MINUTOS,
  escapeHtml,
  gerarCodigoVerificacao,
  hashesConferem,
} from "./verificacao/codigo-verificacao";
import type { ICodigoVerificacaoRepository } from "./verificacao/codigo-verificacao.repository";

export const RECUPERACAO_SENHA_AUDIENCE = "recuperacao-senha";

export const MENSAGEM_CODIGO_RECUPERACAO_INVALIDO =
  "Código incorreto ou expirado. Confira o código ou peça um novo código";

export const MENSAGEM_SESSAO_RECUPERACAO_INVALIDA =
  "Sessão de recuperação inválida ou expirada. Peça um novo código";

export interface RecuperacaoSenhaDeps {
  jwtSecret: string;
  usuarios: IUsuarioRepositoryRead;
  usuarioService: IUsuarioService;
  emailSender: IEmailSender;
  codigos: ICodigoVerificacaoRepository;
  agora?: () => Date;
  gerarCodigo?: () => string;
}

/**
 * Recuperação de senha por código enviado ao e-mail da conta:
 * 1. `solicitar`: envia o código; a resposta não revela se a conta existe;
 * 2. `verificar`: com o código certo, devolve o `redefinicaoToken`;
 * 3. `redefinir`: grava a senha nova; o token deixa de valer quando a senha muda.
 */
export class RecuperacaoSenhaService {
  private readonly jwtSecret: string;
  private readonly usuarios: IUsuarioRepositoryRead;
  private readonly usuarioService: IUsuarioService;
  private readonly emailSender: IEmailSender;
  private readonly codigos: ICodigoVerificacaoRepository;
  private readonly agora: () => Date;
  private readonly gerarCodigo: () => string;

  constructor(deps: RecuperacaoSenhaDeps) {
    this.jwtSecret = deps.jwtSecret;
    this.usuarios = deps.usuarios;
    this.usuarioService = deps.usuarioService;
    this.emailSender = deps.emailSender;
    this.codigos = deps.codigos;
    this.agora = deps.agora ?? (() => new Date());
    this.gerarCodigo = deps.gerarCodigo ?? gerarCodigoVerificacao;
  }

  async solicitar(email: string): Promise<{ reenvioEmSegundos: number }> {
    const resposta = { reenvioEmSegundos: CODIGO_VERIFICACAO_REENVIO_SEGUNDOS };
    const usuario = await this.buscarPorEmail(email);
    if (!usuario) return resposta;

    const chave = chaveDesafio(usuario.id);
    const agora = this.agora();
    const janelaMs = CODIGO_VERIFICACAO_JANELA_ENVIOS_MINUTOS * 60 * 1000;
    const codigo = this.gerarCodigo();
    const desafio = await this.codigos.criar({
      produtorId: chave,
      codigoHash: this.hashCodigo(usuario.id, codigo),
      expiraEm: new Date(
        agora.getTime() + CODIGO_VERIFICACAO_VALIDADE_MINUTOS * 60 * 1000,
      ),
      removerEm: new Date(agora.getTime() + janelaMs),
    });

    const vencedor = await this.codigos.findPrimeiroRecentePorProdutor(
      chave,
      new Date(agora.getTime() - CODIGO_VERIFICACAO_REENVIO_SEGUNDOS * 1000),
      CODIGO_VERIFICACAO_MAX_TENTATIVAS,
    );
    if (vencedor?.id !== desafio.id) {
      await this.codigos.delete(desafio.id);
      return resposta;
    }

    const enviosRecentes = await this.codigos.contarDesde(
      chave,
      new Date(agora.getTime() - janelaMs),
      desafio,
    );
    if (enviosRecentes > CODIGO_VERIFICACAO_MAX_ENVIOS) {
      await this.codigos.delete(desafio.id);
      return resposta;
    }

    await this.codigos.invalidarOutros(chave, desafio.id);
    void this.enviarCodigo(
      desafio.id,
      montarEmailRecuperacao(usuario.email, usuario.nome, codigo),
    );

    return resposta;
  }

  async verificar(
    email: string,
    codigo: string,
  ): Promise<{ redefinicaoToken: string }> {
    const usuario = await this.buscarPorEmail(email);
    if (!usuario) throw new ValidationError(MENSAGEM_CODIGO_RECUPERACAO_INVALIDO);

    const agora = this.agora();
    const desafio = await this.codigos.findPrimeiroRecentePorProdutor(
      chaveDesafio(usuario.id),
      new Date(
        agora.getTime() - CODIGO_VERIFICACAO_VALIDADE_MINUTOS * 60 * 1000,
      ),
      CODIGO_VERIFICACAO_MAX_TENTATIVAS,
    );
    if (!desafio || desafio.expiraEm <= agora)
      throw new ValidationError(MENSAGEM_CODIGO_RECUPERACAO_INVALIDO);

    const tentativas = await this.codigos.registrarTentativa(
      desafio.id,
      CODIGO_VERIFICACAO_MAX_TENTATIVAS,
    );
    if (
      tentativas === null ||
      !hashesConferem(this.hashCodigo(usuario.id, codigo), desafio.codigoHash) ||
      !(await this.codigos.invalidar(desafio.id))
    )
      throw new ValidationError(MENSAGEM_CODIGO_RECUPERACAO_INVALIDO);

    const redefinicaoToken = jwt.sign(
      { senha: this.hashSenhaAtual(usuario), iat: emSegundos(agora) },
      this.jwtSecret,
      {
        subject: usuario.id,
        audience: RECUPERACAO_SENHA_AUDIENCE,
        expiresIn: "10m",
        algorithm: "HS256",
      },
    );
    return { redefinicaoToken };
  }

  async redefinir(redefinicaoToken: string, novaSenha: string): Promise<void> {
    const payload = this.lerToken(redefinicaoToken);
    const usuario = await this.usuarios.findById(payload.usuarioId);
    if (
      !usuario ||
      !hashesConferem(this.hashSenhaAtual(usuario), payload.hashSenha)
    )
      throw new ValidationError(MENSAGEM_SESSAO_RECUPERACAO_INVALIDA);

    try {
      await this.usuarioService.update(usuario.id, { senha: novaSenha });
    } catch (error) {
      if (error instanceof NotFoundError)
        throw new ValidationError(MENSAGEM_SESSAO_RECUPERACAO_INVALIDA);
      throw error;
    }
  }

  private buscarPorEmail(email: string): Promise<Usuario | null> {
    return this.usuarios.findByEmail(email.toLowerCase().trim());
  }

  private async enviarCodigo(
    desafioId: string,
    mensagem: EmailMessage,
  ): Promise<void> {
    try {
      await this.emailSender.send(mensagem);
    } catch (error) {
      console.error(
        "Falha ao enviar código de recuperação de senha",
        mensagemDoErro(error),
      );
      try {
        await this.codigos.delete(desafioId);
      } catch (erroAoApagar) {
        console.error(
          "Falha ao apagar código de recuperação não enviado",
          mensagemDoErro(erroAoApagar),
        );
      }
    }
  }

  private lerToken(token: string): { usuarioId: string; hashSenha: string } {
    try {
      const payload = jwt.verify(token, this.jwtSecret, {
        audience: RECUPERACAO_SENHA_AUDIENCE,
        algorithms: ["HS256"],
        clockTimestamp: emSegundos(this.agora()),
      });
      if (
        typeof payload === "string" ||
        !payload.sub ||
        typeof payload.senha !== "string"
      )
        throw new Error();
      return { usuarioId: payload.sub, hashSenha: payload.senha };
    } catch {
      throw new ValidationError(MENSAGEM_SESSAO_RECUPERACAO_INVALIDA);
    }
  }

  private hashCodigo(usuarioId: string, codigo: string): string {
    return this.hmac(`recuperacao-senha:codigo:${usuarioId}:${codigo}`);
  }

  private hashSenhaAtual(usuario: Usuario): string {
    return this.hmac(
      `recuperacao-senha:senha:${usuario.id}:${usuario.senhaHash}`,
    );
  }

  private hmac(valor: string): string {
    return createHmac("sha256", this.jwtSecret).update(valor).digest("hex");
  }
}

function chaveDesafio(usuarioId: string): string {
  return `recuperacao-senha:${usuarioId}`;
}

function emSegundos(data: Date): number {
  return Math.floor(data.getTime() / 1000);
}

function mensagemDoErro(error: unknown): string {
  return error instanceof Error ? error.message : "Erro desconhecido";
}

function montarEmailRecuperacao(
  to: string,
  nome: string,
  codigo: string,
): EmailMessage {
  const aviso = `Ele vale por ${CODIGO_VERIFICACAO_VALIDADE_MINUTOS} minutos. Se você não pediu a recuperação de senha, ignore este e-mail: sua senha continua a mesma.`;
  return {
    to,
    subject: "Recuperação de senha — Catálogo dos Campos Gerais",
    text: [
      `Olá, ${nome}!`,
      "",
      `Seu código para criar uma nova senha é: ${codigo}`,
      "",
      aviso,
    ].join("\n"),
    html: `<p>Olá, ${escapeHtml(nome)}!</p><p>Seu código para criar uma nova senha é:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${codigo}</p><p>${aviso}</p>`,
  };
}
