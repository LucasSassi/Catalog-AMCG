import { Router, type NextFunction, type Request, type Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { NotFoundError, ValidationError } from "../../domain/common/errors/app-error";
import type { IConfiguracaoService } from "../../domain/configuracao/entity/interfaces/configuracao.service.interface";
import {
  CATEGORIA_PRODUTO,
  CERTIFICACAO_CATALOGO,
  MAX_DESCRICAO_BREVE_LENGTH,
  MAX_FOTOS,
  MAX_PREMIACOES,
  MAX_REGISTROS,
  MIN_FOTOS,
  REGISTRO_PRODUTO_TIPO,
  STATUS_PRODUTO,
  UNIDADE_MEDIDA,
  listCategoriasProduto,
  listUnidadesMedida,
} from "../../domain/produto/entity/produto.constants";
import type { IProdutoService } from "../../domain/produto/entity/interfaces/produto.service.interface";
import {
  CATALOG_DEFAULT_PAGE_SIZE,
  DO_PRODUTOR_DEFAULT_PAGE_SIZE,
} from "../../domain/produto/service/produto.service";
import { type AuthenticatedRequest, createRequireAdmin } from "../middleware/auth.middleware";

const arquivoSchema = z.object({
  url: z.string().trim().min(1, "URL do arquivo é obrigatória"),
  contentType: z.string().trim().min(1, "Content type é obrigatório"),
  nomeOriginal: z.string().trim().min(1, "Nome original é obrigatório"),
});

const registroSchema = z
  .object({
    tipo: z.enum(REGISTRO_PRODUTO_TIPO),
    tipoOutros: z.string().trim().optional(),
    numero: z.string().trim().min(1, "Número do registro é obrigatório"),
    dataEmissao: z.coerce.date().optional(),
    dataValidade: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.tipo === "Outro" && !data.tipoOutros?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "tipoOutros é obrigatório quando o tipo for Outro",
        path: ["tipoOutros"],
      });
    }
  });

const premiacaoSchema = z.object({
  nome: z.string().trim().min(1, "Nome da premiação é obrigatório"),
  descricao: z.string().trim().min(1, "Descrição da premiação é obrigatória"),
  ano: z
    .number({ error: "Ano da premiação deve ser um número" })
    .int("Ano da premiação deve ser um número inteiro")
    .min(0, "Ano da premiação inválido"),
  comprovante: arquivoSchema,
});

const valorCentavosSchema = z
  .number({ error: "Valor deve ser um número inteiro em centavos" })
  .int("Valor deve ser um número inteiro em centavos")
  .min(0, "Valor não pode ser negativo");

const objectIdSchema = z
  .string()
  .trim()
  .refine(isValidObjectId, "Identificador inválido");

const descricaoBreveSchema = z
    .string()
    .trim()
    .min(1, "Descrição breve é obrigatória")
    .max(
      MAX_DESCRICAO_BREVE_LENGTH,
      `Descrição breve deve ter no máximo ${MAX_DESCRICAO_BREVE_LENGTH} caracteres`,
    );

const cadastrarSchema = z.object({
  produtorId: z.string().trim().min(1, "Produtor é obrigatório"),
  nome: z.string().trim().min(1, "Nome do produto é obrigatório"),
  descricaoBreve: descricaoBreveSchema,
  descricao: z.string().trim().min(1, "Descrição completa é obrigatória"),
  categoria: z.enum(CATEGORIA_PRODUTO),
  unidadeMedida: z.enum(UNIDADE_MEDIDA),
  registros: z
    .array(registroSchema)
    .max(MAX_REGISTROS, `Máximo de ${MAX_REGISTROS} registros`)
    .default([]),
  fotosAvaliacao: z
    .array(arquivoSchema)
    .min(MIN_FOTOS, `Ao menos ${MIN_FOTOS} foto de avaliação é obrigatória`)
    .max(MAX_FOTOS, `Máximo de ${MAX_FOTOS} fotos de avaliação`),
  fotosDivulgacao: z
    .array(arquivoSchema)
    .min(MIN_FOTOS, `Ao menos ${MIN_FOTOS} foto de divulgação é obrigatória`)
    .max(MAX_FOTOS, `Máximo de ${MAX_FOTOS} fotos de divulgação`),
  premiacoes: z
    .array(premiacaoSchema)
    .max(MAX_PREMIACOES, `Máximo de ${MAX_PREMIACOES} premiações`),
  valorCentavos: valorCentavosSchema,
  observacoes: z.string().trim().optional(),
});

