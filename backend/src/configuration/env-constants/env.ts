import { z } from "zod";

export const JWT_SECRET_PADRAO = "change-me-in-production";
export const MIN_JWT_SECRET_PRODUCAO = 32;

const envSchema = z.object({
  NODE_ENV: z.string().trim().optional(),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URI: z.string().min(1, "MONGO_URI is required"),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  // SMTP para o código de verificação do pré-cadastro. Sem SMTP_HOST o
  // código só aparece no log do backend (útil em desenvolvimento).
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().trim().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function validarEnvProducao(env: Env): string[] {
  if (env.NODE_ENV !== "production") {
    return [];
  }

  const problemas: string[] = [];

  if (env.JWT_SECRET === JWT_SECRET_PADRAO) {
    problemas.push("JWT_SECRET: troque o valor padrão em produção");
  } else if (env.JWT_SECRET.trim().length < MIN_JWT_SECRET_PRODUCAO) {
    problemas.push(
      `JWT_SECRET: deve ter no mínimo ${MIN_JWT_SECRET_PRODUCAO} caracteres em produção`,
    );
  }

  if (!env.SMTP_HOST) {
    problemas.push("SMTP_HOST: obrigatório em produção");
  }

  return problemas;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment variables: ${details}`);
  }

  const problemas = validarEnvProducao(parsed.data);

  if (problemas.length > 0) {
    throw new Error(`Invalid environment variables: ${problemas.join("; ")}`);
  }

  return parsed.data;
}
