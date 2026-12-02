/**
 * Cria o primeiro administrador ou promove um usuário existente a admin.
 *
 * Os dados vêm de variáveis de ambiente (ADMIN_EMAIL, ADMIN_NOME, ADMIN_SENHA)
 * ou de argumentos (--email, --nome, --senha); os argumentos têm prioridade.
 * Nome e senha só são exigidos quando o usuário ainda não existe; um usuário
 * existente é apenas promovido e mantém a senha atual.
 *
 * Idempotente: rodar de novo com um e-mail que já é admin não altera nada.
 *
 * Uso: npm run criar-admin
 * ou:  docker compose -f docker-compose.dev.yml exec backend npx tsx scripts/criar-admin.ts
 */
import { parseArgs } from "node:util";
import "../src/configuration/dotenv";
import { createUsuarioService } from "../src/configuration/factory/usuario.factory";
import { connectMongo, disconnectMongo } from "../src/infraestructure/db/mongo/connection";

const MENSAGENS_ACAO = {
  criado: "Administrador criado",
  promovido: "Usuário existente promovido a administrador",
  inalterado: "Usuário já era administrador; nada foi alterado",
} as const;

function lerEntrada() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      nome: { type: "string" },
      senha: { type: "string" },
    },
  });

  return {
    email: values.email ?? process.env.ADMIN_EMAIL,
    nome: values.nome ?? process.env.ADMIN_NOME,
    senha: values.senha ?? process.env.ADMIN_SENHA,
  };
}

async function main(): Promise<void> {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error("MONGO_URI não definido.");
  }

  const { email, nome, senha } = lerEntrada();

  if (!email) {
    throw new Error(
      "Informe o e-mail do administrador em ADMIN_EMAIL ou --email.",
    );
  }

  await connectMongo(mongoUri);

  try {
    const usuarioService = createUsuarioService(process.env.JWT_SECRET ?? "");
    const resultado = await usuarioService.garantirAdmin({
      email,
      ...(nome !== undefined ? { nome } : {}),
      ...(senha !== undefined ? { senha } : {}),
    });

    console.log(
      `${MENSAGENS_ACAO[resultado.acao]}: ${resultado.usuario.email} (id ${resultado.usuario.id}).`,
    );
  } finally {
    await disconnectMongo();
  }
}

main().catch((error: unknown) => {
  if (error instanceof Error) {
    console.error(`Falha ao criar administrador: ${error.message}`);
  } else {
    console.error("Falha ao criar administrador:", error);
  }
  process.exit(1);
});
