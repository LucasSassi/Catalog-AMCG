/**
 * Importa produtores e produtos da planilha do Catálogo AMCG 2025/2026.
 *
 * Os dados vêm de `scripts/dados-planilha/seed.json` (gerado a partir da
 * planilha) e as fotos de `scripts/dados-planilha/imagens/`. Tudo passa pelos
 * services, então as mesmas regras de validação do sistema são aplicadas.
 * Produtores e produtos entram já APROVADOS.
 *
 * Idempotente: produtor com o mesmo documento ou produto com o mesmo nome no
 * mesmo produtor já existentes são pulados.
 *
 * Uso: npx tsx scripts/import-planilha.ts
 * ou:  docker compose -f docker-compose.dev.yml exec backend npx tsx scripts/import-planilha.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import "../src/configuration/dotenv";
import { createProdutoService } from "../src/configuration/factory/produto.factory";
import { createProdutorService } from "../src/configuration/factory/produtor.factory";
import { normalizarNumeroCadPro } from "../src/domain/produtor/entity/produtor.constants";
import type {
  Arquivo,
  CadastrarProdutorInput,
  Documento,
} from "../src/domain/produtor/entity/produtor.entity";
import type { CadastrarProdutoInput } from "../src/domain/produto/entity/produto.entity";
import { connectMongo, disconnectMongo } from "../src/infraestructure/db/mongo/connection";
import { ProdutoModel } from "../src/infraestructure/db/mongo/models/produto.model";
import { ProdutorModel } from "../src/infraestructure/db/mongo/models/produtor.model";
import { ProdutorRepositoryRead } from "../src/infraestructure/repository/produtor/produtor.repository.read";

const DADOS_DIR = path.join(__dirname, "dados-planilha");
const ANO_PREMIACAO = 2025;

interface ProdutorSeed
  extends Omit<CadastrarProdutorInput, "logo" | "fotos"> {
  chave: string;
  idPlanilha: string;
  avisos: string[];
}

interface ProdutoSeed
  extends Omit<
    CadastrarProdutoInput,
    "produtorId" | "fotosAvaliacao" | "fotosDivulgacao" | "premiacoes"
  > {
  chave: string;
  codigo: string;
  produtorChave: string;
  premiado: boolean;
}

interface SeedFile {
  produtores: ProdutorSeed[];
  produtos: ProdutoSeed[];
}

interface ImagemManifest {
  [chave: string]: { arquivo: string; contentType: string };
}

function lerArquivo(nome: string, contentType: string): Arquivo {
  const bytes = readFileSync(path.join(DADOS_DIR, "imagens", nome));
  return {
    url: `data:${contentType};base64,${bytes.toString("base64")}`,
    contentType,
    nomeOriginal: nome,
  };
}

function normalizarNumeroDocumento(documento: Documento): string {
  return documento.tipo === "CAD_PRO"
    ? normalizarNumeroCadPro(documento.numero)
    : documento.numero.replace(/\D/g, "");
}

async function main(): Promise<void> {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI não definido");
  }

  const seed = JSON.parse(
    readFileSync(path.join(DADOS_DIR, "seed.json"), "utf-8"),
  ) as SeedFile;
  const imagens = JSON.parse(
    readFileSync(path.join(DADOS_DIR, "imagens", "imagens.json"), "utf-8"),
  ) as ImagemManifest;

  await connectMongo(uri);
  // O índice único antigo em produtos.registros.numero impede que produtos do
  // mesmo produtor compartilhem o registro do estabelecimento.
  await ProdutoModel.syncIndexes();
  await ProdutorModel.syncIndexes();

  const produtorService = createProdutorService();
  const produtoService = createProdutoService();
  const produtorRepository = new ProdutorRepositoryRead();
  const logo = lerArquivo("logo-placeholder.png", "image/png");
  const produtorIds = new Map<string, string>();
  let produtoresCriados = 0;
  let produtosCriados = 0;

  for (const item of seed.produtores) {
    const existente = await produtorRepository.findByDocumentoNumero(
      normalizarNumeroDocumento(item.documento),
      item.documento.tipo,
    );
    if (existente) {
      produtorIds.set(item.chave, existente.id);
      console.log(`= produtor já existe: ${item.nomeEmpresa}`);
      continue;
    }

    const primeiroProduto = seed.produtos.find(
      (produto) => produto.produtorChave === item.chave,
    );
    const foto = primeiroProduto ? imagens[primeiroProduto.chave] : undefined;
    if (!foto) {
      throw new Error(`Sem foto para o produtor ${item.nomeEmpresa}`);
    }

    const { chave, idPlanilha, avisos, ...input } = item;
    void idPlanilha;
    void avisos;
    const criado = await produtorService.create({
      ...input,
      logo,
      fotos: [lerArquivo(foto.arquivo, foto.contentType)],
    });
    await produtorService.update(criado.id, { status: "APROVADO" });
    produtorIds.set(chave, criado.id);
    produtoresCriados++;
    console.log(`+ produtor: ${item.nomeEmpresa}`);
  }

  for (const item of seed.produtos) {
    const produtorId = produtorIds.get(item.produtorChave);
    if (!produtorId) {
      throw new Error(`Produtor não encontrado para ${item.codigo}`);
    }

    const existente = await ProdutoModel.findOne({
      produtorId,
      nome: item.nome,
    }).exec();
    if (existente) {
      console.log(`= produto já existe: ${item.nome}`);
      continue;
    }

    const imagem = imagens[item.chave];
    if (!imagem) {
      throw new Error(`Sem foto para o produto ${item.chave}`);
    }
    const foto = lerArquivo(imagem.arquivo, imagem.contentType);

    const { chave, codigo, produtorChave, premiado, ...input } = item;
    void chave;
    void produtorChave;
    const criado = await produtoService.create({
      ...input,
      produtorId,
      fotosAvaliacao: [foto],
      fotosDivulgacao: [foto],
      premiacoes: premiado
        ? [
            {
              nome: "Premiação a confirmar",
              descricao:
                "Produto indicado como premiado na planilha do Catálogo AMCG 2025/2026. Nome e ano da premiação a confirmar.",
              ano: ANO_PREMIACAO,
              comprovante: foto,
            },
          ]
        : [],
    });
    await produtoService.update(criado.id, { status: "APROVADO" });
    produtosCriados++;
    console.log(`+ produto: ${codigo} ${item.nome}`);
  }

  console.log(
    `Concluído: ${produtoresCriados} produtor(es) e ${produtosCriados} produto(s) criados.`,
  );
  await disconnectMongo();
}

main().catch(async (error) => {
  console.error(error);
  await disconnectMongo().catch(() => undefined);
  process.exit(1);
});
