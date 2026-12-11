/**
 * Desafio de verificação por e-mail (o código fica só como hash).
 * `produtorId` é o id do produtor no vínculo de pré-cadastro ou a chave
 * `recuperacao-senha:<id do usuário>` na recuperação de senha.
 */
export interface CodigoVerificacao {
  id: string;
  produtorId: string;
  codigoHash: string;
  tentativas: number;
  expiraEm: Date;
  criadoEm: Date;
}

export interface CriarCodigoVerificacaoData {
  produtorId: string;
  codigoHash: string;
  expiraEm: Date;
  /** Até quando o registro é mantido para contar os envios recentes. */
  removerEm: Date;
}

export interface ICodigoVerificacaoRepository {
  /**
   * Desafio válido mais antigo do produtor criado depois de `desde` e com menos de
   * `maximoTentativas` tentativas, na ordem (criadoEm, id). Desempata pedidos simultâneos.
   */
  findPrimeiroRecentePorProdutor(
    produtorId: string,
    desde: Date,
    maximoTentativas: number,
  ): Promise<CodigoVerificacao | null>;
  /** Desafio válido (não substituído por um mais novo nem já usado). */
  findById(id: string): Promise<CodigoVerificacao | null>;
  /** Cria um desafio novo sem mexer nos anteriores do mesmo produtor. */
  criar(data: CriarCodigoVerificacaoData): Promise<CodigoVerificacao>;
  /** Invalida os desafios válidos do produtor, exceto `manterId`. */
  invalidarOutros(produtorId: string, manterId: string): Promise<void>;
  /**
   * Invalida o desafio de forma atômica (uso único).
   * Devolve `false` quando ele já estava invalidado ou não existe.
   */
  invalidar(id: string): Promise<boolean>;
  /**
   * Quantos desafios foram criados para o produtor desde a data informada, inclusive os invalidados.
   * Com `ate`, conta só os que vêm antes dele ou ele mesmo na ordem (criadoEm, id).
   */
  contarDesde(
    produtorId: string,
    desde: Date,
    ate?: Pick<CodigoVerificacao, "id" | "criadoEm">,
  ): Promise<number>;
  /**
   * Soma uma tentativa de forma atômica, só se o total ainda estiver abaixo de `maximo`.
   * Devolve o novo total ou `null` quando não registrou (limite atingido ou desafio inválido).
   */
  registrarTentativa(id: string, maximo: number): Promise<number | null>;
  delete(id: string): Promise<void>;
}
