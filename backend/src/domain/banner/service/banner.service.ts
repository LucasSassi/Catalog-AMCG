import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors/app-error";
import {
  conteudoConfereComTipo,
  decodeDataUrl,
  type DataUrlDecodificada,
} from "../../common/data-url";
import {
  BANNER_CONTENT_TYPES,
  MAX_BANNER_IMAGEM_BYTES,
  MAX_BANNERS_ATIVOS,
  type BannerVariante,
} from "../entity/banner.constants";
import type {
  AtualizarBannerInput,
  Banner,
  BannerArquivo,
  BannerCatalogo,
  BannerImagem,
  BannerResumo,
  CadastrarBannerInput,
} from "../entity/banner.entity";
import type { IBannerService } from "../entity/interfaces/banner.service.interface";
import type { IBannerRepositoryRead } from "../repository/banner.repository.read";
import type { IBannerRepositoryWrite } from "../repository/banner.repository.write";

const LINK_PATTERN = /^(\/(?!\/)|https?:\/\/)/i;

export interface BannerServiceDeps {
  readRepository: IBannerRepositoryRead;
  writeRepository: IBannerRepositoryWrite;
}

function estaVigente(
  banner: Pick<BannerResumo, "ativo" | "inicioEm" | "fimEm">,
  agora: Date,
): boolean {
  return (
    banner.ativo &&
    (!banner.inicioEm || banner.inicioEm.getTime() <= agora.getTime()) &&
    (!banner.fimEm || banner.fimEm.getTime() >= agora.getTime())
  );
}

function decodeImagemBanner(url: string): DataUrlDecodificada {
  const decodificada = decodeDataUrl(url);

  if (!decodificada) {
    throw new ValidationError("A imagem do banner deve ser enviada como arquivo");
  }

  return decodificada;
}

export class BannerService implements IBannerService {
  private readonly readRepository: IBannerRepositoryRead;
  private readonly writeRepository: IBannerRepositoryWrite;

  constructor(deps: BannerServiceDeps) {
    this.readRepository = deps.readRepository;
    this.writeRepository = deps.writeRepository;
  }

  async cadastrar(input: CadastrarBannerInput): Promise<Banner> {
    this.validarImagem(input.imagem, "imagem");

    if (input.imagemMobile) {
      this.validarImagem(input.imagemMobile, "imagem para celular");
    }

    this.validarLink(input.link);
    this.validarPeriodo(input.inicioEm, input.fimEm);

    const ativo = input.ativo ?? true;
    const agora = new Date();
    const vigente = estaVigente(
      { ativo, inicioEm: input.inicioEm, fimEm: input.fimEm },
      agora,
    );

    if (vigente) {
      await this.validarLimiteAtivos(agora);
    }

    const banners = await this.readRepository.listResumo();
    const ordem =
      banners.reduce((max, banner) => Math.max(max, banner.ordem), -1) + 1;

    const criado = await this.writeRepository.create({
      titulo: input.titulo.trim(),
      textoAlternativo: input.textoAlternativo.trim(),
      imagem: input.imagem,
      imagemMobile: input.imagemMobile,
      link: input.link?.trim() || undefined,
      ativo,
      ordem,
      inicioEm: input.inicioEm,
      fimEm: input.fimEm,
    });

    if (vigente) {
      await this.desfazerSeExcedeuLimite(agora, async () => {
        await this.writeRepository.delete(criado.id);
      });
    }

    return criado;
  }

  list(): Promise<Banner[]> {
    return this.readRepository.list();
  }

  async getById(id: string): Promise<Banner> {
    const banner = await this.readRepository.findById(id);

    if (!banner) {
      throw new NotFoundError("Banner não encontrado");
    }

    return banner;
  }

  async update(id: string, input: AtualizarBannerInput): Promise<Banner> {
    const atual = await this.getById(id);

    if (input.imagem) {
      this.validarImagem(input.imagem, "imagem");
    }

    if (input.imagemMobile) {
      this.validarImagem(input.imagemMobile, "imagem para celular");
    }

    if (typeof input.link === "string") {
      this.validarLink(input.link);
    }

    const inicioEm =
      input.inicioEm === undefined ? atual.inicioEm : (input.inicioEm ?? undefined);
    const fimEm =
      input.fimEm === undefined ? atual.fimEm : (input.fimEm ?? undefined);
    this.validarPeriodo(inicioEm, fimEm);

    const agora = new Date();
    const passaASerVigente =
      estaVigente({ ativo: input.ativo ?? atual.ativo, inicioEm, fimEm }, agora) &&
      !estaVigente(atual, agora);

    if (passaASerVigente) {
      await this.validarLimiteAtivos(agora);
    }

    const atualizado = await this.writeRepository.update(id, {
      ...input,
      titulo: input.titulo?.trim(),
      textoAlternativo: input.textoAlternativo?.trim(),
      link:
        typeof input.link === "string" ? input.link.trim() || null : input.link,
    });

    if (!atualizado) {
      throw new NotFoundError("Banner não encontrado");
    }

    if (passaASerVigente) {
      await this.desfazerSeExcedeuLimite(agora, async () => {
        await this.writeRepository.update(id, {
          titulo: atual.titulo,
          textoAlternativo: atual.textoAlternativo,
          imagem: atual.imagem,
          imagemMobile: atual.imagemMobile ?? null,
          link: atual.link ?? null,
          ativo: atual.ativo,
          inicioEm: atual.inicioEm ?? null,
          fimEm: atual.fimEm ?? null,
        });
      });
    }

    return atualizado;
  }