const atualizarSchema = z
  .object({
    revisao: z.number().int().min(0).optional(),
    produtorId: z.string().trim().min(1, "Produtor é obrigatório").optional(),
    nome: z.string().trim().min(1, "Nome do produto é obrigatório").optional(),
    descricaoBreve: descricaoBreveSchema.optional(),
    descricao: z
      .string()
      .trim()
      .min(1, "Descrição completa é obrigatória")
      .optional(),
    categoria: z.enum(CATEGORIA_PRODUTO).optional(),
    unidadeMedida: z.enum(UNIDADE_MEDIDA).optional(),
    registros: z
      .array(registroSchema)
      .max(MAX_REGISTROS, `Máximo de ${MAX_REGISTROS} registros`)
      .optional(),
    fotosAvaliacao: z
      .array(arquivoSchema)
      .min(MIN_FOTOS, `Ao menos ${MIN_FOTOS} foto de avaliação é obrigatória`)
      .max(MAX_FOTOS, `Máximo de ${MAX_FOTOS} fotos de avaliação`)
      .optional(),
    fotosDivulgacao: z
      .array(arquivoSchema)
      .min(MIN_FOTOS, `Ao menos ${MIN_FOTOS} foto de divulgação é obrigatória`)
      .max(MAX_FOTOS, `Máximo de ${MAX_FOTOS} fotos de divulgação`)
      .optional(),
    premiacoes: z
      .array(premiacaoSchema)
      .max(MAX_PREMIACOES, `Máximo de ${MAX_PREMIACOES} premiações`)
      .optional(),
    valorCentavos: valorCentavosSchema.optional(),
    observacoes: z.string().trim().optional(),
    status: z.enum(STATUS_PRODUTO).optional(),
    motivoRejeicao: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "REJEITADO" && !data.motivoRejeicao?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Motivo da rejeição é obrigatório quando o status for REJEITADO",
        path: ["motivoRejeicao"],
      });
    }
  })
  .refine(
    (data) =>
      data.produtorId !== undefined ||
      data.nome !== undefined ||
      data.descricaoBreve !== undefined ||
      data.descricao !== undefined ||
      data.categoria !== undefined ||
      data.unidadeMedida !== undefined ||
      data.registros !== undefined ||
      data.fotosAvaliacao !== undefined ||
      data.fotosDivulgacao !== undefined ||
      data.premiacoes !== undefined ||
      data.valorCentavos !== undefined ||
      data.observacoes !== undefined ||
      data.status !== undefined ||
      data.motivoRejeicao !== undefined,
    { message: "Nenhum campo para atualizar" },
  );

const listQuerySchema = z.object({
  produtorId: z.string().trim().min(1).optional(),
  categoria: z.enum(CATEGORIA_PRODUTO).optional(),
  ativo: z
    .enum(["true", "false"])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === "true",
    ),
  status: z.enum(STATUS_PRODUTO).optional(),
});

const catalogQuerySchema = z.object({
  busca: z.string().trim().optional(),
  categoria: z.enum(CATEGORIA_PRODUTO).optional(),
  municipio: z.string().trim().optional(),
  certificacao: z.enum(CERTIFICACAO_CATALOGO).optional(),
  premiado: z
    .enum(["true", "false"])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === "true",
    ),
  pageSize: z.coerce.number().int().min(1).max(20).optional(),
  lastItemId: objectIdSchema.optional(),
});

const similaresQuerySchema = z.object({
  produtoId: z.string().trim().min(1, "Produto é obrigatório"),
});

const doProdutorQuerySchema = z.object({
  produtorId: z.string().trim().min(1, "Produtor é obrigatório"),
  excludeId: z.string().trim().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(10).optional(),
  lastItemId: objectIdSchema.optional(),
});

