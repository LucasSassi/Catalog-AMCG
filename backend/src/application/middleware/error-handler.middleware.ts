import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../domain/common/errors/app-error";

interface ErroComStatus {
  status?: unknown;
  statusCode?: unknown;
  type?: unknown;
}

interface ErroMongoose {
  name?: unknown;
  path?: unknown;
  code?: unknown;
}

const MENSAGENS_BODY_PARSER: Record<string, string> = {
  "entity.parse.failed": "JSON inválido",
  "entity.too.large": "Requisição muito grande",
};

function obterStatusCliente(error: ErroComStatus): number | null {
  const status =
    typeof error.status === "number" ? error.status : error.statusCode;

  if (typeof status === "number" && status >= 400 && status < 500) {
    return status;
  }

  return null;
}

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    response.status(error.statusCode).json({ error: error.message });
    return;
  }

  if (error && typeof error === "object") {
    const erroMongoose = error as ErroMongoose;

    if (erroMongoose.name === "CastError") {
      if (erroMongoose.path === "_id") {
        response.status(404).json({ error: "Registro não encontrado" });
      } else {
        response.status(400).json({ error: "Valor inválido" });
      }
      return;
    }

    if (erroMongoose.code === 11000) {
      response.status(409).json({ error: "Registro já cadastrado" });
      return;
    }

    const erroComStatus = error as ErroComStatus;
    const status = obterStatusCliente(erroComStatus);

    if (status !== null) {
      const mensagem =
        (typeof erroComStatus.type === "string"
          ? MENSAGENS_BODY_PARSER[erroComStatus.type]
          : undefined) ?? "Requisição inválida";
      response.status(status).json({ error: mensagem });
      return;
    }
  }

  console.error(error);
  response.status(500).json({ error: "Erro interno do servidor" });
}
