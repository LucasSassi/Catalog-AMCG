import type {
  CodigoVerificacao,
  CriarCodigoVerificacaoData,
  ICodigoVerificacaoRepository,
} from "../../application/services/verificacao/codigo-verificacao.repository";
import type {
  EmailMessage,
  IEmailSender,
} from "../../application/services/email/email-sender";

function sequenciaDoId(id: string): number {
  return Number(id.replace(/^desafio-/, ""));
}

function compararOrdem(
  a: Pick<CodigoVerificacao, "id" | "criadoEm">,
  b: Pick<CodigoVerificacao, "id" | "criadoEm">,
): number {
  return (
    a.criadoEm.getTime() - b.criadoEm.getTime() ||
    sequenciaDoId(a.id) - sequenciaDoId(b.id)
  );
}

export class InMemoryCodigoVerificacaoRepository
  implements ICodigoVerificacaoRepository
{
  readonly items = new Map<string, CodigoVerificacao>();
  readonly substituidos = new Map<string, CodigoVerificacao>();
  private sequence = 1;

  constructor(private readonly agora: () => Date = () => new Date()) {}

  async findPrimeiroRecentePorProdutor(
    produtorId: string,
    desde: Date,
    maximoTentativas: number,
  ): Promise<CodigoVerificacao | null> {
    const recentes = [...this.items.values()]
      .filter(
        (item) =>
          item.produtorId === produtorId &&
          item.criadoEm.getTime() > desde.getTime() &&
          item.tentativas < maximoTentativas,
      )
      .sort(compararOrdem);
    return recentes[0] ?? null;
  }

  async findById(id: string): Promise<CodigoVerificacao | null> {
    return this.items.get(id) ?? null;
  }

  async invalidarOutros(produtorId: string, manterId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.produtorId === produtorId && id !== manterId) {
        this.items.delete(id);
        this.substituidos.set(id, item);
      }
    }
  }

  async invalidar(id: string): Promise<boolean> {
    const item = this.items.get(id);
    if (!item) return false;
    this.items.delete(id);
    this.substituidos.set(id, item);
    return true;
  }

  async criar(data: CriarCodigoVerificacaoData): Promise<CodigoVerificacao> {
    const item: CodigoVerificacao = {
      id: `desafio-${this.sequence++}`,
      produtorId: data.produtorId,
      codigoHash: data.codigoHash,
      expiraEm: data.expiraEm,
      tentativas: 0,
      criadoEm: this.agora(),
    };
    this.items.set(item.id, item);
    return item;
  }

  async contarDesde(
    produtorId: string,
    desde: Date,
    ate?: Pick<CodigoVerificacao, "id" | "criadoEm">,
  ): Promise<number> {
    return [...this.items.values(), ...this.substituidos.values()].filter(
      (item) =>
        item.produtorId === produtorId &&
        item.criadoEm.getTime() >= desde.getTime() &&
        (!ate || compararOrdem(item, ate) <= 0),
    ).length;
  }

  async registrarTentativa(id: string, maximo: number): Promise<number | null> {
    const item = this.items.get(id);
    if (!item || item.tentativas >= maximo) return null;
    item.tentativas += 1;
    return item.tentativas;
  }

  async delete(id: string): Promise<void> {
    this.items.delete(id);
    this.substituidos.delete(id);
  }
}

export class FakeEmailSender implements IEmailSender {
  readonly enviados: EmailMessage[] = [];
  falhar = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.falhar) throw new Error("SMTP indisponível");
    this.enviados.push(message);
  }
}
