import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors/app-error";
import { MAX_ARQUIVO_BYTES, validarArquivoDataUrl } from "../../common/data-url";
import type { IProdutoRepositoryWrite } from "../../produto/repository/produto.repository.write";
import {
  CEP_LENGTH,
  CNPJ_LENGTH,
  CONTENT_TYPES_IMAGEM,
  CPF_LENGTH,
  E164_PHONE_REGEX,
  MAX_DESTAQUES,
  MAX_FOTOS,
  MAX_HISTORIA_LENGTH,
  MAX_REDES_SOCIAIS,
  MIN_FOTOS,
  REGISTRO_PRODUTOR_TIPO,
  STATUS_PRODUTOR,
  TIPO_DOCUMENTO,
  isTipoRedeSocial,
  isUfBrasil,
  normalizarNumeroCadPro,
  type RegistroProdutorTipo,
  type StatusProdutor,
  type TipoDocumento,
  type TipoRedeSocial,
} from "../entity/produtor.constants";
import type { IProdutorService } from "../entity/interfaces/produtor.service.interface";
import type {
  Arquivo,
  AtualizarProdutorInput,
  CadastrarProdutorInput,
  CatalogoDestaquesProdutores,
  CatalogoProdutores,
  CatalogoProdutoresFiltros,
  Contato,
  Documento,
  Endereco,
  ListarProdutoresFiltros,
  Produtor,
  ProdutorCatalogo,
  ProdutorCatalogoResumo,
  ProdutorResumo,
  RedeSocialItem,
  RegistroProdutor,
} from "../entity/produtor.entity";
import type { IProdutorRepositoryRead } from "../repository/produtor.repository.read";
import type { IProdutorRepositoryWrite } from "../repository/produtor.repository.write";

export const CATALOG_DEFAULT_PAGE_SIZE = 12;
const CATALOG_MAX_PAGE_SIZE = 24;

export interface ProdutorServiceDeps {
  readRepository: IProdutorRepositoryRead;
  writeRepository: IProdutorRepositoryWrite;
  produtoWriteRepository: IProdutoRepositoryWrite;
}

export class ProdutorService implements IProdutorService {
  private readonly readRepository: IProdutorRepositoryRead;
  private readonly writeRepository: IProdutorRepositoryWrite;
  private readonly produtoWriteRepository: IProdutoRepositoryWrite;

  constructor(deps: ProdutorServiceDeps) {
    this.readRepository = deps.readRepository;
    this.writeRepository = deps.writeRepository;
    this.produtoWriteRepository = deps.produtoWriteRepository;
  }

  async create(input: CadastrarProdutorInput): Promise<Produtor> {
    const nomeEmpresa = this.assertNomeEmpresa(input.nomeEmpresa);
    const municipioId = this.assertMunicipioId(input.municipioId);
    const documento = this.normalizeDocumento(input.documento);
    const registros = this.normalizeRegistros(input.registros);
    const contato = this.normalizeContato(input.contato);
    const endereco = this.normalizeEndereco(input.endereco);
    const exibirEndereco = this.assertExibirEndereco(input.exibirEndereco);
    const historia = this.assertHistoria(input.historia);
    const logo = this.normalizeArquivo(input.logo);
    const fotos = this.normalizeFotos(input.fotos);
    const redesSociais = this.normalizeRedesSociais(input.redesSociais);
    const site = this.normalizeOptionalSite(input.site);

    await this.assertDocumentoDisponivel(documento);
    await this.assertRegistrosDisponiveis(registros.map((r) => r.numero));

    return this.writeRepository.create({
      nomeEmpresa,
      municipioId,
      documento,
      registros,
      contato,
      endereco,
      exibirEndereco,
      historia,
      logo,
      fotos,
      redesSociais,
      ...(site !== undefined ? { site } : {}),
      ativo: true,
      status: "PENDENTE",
      destaque: false,
    });
  }

  async list(filtros?: ListarProdutoresFiltros): Promise<Produtor[]> {
    if (filtros?.status !== undefined) {
      this.assertStatus(filtros.status);
    }
    return this.readRepository.list(filtros);
  }

