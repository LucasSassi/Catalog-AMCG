import request from "supertest";
import { createApp } from "../../../app";
import { criarUsuarioServiceComAdmins } from "../../mocks/usuario.service.mock";

const JWT_SECRET = "test-secret";

function criarApp(verificarBanco?: () => Promise<boolean>) {
  return createApp({
    jwtSecret: JWT_SECRET,
    usuarioService: criarUsuarioServiceComAdmins(JWT_SECRET, []),
    ...(verificarBanco ? { verificarBanco } : {}),
  });
}

describe("Quando consultar /api/health", () => {
  it("Deve responder 200 quando o Mongo estiver conectado", async () => {
    const response = await request(criarApp(async () => true)).get(
      "/api/health",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", mongo: "conectado" });
  });

  it("Deve responder 503 quando o Mongo estiver desconectado", async () => {
    const response = await request(criarApp(async () => false)).get(
      "/api/health",
    );

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "erro", mongo: "desconectado" });
  });

  it("Deve responder 503 quando a verificação falhar", async () => {
    const response = await request(
      criarApp(() => Promise.reject(new Error("timeout"))),
    ).get("/api/health");

    expect(response.status).toBe(503);
  });

  it("Deve usar a verificação real e responder 503 sem conexão com o Mongo", async () => {
    const response = await request(criarApp()).get("/api/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "erro", mongo: "desconectado" });
  });

  it("Deve enviar cabeçalhos de segurança sem x-powered-by", async () => {
    const response = await request(criarApp(async () => true)).get(
      "/api/health",
    );

    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["cross-origin-resource-policy"]).toBe(
      "cross-origin",
    );
  });
});