const destaqueSchema = z.object({
  destaque: z.boolean(),
});

const ativoSchema = z.object({
  ativo: z.boolean(),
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

export interface CreateProdutoControllerOptions {
  produtoService: IProdutoService;
  configuracaoService: IConfiguracaoService;
  jwtSecret: string;
}

export function createProdutoController(
  options: CreateProdutoControllerOptions,
): Router {
  const router = Router();
  const { produtoService, configuracaoService, jwtSecret } = options;
  const requireAdmin = createRequireAdmin(jwtSecret);

  router.get(
    "/catalogo",
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const filtros = parseOrThrow(catalogQuerySchema, request.query);
        if (!(await configuracaoService.catalogoAberto())) {
          response.status(200).json({
            produtos: [],
            categorias: [],
            municipios: [],
            certificacoes: [],
            pageSize: filtros.pageSize ?? CATALOG_DEFAULT_PAGE_SIZE,
            nextLastItemId: null,
            hasNext: false,
          });
          return;
        }
        const catalogo = await produtoService.listCatalog(filtros);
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
          response.status(200).json({ produtos: [] });
          return;
        }
        const destaques = await produtoService.listDestaques();
        response.status(200).json(destaques);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/catalogo/resumo",
    async (_request: Request, response: Response, next: NextFunction) => {
      try {
        if (!(await configuracaoService.catalogoAberto())) {
          response
            .status(200)
            .json({ produtos: 0, produtores: 0, municipios: 0, categorias: [] });
          return;
        }
        const resumo = await produtoService.getCatalogResumo();
        response.status(200).json(resumo);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/catalogo/similares",
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const filtros = parseOrThrow(similaresQuerySchema, request.query);
        if (!(await configuracaoService.catalogoAberto())) {
          response.status(200).json({ produtos: [] });
          return;
        }
        const similares = await produtoService.listSimilares(filtros);
        response.status(200).json(similares);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/catalogo/do-produtor",
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const filtros = parseOrThrow(doProdutorQuerySchema, request.query);
        if (!(await configuracaoService.catalogoAberto())) {
          response.status(200).json({
            produtos: [],
            pageSize: filtros.pageSize ?? DO_PRODUTOR_DEFAULT_PAGE_SIZE,
            nextLastItemId: null,
            hasNext: false,
          });
          return;
        }
        const produtos = await produtoService.listDoProdutor(filtros);
        response.status(200).json(produtos);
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
          throw new NotFoundError("Produto não encontrado");
        }
        const produto = await produtoService.getCatalogById(getRouteId(request));
        response.status(200).json(produto);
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
        const produto = await produtoService.create(body);
        response.status(201).json(produto);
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
        const produtos = await produtoService.list(filtros);
        response.status(200).json(produtos);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/categorias",
    requireAdmin,
    (_request: Request, response: Response, next: NextFunction) => {
      try {
        response.status(200).json(listCategoriasProduto());
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/unidades-medida",
    requireAdmin,
    (_request: Request, response: Response, next: NextFunction) => {
      try {
        response.status(200).json(listUnidadesMedida());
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
        const produto = await produtoService.getById(getRouteId(request));
        response.status(200).json(produto);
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
        if (body.status !== undefined && body.revisao === undefined) throw new ValidationError("Revisão do produto é obrigatória");
        const produto = await produtoService.update(getRouteId(request), { ...body, autorId: (request as AuthenticatedRequest).userId });
        response.status(200).json(produto);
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
        const produto = await produtoService.setDestaque(
          getRouteId(request),
          body.destaque,
        );
        response.status(200).json(produto);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    "/:id/ativo",
    requireAdmin,
    async (request: Request, response: Response, next: NextFunction) => {
      try {
        const body = parseOrThrow(ativoSchema, request.body);
        const produto = await produtoService.setAtivo(
          getRouteId(request),
          body.ativo,
        );
        response.status(200).json(produto);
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
        await produtoService.remove(getRouteId(request));
        response.status(204).send();
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
