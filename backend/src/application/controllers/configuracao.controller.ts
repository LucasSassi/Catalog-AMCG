import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { ValidationError } from "../../domain/common/errors/app-error";
import { MODO_SITE } from "../../domain/configuracao/entity/configuracao.constants";
import type { IConfiguracaoService } from "../../domain/configuracao/entity/interfaces/configuracao.service.interface";
import { createRequireAdmin } from "../middleware/auth.middleware";

const modoSchema = z.object({
  modo: z.enum(MODO_SITE, { error: "Modo do site inválido" }),
});

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);

  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join("; ");
    throw new ValidationError(message);
  }

  return result.data;
}

export interface CreateConfiguracaoControllerOptions {
  configuracaoService: IConfiguracaoService;
  jwtSecret: string;
}

export function createConfiguracaoController(
  options: CreateConfiguracaoControllerOptions,
): Router {
  const router = Router();
  const { configuracaoService, jwtSecret } = options;
  const requireAdmin = createRequireAdmin(jwtSecret);

  router.get(
    "/",
    async (_request: Request, response: Response, next: NextFunction) => {
      try {
        response.status(200).json(await configuracaoService.obter());
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    "/modo",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const { modo } = parseOrThrow(modoSchema, request.body);
        response.status(200).json(await configuracaoService.alterarModo(modo));
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
