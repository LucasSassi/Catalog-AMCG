import type { Application, NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../domain/common/errors/app-error";
import type { IUsuarioService } from "../../domain/usuario/entity/interfaces/usuario.service.interface";
import type { RoleUsuario } from "../../domain/usuario/entity/usuario.constants";

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  userRole?: RoleUsuario;
}

interface JwtPayload {
  sub: string;
  email: string;
  role?: RoleUsuario;
  aud?: string | string[];
}

export type VerificadorUsuario = Pick<IUsuarioService, "getById">;

const VERIFICADOR_USUARIO_KEY = "verificadorUsuario";

export function registrarVerificadorUsuario(
  app: Application,
  verificador: VerificadorUsuario,
): void {
  app.locals[VERIFICADOR_USUARIO_KEY] = verificador;
}

function obterVerificadorUsuario(
  request: Request,
  verificador?: VerificadorUsuario,
): VerificadorUsuario {
  const resolvido =
    verificador ??
    (request.app?.locals[VERIFICADOR_USUARIO_KEY] as
      | VerificadorUsuario
      | undefined);

  if (!resolvido) {
    throw new Error("Verificador de usuário não configurado");
  }

  return resolvido;
}

function authenticateRequest(
  request: AuthenticatedRequest,
  jwtSecret: string,
): void {
  const header = request.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    throw new UnauthorizedError("Token ausente");
  }

  const token = header.slice("Bearer ".length).trim();

  if (!token) {
    throw new UnauthorizedError("Token ausente");
  }

  const payload = jwt.verify(token, jwtSecret) as JwtPayload;

  if (!payload.sub || payload.aud !== undefined) {
    throw new UnauthorizedError("Token inválido");
  }

  request.userId = payload.sub;
  request.userEmail = payload.email;
  request.userRole = payload.role;
}

export function createAuthMiddleware(jwtSecret: string) {
  return (
    request: AuthenticatedRequest,
    _response: Response,
    next: NextFunction,
  ): void => {
    try {
      authenticateRequest(request, jwtSecret);
      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        next(error);
        return;
      }

      next(new UnauthorizedError("Token inválido"));
    }
  };
}

export function createRequireAdmin(
  jwtSecret: string,
  verificador?: VerificadorUsuario,
) {
  return async (
    request: AuthenticatedRequest,
    _response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      authenticateRequest(request, jwtSecret);
    } catch (error) {
      next(
        error instanceof UnauthorizedError
          ? error
          : new UnauthorizedError("Token inválido"),
      );
      return;
    }

    if (request.userRole !== "admin") {
      next(new ForbiddenError("Acesso restrito a administradores"));
      return;
    }

    try {
      const usuario = await obterVerificadorUsuario(
        request,
        verificador,
      ).getById(request.userId!);

      if (usuario.role !== "admin") {
        next(new ForbiddenError("Acesso restrito a administradores"));
        return;
      }

      request.userRole = usuario.role;
      next();
    } catch (error) {
      if (
        error instanceof NotFoundError ||
        (error instanceof Error && error.name === "CastError")
      ) {
        next(new UnauthorizedError("Usuário não encontrado"));
        return;
      }

      next(error);
    }
  };
}
