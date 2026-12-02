import { loadEnv } from "../../../configuration/env-constants/env";

const SEGREDO_FORTE = "a".repeat(48);

function envBase(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    MONGO_URI: "mongodb://localhost:27017/teste",
    JWT_SECRET: SEGREDO_FORTE,
    SMTP_HOST: "smtp.exemplo.com",
    ...overrides,
  };
}

describe("Quando carregar as variáveis de ambiente", () => {
  describe("Quando NODE_ENV for production", () => {
    it("Deve aceitar segredo forte e SMTP configurado", () => {
      const env = loadEnv(envBase({ NODE_ENV: "production" }));

      expect(env.JWT_SECRET).toBe(SEGREDO_FORTE);
      expect(env.SMTP_HOST).toBe("smtp.exemplo.com");
    });

    it("Deve recusar o JWT_SECRET padrão", () => {
      expect(() =>
        loadEnv(
          envBase({ NODE_ENV: "production", JWT_SECRET: "change-me-in-production" }),
        ),
      ).toThrow(/JWT_SECRET/);
    });

    it("Deve recusar JWT_SECRET com menos de 32 caracteres", () => {
      expect(() =>
        loadEnv(envBase({ NODE_ENV: "production", JWT_SECRET: "a".repeat(31) })),
      ).toThrow(/32 caracteres/);
    });

    it("Deve recusar JWT_SECRET que só tem espaços", () => {
      expect(() =>
        loadEnv(envBase({ NODE_ENV: "production", JWT_SECRET: " ".repeat(48) })),
      ).toThrow(/32 caracteres/);
    });

    it("Deve desconsiderar espaços nas pontas ao medir o JWT_SECRET", () => {
      expect(() =>
        loadEnv(
          envBase({ NODE_ENV: "production", JWT_SECRET: `  ${"a".repeat(31)}  ` }),
        ),
      ).toThrow(/32 caracteres/);
    });

    it("Deve recusar quando SMTP_HOST não estiver definido", () => {
      expect(() =>
        loadEnv(envBase({ NODE_ENV: "production", SMTP_HOST: "" })),
      ).toThrow(/SMTP_HOST/);
      expect(() =>
        loadEnv(envBase({ NODE_ENV: "production", SMTP_HOST: undefined })),
      ).toThrow(/SMTP_HOST/);
    });
  });

  describe("Quando NODE_ENV não for production", () => {
    it("Deve aceitar o JWT_SECRET padrão e SMTP ausente", () => {
      const env = loadEnv({
        NODE_ENV: "development",
        MONGO_URI: "mongodb://localhost:27017/teste",
        JWT_SECRET: "change-me-in-production",
      });

      expect(env.JWT_SECRET).toBe("change-me-in-production");
      expect(env.SMTP_HOST).toBeUndefined();
    });

    it("Deve continuar exigindo MONGO_URI", () => {
      expect(() => loadEnv({ JWT_SECRET: "x" })).toThrow(/MONGO_URI/);
    });
  });
});