  async listCatalog(
    filtros: CatalogoProdutoresFiltros = {},
  ): Promise<CatalogoProdutores> {
    const pageSize = this.assertPageSize(
      filtros.pageSize ?? CATALOG_DEFAULT_PAGE_SIZE,
    );
    const lastItemId = filtros.lastItemId?.trim();

    const page = await this.readRepository.listCatalogResumoCursor({
      pageSize,
      ...(lastItemId ? { lastItemId } : {}),
    });

    return {
      produtores: page.items
        .filter(
          (produtor) => produtor.ativo && produtor.status === "APROVADO",
        )
        .map((produtor) => this.toProdutorCatalogoResumo(produtor)),
      pageSize,
      nextLastItemId: page.nextLastItemId,
      hasNext: page.nextLastItemId !== null,
    };
  }

  async listDestaques(): Promise<CatalogoDestaquesProdutores> {
    const manuais = await this.readRepository.listLimited(
      {
        ativo: true,
        status: "APROVADO",
        destaque: true,
      },
      MAX_DESTAQUES,
    );
    const selecionados = manuais.map((produtor) =>
      this.toProdutorCatalogo(produtor),
    );

    if (selecionados.length >= MAX_DESTAQUES) {
      return { produtores: selecionados };
    }

    const aleatorios = await this.readRepository.sampleApproved(
      selecionados.map((produtor) => produtor.id),
      MAX_DESTAQUES - selecionados.length,
    );

    return {
      produtores: [
        ...selecionados,
        ...aleatorios.map((produtor) => this.toProdutorCatalogo(produtor)),
      ],
    };
  }

  async getCatalogById(id: string): Promise<ProdutorCatalogo> {
    const produtor = await this.readRepository.findById(id);

    if (!produtor || !produtor.ativo || produtor.status !== "APROVADO") {
      throw new NotFoundError("Produtor não encontrado");
    }

    return this.toProdutorCatalogo(produtor);
  }

  async getById(id: string): Promise<Produtor> {
    const produtor = await this.readRepository.findById(id);

    if (!produtor) {
      throw new NotFoundError("Produtor não encontrado");
    }

    return produtor;
  }

