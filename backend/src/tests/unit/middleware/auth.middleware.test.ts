import type { Application, NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import {
  type AuthenticatedRequest,
  type VerificadorUsuario,
  createAuthMiddleware,
  createRequireAdmin,
  registrarVerificadorUsuario,
} from "../../../application/middleware/auth.middleware";
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../../domain/common/errors/app-error";
import type { UsuarioPublico } from "../../../domain/usuario/entity/usuario.entity";
import type { RoleUsuario } from "../../../domain/usuario/entity/usuario.constants";

const SECRET = "segredo-de-teste";
const USUARIO_ID = "507f1f77bcf86cd799439011";

function assinar(
  payload: { sub: string; email: string; role?: RoleUsuario },
  options: jwt.SignOptions = {},
): string {
  return jwt.sign(payload, SECRET, options);
}

function criarRequest(
  token?: string,
  locals: Record<string, unknown> = {},
): AuthenticatedRequest {
  return {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    app: { locals },
  } as unknown as AuthenticatedRequest;
}

function criarUsuario(role: RoleUsuario): UsuarioPublico {
  return {
    id: USUARIO_ID,
    nome: "Admin",
    email: "admin@teste.com",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function criarVerificador(
  impl: VerificadorUsuario["getById"],
): VerificadorUsuario & { getById: jest.Mock } {
  return { getById: jest.fn(impl) };
}

async function executarAdmin(
  request: AuthenticatedRequest,
  verificador?: VerificadorUsuario,
) {
  const next = jest.fn() as jest.Mock & NextFunction;
  await createRequireAdmin(SECRET, verificador)(
    request,
    {} as Response,
    next,
  );
  return next;
}

const tokenAdmin = () =>
  assinar({ sub: USUARIO_ID, email: "admin@teste.com", role: "admin" });

describe("Quando o createAuthMiddleware recebe um token", () => {
  it("Deve chamar next sem erro e preencher o usuário para token válido", () => {
    const request = criarRequest(tokenAdmin());
    const next = jest.fn();

    createAuthMiddleware(SECRET)(request, {} as Response, next);

    expect(next).toHaveBeenCalledWith();
    expect(request.userId).toBe(USUARIO_ID);
    expect(request.userRole).toBe("admin");
  });

  it("Deve rejeitar com 401 token com claim aud", () => {
    const token = assinar(
      { sub: USUARIO_ID, email: "admin@teste.com", role: "admin" },
      { audience: "outro-servico" },
    );
    const next = jest.fn();

    createAuthMiddleware(SECRET)(criarRequest(token), {} as Response, next);

    const erro = next.mock.calls[0][0];
    expect(erro).toBeInstanceOf(UnauthorizedError);
    expect(erro.statusCode).toBe(401);
  });
});

describe("Quando o createRequireAdmin valida o acesso", () => {
  it("Deve rejeitar com 401 token com claim aud sem consultar o verificador", async () => {
    const verificador = criarVerificador(async () => criarUsuario("admin"));
    const token = assinar(
      { sub: USUARIO_ID, email: "admin@teste.com", role: "admin" },
      { audience: "outro-servico" },
    );

    const next = await executarAdmin(criarRequest(token), verificador);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    expect(verificador.getById).not.toHaveBeenCalled();
  });

  it("Deve rejeitar com 403 token sem role admin sem consultar o verificador", async () => {
    const verificador = criarVerificador(async () => criarUsuario("admin"));
    const token = assinar({
      sub: USUARIO_ID,
      email: "usuario@teste.com",
      role: "usuario",
    });

    const next = await executarAdmin(criarRequest(token), verificador);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
    expect(verificador.getById).not.toHaveBeenCalled();
  });

  it("Deve repassar ao next um erro genérico quando não há verificador registrado", async () => {
    const next = await executarAdmin(criarRequest(tokenAdmin()));

    const erro = next.mock.calls[0][0];
    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(AppError);
    expect(erro.message).toBe("Verificador de usuário não configurado");
  });

  it("Deve usar o verificador registrado em app.locals", async () => {
    const verificador = criarVerificador(async () => criarUsuario("admin"));
    const app = { locals: {} } as unknown as Application;
    registrarVerificadorUsuario(app, verificador);

    const request = criarRequest(
      tokenAdmin(),
      app.locals as Record<string, unknown>,
    );
    const next = await executarAdmin(request);

    expect(next).toHaveBeenCalledWith();
    expect(verificador.getById).toHaveBeenCalledWith(USUARIO_ID);
  });

  it("Deve rejeitar com 401 quando o verificador lança CastError", async () => {
    const verificador = criarVerificador(async () => {
      throw Object.assign(new Error("Cast to ObjectId failed"), {
        name: "CastError",
      });
    });

    const next = await executarAdmin(criarRequest(tokenAdmin()), verificador);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("Deve repassar ao next erro inesperado do verificador", async () => {
    const falha = new Error("falha no banco");
    const verificador = criarVerificador(async () => {
      throw falha;
    });

    const next = await executarAdmin(criarRequest(tokenAdmin()), verificador);

    expect(next).toHaveBeenCalledWith(falha);
  });

  it("Deve rejeitar com 401 quando o usuário não existe", async () => {
    const verificador = criarVerificador(async () => {
      throw new NotFoundError("Usuário não encontrado");
    });

    const next = await executarAdmin(criarRequest(tokenAdmin()), verificador);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("Deve rejeitar com 403 quando a role no banco não é admin", async () => {
    const verificador = criarVerificador(async () =>
      criarUsuario("usuario"),
    );

    const next = await executarAdmin(criarRequest(tokenAdmin()), verificador);

    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it("Deve chamar next sem erro para admin válido", async () => {
    const verificador = criarVerificador(async () => criarUsuario("admin"));
    const request = criarRequest(tokenAdmin());

    const next = await executarAdmin(request, verificador);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(request.userRole).toBe("admin");
    expect(verificador.getById).toHaveBeenCalledWith(USUARIO_ID);
  });
});
