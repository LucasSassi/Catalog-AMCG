import { z } from "zod";
import {
  CEP_LENGTH,
  E164_PHONE_REGEX,
  MAX_FOTOS,
  MAX_HISTORIA_LENGTH,
  MAX_REDES_SOCIAIS,
  MIN_FOTOS,
  REGISTRO_PRODUTOR_TIPO,
  TIPO_DOCUMENTO,
  TIPO_REDE_SOCIAL,
  UF_BRASIL,
} from "../../domain/produtor/entity/produtor.constants";

const documentoSchema = z.object({
  tipo: z.enum(TIPO_DOCUMENTO),
  numero: z.string().trim().min(1, "Número do documento é obrigatório"),
});

const registroSchema = z
  .object({
    tipo: z.enum(REGISTRO_PRODUTOR_TIPO),
    tipoOutros: z.string().trim().optional(),
    numero: z.string().trim().min(1, "Número do registro é obrigatório"),
    dataEmissao: z.coerce.date().optional(),
    dataValidade: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.tipo === "Outro" && !data.tipoOutros?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe qual é o tipo de registro quando o tipo for Outro",
        path: ["tipoOutros"],
      });
    }
  });

const contatoSchema = z.object({
  telefone: z
    .string()
    .trim()
    .regex(E164_PHONE_REGEX, "Telefone deve estar no formato E.164"),
  email: z.string().trim().email("E-mail inválido"),
});

const enderecoSchema = z.object({
  cep: z
    .string()
    .trim()
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => value.length === CEP_LENGTH, {
      message: `CEP deve ter ${CEP_LENGTH} dígitos`,
    }),
  rua: z.string().trim().min(1, "Rua é obrigatória"),
  bairro: z.string().trim().min(1, "Bairro é obrigatório"),
  cidade: z.string().trim().min(1, "Cidade é obrigatória"),
  estado: z.enum(UF_BRASIL),
});

const arquivoSchema = z.object({
  url: z.string().trim().min(1, "URL do arquivo é obrigatória"),
  contentType: z.string().trim().min(1, "Content type é obrigatório"),
  nomeOriginal: z.string().trim().min(1, "Nome original é obrigatório"),
});

const fotosSchema = z
  .array(arquivoSchema)
  .min(MIN_FOTOS, `Mínimo de ${MIN_FOTOS} foto`)
  .max(MAX_FOTOS, `Máximo de ${MAX_FOTOS} fotos`);

const historiaSchema = z
  .string()
  .trim()
  .min(1, "História do produtor é obrigatória")
  .max(
    MAX_HISTORIA_LENGTH,
    `História deve ter no máximo ${MAX_HISTORIA_LENGTH} caracteres`,
  );

const redeSocialItemSchema = z.object({
  tipo: z.enum(TIPO_REDE_SOCIAL),
  handle: z.string().trim().min(1, "Handle da rede social é obrigatório"),
});

const redesSociaisSchema = z
  .array(redeSocialItemSchema)
  .max(MAX_REDES_SOCIAIS, `Máximo de ${MAX_REDES_SOCIAIS} redes sociais`)
  .superRefine((items, ctx) => {
    const tipos = new Set<string>();
    for (const [index, item] of items.entries()) {
      if (tipos.has(item.tipo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Não é permitido cadastrar o mesmo tipo de rede social mais de uma vez",
          path: [index, "tipo"],
        });
      }
      tipos.add(item.tipo);
    }
  });

const siteSchema = z
  .string()
  .trim()
  .url("Site inválido")
  .refine((value) => /^https?:\/\//i.test(value), {
    message: "Site deve começar com http:// ou https://",
  });

const optionalSiteSchema = siteSchema
  .optional()
  .or(z.literal(""))
  .transform((value) =>
    value === "" || value === undefined ? undefined : value,
  );

export const produtorEditableFields = {
  nomeEmpresa: z
    .string()
    .trim()
    .min(1, "Nome da empresa é obrigatório")
    .optional(),
  municipioId: z.string().trim().min(1, "Município é obrigatório").optional(),
  documento: documentoSchema.optional(),
  registros: z
    .array(registroSchema)
    .min(1, "Ao menos um registro é obrigatório")
    .optional(),
  contato: contatoSchema.optional(),
  endereco: enderecoSchema.optional(),
  exibirEndereco: z.boolean().optional(),
  historia: historiaSchema.optional(),
  logo: arquivoSchema.nullable().optional(),
  fotos: z.array(arquivoSchema).max(MAX_FOTOS).optional(),
  banner: arquivoSchema.nullable().optional(),
  redesSociais: redesSociaisSchema.optional(),
  site: z
    .union([siteSchema, z.literal(""), z.null()])
    .optional(),
};

export {
  arquivoSchema,
  documentoSchema,
  registroSchema,
  contatoSchema,
  enderecoSchema,
  fotosSchema,
  historiaSchema,
  redesSociaisSchema,
  optionalSiteSchema,
};