  async setDestaque(id: string, destaque: boolean): Promise<Produtor> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produtor não encontrado");
    }

    if (!atual.ativo) {
      throw new ValidationError("Produtor inativo não pode ser destacado");
    }

    if (atual.status !== "APROVADO") {
      throw new ValidationError(
        "Somente produtores aprovados podem ser destacados",
      );
    }

    if (destaque && !atual.destaque) {
      const total = await this.readRepository.countDestaques();
      if (total >= MAX_DESTAQUES) {
        throw this.erroLimiteDestaques();
      }
    }

    const atualizado = await this.writeRepository.update(id, { destaque });

    if (!atualizado) {
      throw new NotFoundError("Produtor não encontrado");
    }

    if (destaque && !atual.destaque) {
      const total = await this.readRepository.countDestaques();
      if (total > MAX_DESTAQUES) {
        await this.writeRepository.update(id, { destaque: false });
        throw this.erroLimiteDestaques();
      }
    }

    return atualizado;
  }

  async update(id: string, input: AtualizarProdutorInput): Promise<Produtor> {
    if (
      input.nomeEmpresa === undefined &&
      input.municipioId === undefined &&
      input.documento === undefined &&
      input.registros === undefined &&
      input.contato === undefined &&
      input.endereco === undefined &&
      input.exibirEndereco === undefined &&
      input.historia === undefined &&
      input.logo === undefined &&
      input.fotos === undefined &&
      input.banner === undefined &&
      input.redesSociais === undefined &&
      input.site === undefined &&
      input.status === undefined &&
      input.motivoRejeicao === undefined
    ) {
      throw new ValidationError("Nenhum campo para atualizar");
    }

    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produtor não encontrado");
    }

    const data: {
      nomeEmpresa?: string;
      municipioId?: string;
      documento?: Documento;
      registros?: RegistroProdutor[];
      contato?: Contato;
      endereco?: Endereco;
      exibirEndereco?: boolean;
      historia?: string;
      logo?: Arquivo | null;
      fotos?: Arquivo[];
      banner?: Arquivo | null;
      redesSociais?: RedeSocialItem[];
      site?: string | null;
      status?: StatusProdutor;
      motivoRejeicao?: string | null;
      revisao?: number;
      origemPendencia?: "CADASTRO" | "ALTERACAO" | null;
      camposAlterados?: string[];
      alteradoPor?: string;
      alteradoEm?: Date;
      revisaoEsperada?: number;
      ativo?: boolean;
      destaque?: boolean;
    } = {};

    if (input.nomeEmpresa !== undefined) {
      data.nomeEmpresa = this.assertNomeEmpresa(input.nomeEmpresa);
    }

    if (input.municipioId !== undefined) {
      data.municipioId = this.assertMunicipioId(input.municipioId);
    }

    if (input.documento !== undefined) {
      const documento = this.normalizeDocumento(input.documento);
      if (!this.mesmoDocumento(documento, atual.documento)) {
        await this.assertDocumentoDisponivel(documento, id);
        data.documento = documento;
      }
    }

    if (input.registros !== undefined) {
      const registros = this.normalizeRegistros(input.registros);
      const numerosAtuais = new Set(atual.registros.map((r) => r.numero));
      const novosNumeros = registros
        .map((r) => r.numero)
        .filter((numero) => !numerosAtuais.has(numero));
      await this.assertRegistrosDisponiveis(novosNumeros);
      data.registros = registros;
    }

    if (input.contato !== undefined) {
      data.contato = this.normalizeContato(input.contato);
    }

    if (input.endereco !== undefined) {
      data.endereco = this.normalizeEndereco(input.endereco);
    }

    if (input.exibirEndereco !== undefined) {
      data.exibirEndereco = this.assertExibirEndereco(input.exibirEndereco);
    }

    if (input.historia !== undefined) {
      data.historia = this.assertHistoria(input.historia);
    }

    const arquivosExistentes = new Map(
      [atual.logo, atual.banner, ...atual.fotos]
        .filter((arquivo): arquivo is Arquivo => arquivo !== undefined)
        .map((arquivo) => [arquivo.url, arquivo.contentType] as const),
    );

    if (input.logo !== undefined) {
      data.logo =
        input.logo === null
          ? null
          : this.normalizeArquivo(input.logo, arquivosExistentes);
    }

    if (input.fotos !== undefined) {
      data.fotos = this.normalizeFotos(input.fotos, 0, arquivosExistentes);
    }

    if (input.banner !== undefined) {
      data.banner =
        input.banner === null
          ? null
          : this.normalizeArquivo(input.banner, arquivosExistentes);
    }

    if (input.redesSociais !== undefined) {
      data.redesSociais = this.normalizeRedesSociais(input.redesSociais);
    }

    if (input.site !== undefined) {
      data.site =
        input.site === null
          ? null
          : (this.normalizeOptionalSite(input.site) ?? null);
    }

    const campos = [
      "nomeEmpresa",
      "municipioId",
      "documento",
      "registros",
      "contato",
      "endereco",
      "exibirEndereco",
      "historia",
      "logo",
      "fotos",
      "banner",
      "redesSociais",
      "site",
    ] as const;
    const alterados = campos.filter(
      (campo) =>
        data[campo] !== undefined &&
        JSON.stringify(data[campo] ?? null) !==
          JSON.stringify(atual[campo] ?? null),
    );
    if (input.revisao !== undefined && input.revisao !== (atual.revisao ?? 0))
      throw new ConflictError(
        "Perfil alterado. Atualize a página antes de continuar",
      );
    data.revisaoEsperada = input.revisao ?? atual.revisao ?? 0;
    if (alterados.length && input.status !== undefined)
      throw new ValidationError(
        "Salve as alterações antes de decidir a aprovação",
      );
    if (input.status === "APROVADO") {
      data.ativo = true;
      data.origemPendencia = null;
      data.camposAlterados = [];
    } else if (input.status !== undefined) {
      data.ativo = false;
      data.destaque = false;
    }
    if (input.status !== undefined) {
      this.assertStatus(input.status);
      data.status = input.status;

      if (input.status === "REJEITADO") {
        const motivo =
          input.motivoRejeicao?.trim() ?? atual.motivoRejeicao?.trim();
        if (!motivo) {
          throw new ValidationError("Motivo da rejeição é obrigatório");
        }
        data.motivoRejeicao = motivo;
      } else {
        data.motivoRejeicao = null;
      }
    } else if (input.motivoRejeicao !== undefined) {
      throw new ValidationError(
        "Motivo da rejeição só pode ser informado quando o status for REJEITADO",
      );
    }

    if (alterados.length) {
      data.status = "ALTERADO";
      data.ativo = false;
      data.destaque = false;
      data.motivoRejeicao = null;
      data.origemPendencia = "ALTERACAO";
      data.camposAlterados = [
        ...new Set([
          ...((atual.status === "PENDENTE" || atual.status === "ALTERADO") ? (atual.camposAlterados ?? []) : []),
          ...alterados,
        ]),
      ];
      data.alteradoPor = input.autorId;
      data.alteradoEm = new Date();
    }
    const atualizado = await this.writeRepository.update(id, data);

    if (!atualizado) {
      throw new ConflictError(
        "Perfil alterado. Atualize a página antes de continuar",
      );
    }

    if (!this.estaVisivel(atualizado)) {
      await this.produtoWriteRepository.removerDestaquesDoProdutor(id);
    }

    return atualizado;
  }

  async remove(id: string): Promise<void> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produtor não encontrado");
    }

    if (!atual.ativo) {
      return;
    }

    const atualizado = await this.writeRepository.softDelete(id);

    if (!atualizado) {
      throw new NotFoundError("Produtor não encontrado");
    }

    await this.produtoWriteRepository.removerDestaquesDoProdutor(id);
  }

  async hardRemove(id: string): Promise<void> {
    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Produtor não encontrado");
    }

    const removed = await this.writeRepository.hardDelete(id);

    if (!removed) {
      throw new NotFoundError("Produtor não encontrado");
    }
  }

  private assertPageSize(pageSize: number): number {
    if (!Number.isInteger(pageSize) || pageSize < 1) {
      throw new ValidationError(
        "pageSize deve ser um inteiro maior ou igual a 1",
      );
    }
    if (pageSize > CATALOG_MAX_PAGE_SIZE) {
      throw new ValidationError(`pageSize máximo é ${CATALOG_MAX_PAGE_SIZE}`);
    }
    return pageSize;
  }

  private toProdutorCatalogoResumo(
    produtor: ProdutorResumo,
  ): ProdutorCatalogoResumo {
    return {
      id: produtor.id,
      nome: produtor.nomeEmpresa,
      municipio: produtor.cidade,
      destaque: produtor.destaque,
      ...(produtor.logo !== undefined
        ? { logo: produtor.logo }
        : produtor.primeiraFoto !== undefined
          ? { foto: produtor.primeiraFoto }
          : {}),
    };
  }

  private toProdutorCatalogo(produtor: Produtor): ProdutorCatalogo {
    return {
      id: produtor.id,
      nome: produtor.nomeEmpresa,
      municipio: produtor.endereco.cidade,
      telefone: produtor.contato.telefone,
      destaque: produtor.destaque,
      historia: produtor.historia,
      ...(produtor.logo !== undefined ? { logo: produtor.logo } : {}),
      fotos: produtor.fotos,
      ...(produtor.banner !== undefined ? { banner: produtor.banner } : {}),
      ...(produtor.exibirEndereco
        ? {
            endereco: {
              cep: produtor.endereco.cep,
              rua: produtor.endereco.rua,
              bairro: produtor.endereco.bairro,
              cidade: produtor.endereco.cidade,
              estado: produtor.endereco.estado,
            },
          }
        : {}),
      redesSociais: produtor.redesSociais,
      ...(produtor.site !== undefined ? { site: produtor.site } : {}),
    };
  }

  private estaVisivel(produtor: Produtor): boolean {
    return produtor.ativo && produtor.status === "APROVADO";
  }

  private mesmoDocumento(novo: Documento, atual: Documento): boolean {
    if (novo.tipo !== atual.tipo) {
      return false;
    }
    if (novo.tipo === "CAD_PRO") {
      return novo.numero === normalizarNumeroCadPro(atual.numero);
    }
    return novo.numero === atual.numero;
  }

  private async assertDocumentoDisponivel(
    documento: Documento,
    ignorarProdutorId?: string,
  ): Promise<void> {
    const existing = await this.readRepository.findByDocumentoNumero(
      documento.numero,
      documento.tipo,
    );
    if (existing && existing.id !== ignorarProdutorId) {
      throw new ConflictError("Documento já cadastrado");
    }
  }

  private async assertRegistrosDisponiveis(numeros: string[]): Promise<void> {
    const unique = new Set<string>();

    for (const numero of numeros) {
      if (unique.has(numero)) {
        throw new ValidationError(
          "Números de registro duplicados no mesmo cadastro",
        );
      }
      unique.add(numero);

      const existing = await this.readRepository.findByRegistroNumero(numero);
      if (existing) {
        throw new ConflictError("Número de registro já cadastrado");
      }
    }
  }

  private assertNomeEmpresa(nomeEmpresa: string): string {
    const trimmed = nomeEmpresa.trim();
    if (!trimmed) {
      throw new ValidationError("Nome da empresa é obrigatório");
    }
    return trimmed;
  }

  private assertMunicipioId(municipioId: string): string {
    const trimmed = municipioId.trim();
    if (!trimmed) {
      throw new ValidationError("Município é obrigatório");
    }
    return trimmed;
  }

  private assertHistoria(historia: string): string {
    const trimmed = historia.trim();
    if (!trimmed) {
      throw new ValidationError("História do produtor é obrigatória");
    }
    if (trimmed.length > MAX_HISTORIA_LENGTH) {
      throw new ValidationError(
        `História deve ter no máximo ${MAX_HISTORIA_LENGTH} caracteres`,
      );
    }
    return trimmed;
  }

  private normalizeFotos(
    fotos: Arquivo[],
    minFotos = MIN_FOTOS,
    arquivosExistentes: ReadonlyMap<string, string> = new Map(),
  ): Arquivo[] {
    if (!Array.isArray(fotos)) {
      throw new ValidationError("Fotos inválidas");
    }

    if (fotos.length < minFotos || fotos.length > MAX_FOTOS) {
      throw new ValidationError(
        `Fotos deve ter entre ${minFotos} e ${MAX_FOTOS} itens`,
      );
    }

    return fotos.map((foto) => this.normalizeArquivo(foto, arquivosExistentes));
  }

  private normalizeArquivo(
    arquivo: Arquivo,
    arquivosExistentes: ReadonlyMap<string, string> = new Map(),
  ): Arquivo {
    const url = arquivo.url.trim();
    const contentType = arquivo.contentType.trim().toLowerCase();
    const nomeOriginal = arquivo.nomeOriginal.trim();

    if (!url) {
      throw new ValidationError("URL do arquivo é obrigatória");
    }

    if (!(CONTENT_TYPES_IMAGEM as readonly string[]).includes(contentType)) {
      throw new ValidationError("Tipo de conteúdo do arquivo inválido");
    }

    if (!nomeOriginal) {
      throw new ValidationError("Nome original do arquivo é obrigatório");
    }

    if (arquivosExistentes.get(url) !== contentType) {
      validarArquivoDataUrl(url, {
        contentType,
        maxBytes: MAX_ARQUIVO_BYTES,
      });
    }

    return { url, contentType, nomeOriginal };
  }

  private erroLimiteDestaques(): ValidationError {
    return new ValidationError(
      `Limite de ${MAX_DESTAQUES} destaques atingido — remova um destaque antes`,
    );
  }

  private normalizeRedesSociais(
    redesSociais: RedeSocialItem[] | undefined,
  ): RedeSocialItem[] {
    if (redesSociais === undefined) {
      return [];
    }

    if (!Array.isArray(redesSociais)) {
      throw new ValidationError("Redes sociais inválidas");
    }

    if (redesSociais.length > MAX_REDES_SOCIAIS) {
      throw new ValidationError(`Máximo de ${MAX_REDES_SOCIAIS} redes sociais`);
    }

    const tipos = new Set<TipoRedeSocial>();

    return redesSociais.map((rede) => {
      if (!isTipoRedeSocial(rede.tipo)) {
        throw new ValidationError("Tipo de rede social inválido");
      }

      if (tipos.has(rede.tipo)) {
        throw new ValidationError(
          "Não é permitido cadastrar o mesmo tipo de rede social mais de uma vez",
        );
      }
      tipos.add(rede.tipo);

      const handle = rede.handle.trim();
      if (!handle) {
        throw new ValidationError("Handle da rede social é obrigatório");
      }

      return { tipo: rede.tipo, handle };
    });
  }

  private normalizeOptionalText(value?: string): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    const trimmed = value.trim();
    return trimmed || undefined;
  }

  private normalizeOptionalSite(value?: string): string | undefined {
    const trimmed = this.normalizeOptionalText(value);
    if (trimmed === undefined) {
      return undefined;
    }

    let protocolo: string;
    try {
      protocolo = new URL(trimmed).protocol;
    } catch {
      throw new ValidationError("Site inválido");
    }

    if (protocolo !== "http:" && protocolo !== "https:") {
      throw new ValidationError("Site deve começar com http:// ou https://");
    }

    return trimmed;
  }

  private normalizeDocumento(documento: Documento): Documento {
    if (!TIPO_DOCUMENTO.includes(documento.tipo)) {
      throw new ValidationError("Tipo de documento inválido");
    }

    let numero = documento.numero.trim();

    if (documento.tipo === "CAD_PRO") {
      numero = normalizarNumeroCadPro(numero);
    }

    if (documento.tipo === "CPF" || documento.tipo === "CNPJ") {
      numero = numero.replace(/\D/g, "");
      const expected = documento.tipo === "CPF" ? CPF_LENGTH : CNPJ_LENGTH;
      if (numero.length !== expected) {
        throw new ValidationError(
          `${documento.tipo} deve ter ${expected} dígitos`,
        );
      }
    } else {
      if (!numero) {
        throw new ValidationError("Número do documento é obrigatório");
      }
    }

    return { tipo: documento.tipo as TipoDocumento, numero };
  }

  private normalizeRegistros(
    registros: RegistroProdutor[],
  ): RegistroProdutor[] {
    if (!Array.isArray(registros) || registros.length === 0) {
      throw new ValidationError("Ao menos um registro é obrigatório");
    }

    return registros.map((registro) => this.normalizeRegistro(registro));
  }

  private normalizeRegistro(registro: RegistroProdutor): RegistroProdutor {
    if (!REGISTRO_PRODUTOR_TIPO.includes(registro.tipo)) {
      throw new ValidationError("Tipo de registro inválido");
    }

    const numero = registro.numero.trim();
    if (!numero) {
      throw new ValidationError("Número do registro é obrigatório");
    }

    const tipoOutros = registro.tipoOutros?.trim();
    if (registro.tipo === "Outro" && !tipoOutros) {
      throw new ValidationError(
        "Informe qual é o tipo de registro quando o tipo for Outro",
      );
    }

    return {
      tipo: registro.tipo as RegistroProdutorTipo,
      ...(registro.tipo === "Outro" && tipoOutros ? { tipoOutros } : {}),
      numero,
      ...(registro.dataEmissao !== undefined
        ? { dataEmissao: registro.dataEmissao }
        : {}),
      ...(registro.dataValidade !== undefined
        ? { dataValidade: registro.dataValidade }
        : {}),
    };
  }

  private normalizeContato(contato: Contato): Contato {
    const telefone = contato.telefone.trim();
    if (!E164_PHONE_REGEX.test(telefone)) {
      throw new ValidationError(
        "Telefone deve estar no formato E.164 (ex.: +5542999999999)",
      );
    }

    const email = contato.email.toLowerCase().trim();
    if (!email || !email.includes("@")) {
      throw new ValidationError("E-mail inválido");
    }

    return { telefone, email };
  }

  private assertExibirEndereco(exibirEndereco: boolean): boolean {
    if (typeof exibirEndereco !== "boolean") {
      throw new ValidationError(
        "Informe se o endereço deve ser exibido no site",
      );
    }
    return exibirEndereco;
  }

  private normalizeEndereco(endereco: Endereco): Endereco {
    const cep = (endereco.cep ?? "").replace(/\D/g, "");
    const rua = endereco.rua.trim();
    const bairro = endereco.bairro.trim();
    const cidade = endereco.cidade.trim();
    const estado = endereco.estado;

    if (cep.length !== CEP_LENGTH) {
      throw new ValidationError(`CEP deve ter ${CEP_LENGTH} dígitos`);
    }
    if (!rua) {
      throw new ValidationError("Rua é obrigatória");
    }
    if (!bairro) {
      throw new ValidationError("Bairro é obrigatório");
    }
    if (!cidade) {
      throw new ValidationError("Cidade é obrigatória");
    }
    if (!isUfBrasil(estado)) {
      throw new ValidationError("Estado (UF) inválido");
    }

    return {
      cep,
      rua,
      bairro,
      cidade,
      estado,
    };
  }

  private assertStatus(status: StatusProdutor): void {
    if (!STATUS_PRODUTOR.includes(status)) {
      throw new ValidationError("Status inválido");
    }
  }
}
