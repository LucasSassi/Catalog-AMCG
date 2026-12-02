import type { NextFunction, Request, Response } from "express";
import { errorHandler } from "../../../application/middleware/error-handler.middleware";
import { ConflictError } from "../../../domain/common/errors/app-error";

function criarResponse() {
  const response = {
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

function executar(error: unknown) {
  const response = criarResponse();
  errorHandler(
    error,
    {} as Request,
    response as unknown as Response,
    jest.fn() as NextFunction,
  );
  return response;
}

describe("Quando o errorHandler recebe um erro", () => {
  afterEach(() => jest.restoreAllMocks());

  it("Deve usar status e mensagem de AppError", () => {
    const response = executar(new ConflictError("Já existe"));

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({ error: "Já existe" });
  });

  it("Deve responder 404 para CastError em _id", () => {
    const error = Object.assign(new Error("Cast to ObjectId failed"), {
      name: "CastError",
      path: "_id",
    });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      error: "Registro não encontrado",
    });
  });

  it("Deve responder 400 para CastError em outro campo", () => {
    const error = Object.assign(new Error("Cast to Number failed"), {
      name: "CastError",
      path: "ordem",
    });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({ error: "Valor inválido" });
  });

  it("Deve responder 409 para chave duplicada do Mongo", () => {
    const error = Object.assign(new Error("E11000 duplicate key"), {
      code: 11000,
    });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      error: "Registro já cadastrado",
    });
  });

  it("Deve responder 413 para corpo muito grande", () => {
    const error = Object.assign(new Error("request entity too large"), {
      status: 413,
      statusCode: 413,
      type: "entity.too.large",
    });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(413);
    expect(response.json).toHaveBeenCalledWith({
      error: "Requisição muito grande",
    });
  });

  it("Deve usar mensagem genérica para outros erros 4xx com status", () => {
    const error = Object.assign(new Error("unsupported charset"), {
      statusCode: 415,
      type: "charset.unsupported",
    });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(415);
    expect(response.json).toHaveBeenCalledWith({ error: "Requisição inválida" });
  });

  it("Deve responder 500 e registrar erros desconhecidos", () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("falha"), { status: 503 });

    const response = executar(error);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      error: "Erro interno do servidor",
    });
    expect(log).toHaveBeenCalledWith(error);
  });
});