  async setAtivo(id: string, ativo: boolean): Promise<Banner> {
    const atual = await this.getById(id);
    const agora = new Date();
    const passaASerVigente =
      estaVigente({ ...atual, ativo }, agora) && !estaVigente(atual, agora);

    if (passaASerVigente) {
      await this.validarLimiteAtivos(agora);
    }

    const atualizado = await this.writeRepository.update(id, { ativo });

    if (!atualizado) {
      throw new NotFoundError("Banner não encontrado");
    }

    if (passaASerVigente) {
      await this.desfazerSeExcedeuLimite(agora, async () => {
        await this.writeRepository.update(id, { ativo: atual.ativo });
      });
    }

    return atualizado;
  }

  async reordenar(ids: string[]): Promise<Banner[]> {
    const banners = await this.readRepository.list();
    const existentes = new Set(banners.map((banner) => banner.id));
    const informados = new Set(ids);

    if (
      informados.size !== ids.length ||
      informados.size !== existentes.size ||
      ids.some((id) => !existentes.has(id))
    ) {
      throw new ValidationError(
        "A nova ordem deve conter todos os banners, sem repetição",
      );
    }

    await this.writeRepository.updateOrdem(ids);
    return this.readRepository.list();
  }

  async remove(id: string): Promise<void> {
    const removido = await this.writeRepository.delete(id);

    if (!removido) {
      throw new NotFoundError("Banner não encontrado");
    }
  }

  async listCatalogo(agora: Date = new Date()): Promise<BannerCatalogo[]> {
    const banners = await this.readRepository.listResumo();

    return banners
      .filter((banner) => estaVigente(banner, agora))
      .map((banner) => {
        const versao = banner.updatedAt.getTime();

        return {
          id: banner.id,
          titulo: banner.titulo,
          textoAlternativo: banner.textoAlternativo,
          ...(banner.link ? { link: banner.link } : {}),
          imagemUrl: `/api/banners/${banner.id}/imagem?v=${versao}`,
          ...(banner.temImagemMobile
            ? {
                imagemMobileUrl: `/api/banners/${banner.id}/imagem?variante=mobile&v=${versao}`,
              }
            : {}),
        };
      });
  }

  async getImagem(
    id: string,
    variante: BannerVariante,
    agora: Date = new Date(),
  ): Promise<BannerArquivo> {
    const banner = await this.getById(id);

    if (!estaVigente(banner, agora)) {
      throw new NotFoundError("Banner não encontrado");
    }

    const imagem = variante === "mobile" ? banner.imagemMobile : banner.imagem;

    if (!imagem) {
      throw new NotFoundError("Imagem não encontrada");
    }

    const { buffer, contentType } = decodeImagemBanner(imagem.url);
    return { buffer, contentType, variante };
  }

  private validarImagem(imagem: BannerImagem, rotulo: string): void {
    const { contentType, buffer } = decodeImagemBanner(imagem.url);
    const permitidos: readonly string[] = BANNER_CONTENT_TYPES;

    if (!permitidos.includes(contentType)) {
      throw new ValidationError(
        `A ${rotulo} deve ser JPG, PNG ou WebP`,
      );
    }

    if (buffer.byteLength === 0) {
      throw new ValidationError(`A ${rotulo} está vazia`);
    }

    if (buffer.byteLength > MAX_BANNER_IMAGEM_BYTES) {
      throw new ValidationError(`A ${rotulo} deve ter no máximo 1,5 MB`);
    }

    if (!conteudoConfereComTipo(buffer, contentType)) {
      throw new ValidationError(
        `O conteúdo da ${rotulo} não corresponde ao tipo informado`,
      );
    }
  }

  private validarLink(link: string | undefined): void {
    if (link && link.trim() && !LINK_PATTERN.test(link.trim())) {
      throw new ValidationError(
        "O link deve começar com / (página do catálogo) ou http(s)://",
      );
    }
  }

  private validarPeriodo(inicioEm?: Date, fimEm?: Date): void {
    if (inicioEm && fimEm && fimEm.getTime() < inicioEm.getTime()) {
      throw new ValidationError("A data de fim deve ser depois da data de início");
    }
  }

  private async contarVigentes(agora: Date): Promise<number> {
    const banners = await this.readRepository.listResumo();
    return banners.filter((banner) => estaVigente(banner, agora)).length;
  }

  private erroLimiteAtivos(): ConflictError {
    return new ConflictError(
      `Limite de ${MAX_BANNERS_ATIVOS} banners ativos atingido. Desative outro banner primeiro`,
    );
  }

  private async validarLimiteAtivos(agora: Date): Promise<void> {
    if ((await this.contarVigentes(agora)) >= MAX_BANNERS_ATIVOS) {
      throw this.erroLimiteAtivos();
    }
  }

  private async desfazerSeExcedeuLimite(
    agora: Date,
    desfazer: () => Promise<void>,
  ): Promise<void> {
    if ((await this.contarVigentes(agora)) > MAX_BANNERS_ATIVOS) {
      await desfazer();
      throw this.erroLimiteAtivos();
    }
  }
}
