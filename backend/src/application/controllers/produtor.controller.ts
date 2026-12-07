import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import {
  NotFoundError,
  ValidationError,
} from "../../domain/common/errors/app-error";
import type { IConfiguracaoService } from "../../domain/configuracao/entity/interfaces/configuracao.service.interface";
import {
  STATUS_PRODUTOR,
  listUfsBrasil,
} from "../../domain/produtor/entity/produtor.constants";
import {
  arquivoSchema,
  documentoSchema,
  registroSchema,
  contatoSchema,
  enderecoSchema,
  fotosSchema,
  historiaSchema,
  redesSociaisSchema,
  optionalSiteSchema,
  produtorEditableFields,
} from "./produtor.schemas";
import type { IProdutorService } from "../../domain/produtor/entity/interfaces/produtor.service.interface";
import { CATALOG_DEFAULT_PAGE_SIZE } from "../../domain/produtor/service/produtor.service";
import {
  type AuthenticatedRequest,
  createRequireAdmin,
} from "../middleware/auth.middleware";

const cadastrarSchema = z.object({
  nomeEmpresa: z.string().trim().min(1, "Nome da empresa é obrigatório"),
  municipioId: z.string().trim().min(1, "Município é obrigatório"),
  documento: documentoSchema,
  registros: z
    .array(registroSchema)
    .min(1, "Ao menos um registro é obrigatório"),
  contato: contatoSchema,
  endereco: enderecoSchema,
  exibirEndereco: z.boolean({
    error: "Informe se o endereço deve ser exibido no site",
  }),
  historia: historiaSchema,
  logo: arquivoSchema,
  fotos: fotosSchema,
  redesSociais: redesSociaisSchema.optional().default([]),
  site: optionalSiteSchema,
});

const atualizarSchema = z
  .object({
    revisao: z.number().int().min(0).optional(),
    ...produtorEditableFields,
    status: z.enum(STATUS_PRODUTOR).optional(),
    motivoRejeicao: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "REJEITADO" && !data.motivoRejeicao?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Motivo da rejeição é obrigatório quando o status for REJEITADO",
        path: ["motivoRejeicao"],
      });
    }
  })
  .refine(
    (data) =>
      data.nomeEmpresa !== undefined ||
      data.municipioId !== undefined ||
      data.documento !== undefined ||
      data.registros !== undefined ||
      data.contato !== undefined ||
      data.endereco !== undefined ||
      data.exibirEndereco !== undefined ||
      data.historia !== undefined ||
      data.logo !== undefined ||
      data.fotos !== undefined ||
      data.banner !== undefined ||
      data.redesSociais !== undefined ||
      data.site !== undefined ||
      data.status !== undefined ||
      data.motivoRejeicao !== undefined,
    { message: "Nenhum campo para atualizar" },
  );

const listQuerySchema = z.object({
  ativo: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
  status: z.enum(STATUS_PRODUTOR).optional(),
});

const catalogQuerySchema = z.object({
  pageSize: z.coerce.number().int().min(1).max(24).optional(),
  lastItemId: z
    .string()
    .trim()
    .refine(isValidObjectId, "Identificador inválido")
    .optional(),
});

const destaqueSchema = z.object({
  destaque: z.boolean(),
});

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);

  if (!result.success) {
    const message = result.error.issues
      .map((issue) => issue.message)
      .join("; ");
    throw new ValidationError(message);
  }

  return result.data;
}

function getRouteId(request: Request): string {
  const id = request.params.id;
  return Array.isArray(id) ? id[0] : id;
}

export interface CreateProdutorControllerOptions {
  produtorService: IProdutorService;
  configuracaoService: IConfiguracaoService;
  jwtSecret: string;
}

export function createProdutorController(
  options: CreateProdutorControllerOptions,
): Router {
  const router = Router();
  const { produtorService, configuracaoService, jwtSecret } = options;
  const requireAdmin = createRequireAdmin(jwtSecret);

  router.get(
    "/catalogo",
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const filtros = parseOrThrow(catalogQuerySchema, request.query);
        if (!(await configuracaoService.catalogoAberto())) {
          response.status(200).json({
            produtores: [],
            pageSize: filtros.pageSize ?? CATALOG_DEFAULT_PAGE_SIZE,
            nextLastItemId: null,
            hasNext: false,
          });
          return;
        }
        const catalogo = await produtorService.listCatalog(filtros);
        response.status(200).json(catalogo);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/catalogo/destaques",
    async (_request: Request, response: Response, next: NextFunction) => {
      try {
        if (!(await configuracaoService.catalogoAberto())) {
          response.status(200).json({ produtores: [] });
          return;
        }
        const destaques = await produtorService.listDestaques();
        response.status(200).json(destaques);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/catalogo/:id",
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        if (!(await configuracaoService.catalogoAberto())) {
          throw new NotFoundError("Produtor não encontrado");
        }
        const produtor = await produtorService.getCatalogById(
          getRouteId(request),
        );
        response.status(200).json(produtor);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(cadastrarSchema, request.body);
        const produtor = await produtorService.create(body);
        response.status(201).json(produtor);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const filtros = parseOrThrow(listQuerySchema, request.query);
        const produtores = await produtorService.list(filtros);
        response.status(200).json(produtores);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/ufs",
    requireAdmin,
    (_request: Request, response: Response, next: NextFunction) => {
      try {
        response.status(200).json(listUfsBrasil());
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
        const produtor = await produtorService.getById(getRouteId(request));
        response.status(200).json(produtor);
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
        if (body.status !== undefined && body.revisao === undefined)
          throw new ValidationError("Revisão do perfil é obrigatória");
        const produtor = await produtorService.update(getRouteId(request), {
          ...body,
          autorId: (request as AuthenticatedRequest).userId,
        });
        response.status(200).json(produtor);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    "/:id/destaque",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(destaqueSchema, request.body);
        const produtor = await produtorService.setDestaque(
          getRouteId(request),
          body.destaque,
        );
        response.status(200).json(produtor);
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    "/:id",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        await produtorService.remove(getRouteId(request));
        response.status(204).send();
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
