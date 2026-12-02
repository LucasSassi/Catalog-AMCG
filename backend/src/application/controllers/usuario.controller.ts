import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { z } from "zod";
import { ValidationError } from "../../domain/common/errors/app-error";
import {
  MIN_SENHA_LENGTH,
  ROLE_USUARIO,
} from "../../domain/usuario/entity/usuario.constants";
import type { IUsuarioService } from "../../domain/usuario/entity/interfaces/usuario.service.interface";
import {
  createRequireAdmin,
  type AuthenticatedRequest,
} from "../middleware/auth.middleware";
import {
  CADASTRAR_RATE_LIMIT,
  createRateLimiter,
  LOGIN_RATE_LIMIT,
} from "../middleware/rate-limit.middleware";

const MAX_NOME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_SENHA_LENGTH = 128;

const nomeSchema = z
  .string()
  .trim()
  .min(1, "Nome é obrigatório")
  .max(MAX_NOME_LENGTH, `Nome deve ter no máximo ${MAX_NOME_LENGTH} caracteres`);

const emailSchema = z
  .string()
  .trim()
  .max(MAX_EMAIL_LENGTH, `E-mail deve ter no máximo ${MAX_EMAIL_LENGTH} caracteres`)
  .email("E-mail inválido");

const senhaSchema = z
  .string()
  .min(MIN_SENHA_LENGTH, `Senha deve ter no mínimo ${MIN_SENHA_LENGTH} caracteres`)
  .max(MAX_SENHA_LENGTH, `Senha deve ter no máximo ${MAX_SENHA_LENGTH} caracteres`);

const cadastrarSchema = z.object({
  nome: nomeSchema,
  email: emailSchema,
  senha: senhaSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  senha: z
    .string()
    .min(1, "Senha é obrigatória")
    .max(MAX_SENHA_LENGTH, `Senha deve ter no máximo ${MAX_SENHA_LENGTH} caracteres`),
});

const atualizarSchema = z
  .object({
    nome: nomeSchema.optional(),
    email: emailSchema.optional(),
    senha: senhaSchema.optional(),
  })
  .refine(
    (data) =>
      data.nome !== undefined ||
      data.email !== undefined ||
      data.senha !== undefined,
    { message: "Nenhum campo para atualizar" },
  );

const alterarRoleSchema = z.object({
  role: z.enum(ROLE_USUARIO),
});

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);

  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join("; ");
    throw new ValidationError(message);
  }

  return result.data;
}

function getRouteId(request: Request): string {
  const id = request.params.id;
  return Array.isArray(id) ? id[0] : id;
}

export interface CreateUsuarioControllerOptions {
  usuarioService: IUsuarioService;
  jwtSecret: string;
  loginLimiter?: RequestHandler;
  cadastrarLimiter?: RequestHandler;
}

export function createUsuarioController(
  options: CreateUsuarioControllerOptions,
): Router {
  const router = Router();
  const { usuarioService, jwtSecret } = options;
  const requireAdmin = createRequireAdmin(jwtSecret, usuarioService);
  const loginLimiter =
    options.loginLimiter ?? createRateLimiter(LOGIN_RATE_LIMIT);
  const cadastrarLimiter =
    options.cadastrarLimiter ?? createRateLimiter(CADASTRAR_RATE_LIMIT);

  router.post(
    "/cadastrar",
    cadastrarLimiter,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(cadastrarSchema, request.body);
        const usuario = await usuarioService.cadastrar(body);
        response.status(201).json(usuario);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/login",
    loginLimiter,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(loginSchema, request.body);
        const result = await usuarioService.login(body);
        response.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/",
    requireAdmin,
    async (_request: Request, response: Response, next: NextFunction) => {
      try {
        const usuarios = await usuarioService.list();
        response.status(200).json(usuarios);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/:id",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const usuario = await usuarioService.getById(getRouteId(request));
        response.status(200).json(usuario);
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    "/:id",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(atualizarSchema, request.body);
        const usuario = await usuarioService.update(getRouteId(request), body);
        response.status(200).json(usuario);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    "/:id/role",
    requireAdmin,
    async (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(alterarRoleSchema, request.body);
        const usuario = await usuarioService.alterarRole(
          request.userId!,
          getRouteId(request),
          body.role,
        );
        response.status(200).json(usuario);
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    "/:id",
    requireAdmin,
    async (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
      try {
        await usuarioService.remove(request.userId!, getRouteId(request));
        response.status(204).send();
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
