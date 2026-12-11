import cors from "cors";
import { createContaController } from "./application/controllers/conta.controller";
import type { IEmailSender } from "./application/services/email/email-sender";
import type { RecuperacaoSenhaService } from "./application/services/recuperacao-senha.service";
import type { ICodigoVerificacaoRepository } from "./application/services/verificacao/codigo-verificacao.repository";
import express, { type Express } from "express";
import helmet from "helmet";
import { createBannerController } from "./application/controllers/banner.controller";
import { createConfiguracaoController } from "./application/controllers/configuracao.controller";
import { createInscricaoController } from "./application/controllers/inscricao.controller";
import { createProdutorController } from "./application/controllers/produtor.controller";
import { createProdutoController } from "./application/controllers/produto.controller";
import { createUsuarioController } from "./application/controllers/usuario.controller";
import { registrarVerificadorUsuario } from "./application/middleware/auth.middleware";
import { errorHandler } from "./application/middleware/error-handler.middleware";
import {
  CADASTRAR_RATE_LIMIT,
  CATALOG_RATE_LIMIT,
  createRateLimiter,
  LOGIN_RATE_LIMIT,
  REDEFINIR_SENHA_RATE_LIMIT,
  SOLICITAR_RECUPERACAO_RATE_LIMIT,
  type RateLimitPreset,
} from "./application/middleware/rate-limit.middleware";
import { createBannerService } from "./configuration/factory/banner.factory";
import { createConfiguracaoService } from "./configuration/factory/configuracao.factory";
import { createProdutorService } from "./configuration/factory/produtor.factory";
import { createProdutoService } from "./configuration/factory/produto.factory";
import { createRecuperacaoSenhaService } from "./configuration/factory/recuperacao-senha.factory";
import { createUsuarioService } from "./configuration/factory/usuario.factory";
import type { IBannerService } from "./domain/banner/entity/interfaces/banner.service.interface";
import type { IConfiguracaoService } from "./domain/configuracao/entity/interfaces/configuracao.service.interface";
import type { IProdutorService } from "./domain/produtor/entity/interfaces/produtor.service.interface";
import type { IProdutoService } from "./domain/produto/entity/interfaces/produto.service.interface";
import type { IUsuarioService } from "./domain/usuario/entity/interfaces/usuario.service.interface";
import { verificarConexaoMongo } from "./infraestructure/db/mongo/connection";

const JSON_BODY_LIMIT = "10mb";

export interface CreateAppRateLimits {
  login?: RateLimitPreset;
  cadastrar?: RateLimitPreset;
  catalog?: RateLimitPreset;
  solicitarRecuperacao?: RateLimitPreset;
  /** Compartilhado por `recuperar-senha/verificar` e `recuperar-senha/redefinir`. */
  redefinirSenha?: RateLimitPreset;
}

export interface CreateAppOptions {
  jwtSecret: string;
  usuarioService?: IUsuarioService;
  recuperacaoSenhaService?: RecuperacaoSenhaService;
  produtorService?: IProdutorService;
  produtoService?: IProdutoService;
  bannerService?: IBannerService;
  configuracaoService?: IConfiguracaoService;
  rateLimits?: CreateAppRateLimits;
  /** Envio dos códigos do pré-cadastro e da recuperação de senha (padrão: log no console). */
  emailSender?: IEmailSender;
  codigosVerificacao?: ICodigoVerificacaoRepository;
  /** Verificação do banco usada por `/api/health` (padrão: ping no Mongo). */
  verificarBanco?: () => Promise<boolean>;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  const usuarioService =
    options.usuarioService ?? createUsuarioService(options.jwtSecret);
  const recuperacaoSenhaService =
    options.recuperacaoSenhaService ??
    createRecuperacaoSenhaService({
      jwtSecret: options.jwtSecret,
      usuarioService,
      ...(options.emailSender ? { emailSender: options.emailSender } : {}),
      ...(options.codigosVerificacao
        ? { codigos: options.codigosVerificacao }
        : {}),
    });
  const produtorService =
    options.produtorService ?? createProdutorService();
  const produtoService =
    options.produtoService ?? createProdutoService();
  const bannerService = options.bannerService ?? createBannerService();
  const configuracaoService =
    options.configuracaoService ?? createConfiguracaoService();
  const rateLimits = options.rateLimits ?? {};
  const catalogLimiter = createRateLimiter(
    rateLimits.catalog ?? CATALOG_RATE_LIMIT,
  );

  const verificarBanco = options.verificarBanco ?? (() => verificarConexaoMongo());

  registrarVerificadorUsuario(app, usuarioService);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cors());
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get("/api/health", async (_request, response) => {
    const mongoOk = await verificarBanco().catch(() => false);

    if (!mongoOk) {
      response.status(503).json({ status: "erro", mongo: "desconectado" });
      return;
    }

    response.json({ status: "ok", mongo: "conectado" });
  });

  app.use("/api/produtos/catalogo", catalogLimiter);
  app.use("/api/produtores/catalogo", catalogLimiter);
  app.use("/api/banners/catalogo", catalogLimiter);

  app.use(
    "/api/usuarios",
    createUsuarioController({
      usuarioService,
      recuperacaoSenhaService,
      jwtSecret: options.jwtSecret,
      loginLimiter: createRateLimiter(rateLimits.login ?? LOGIN_RATE_LIMIT),
      cadastrarLimiter: createRateLimiter(
        rateLimits.cadastrar ?? CADASTRAR_RATE_LIMIT,
      ),
      solicitarRecuperacaoLimiter: createRateLimiter(
        rateLimits.solicitarRecuperacao ?? SOLICITAR_RECUPERACAO_RATE_LIMIT,
      ),
      redefinirSenhaLimiter: createRateLimiter(
        rateLimits.redefinirSenha ?? REDEFINIR_SENHA_RATE_LIMIT,
      ),
    }),
  );

  app.use(
    "/api/inscricoes",
    createInscricaoController({
      produtorService,
      produtoService,
      jwtSecret: options.jwtSecret,
    }),
  );

  app.use(
    "/api/produtores",
    createProdutorController({
      produtorService,
      configuracaoService,
      jwtSecret: options.jwtSecret,
    }),
  );

  app.use(
    "/api/produtos",
    createProdutoController({
      produtoService,
      configuracaoService,
      jwtSecret: options.jwtSecret,
    }),
  );

  app.use(
    "/api/banners",
    createBannerController({
      bannerService,
      jwtSecret: options.jwtSecret,
    }),
  );

  app.use(
    "/api/configuracao",
    createConfiguracaoController({
      configuracaoService,
      jwtSecret: options.jwtSecret,
    }),
  );

  app.use(
    "/api",
    createContaController(options.jwtSecret, produtoService, produtorService, {
      ...(options.emailSender ? { emailSender: options.emailSender } : {}),
      ...(options.codigosVerificacao
        ? { codigosVerificacao: options.codigosVerificacao }
        : {}),
    }),
  );

  app.use(errorHandler);

  return app;
}
