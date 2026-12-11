import { randomInt, timingSafeEqual } from "node:crypto";

export const CODIGO_VERIFICACAO_TAMANHO = 6;
export const CODIGO_VERIFICACAO_VALIDADE_MINUTOS = 10;
export const CODIGO_VERIFICACAO_MAX_TENTATIVAS = 5;
/** Intervalo mínimo entre dois e-mails para o mesmo pré-cadastro ou conta. */
export const CODIGO_VERIFICACAO_REENVIO_SEGUNDOS = 60;
/** Máximo de códigos enviados para o mesmo pré-cadastro ou conta dentro da janela. */
export const CODIGO_VERIFICACAO_MAX_ENVIOS = 5;
export const CODIGO_VERIFICACAO_JANELA_ENVIOS_MINUTOS = 60;

export function gerarCodigoVerificacao(): string {
  return String(randomInt(0, 10 ** CODIGO_VERIFICACAO_TAMANHO)).padStart(
    CODIGO_VERIFICACAO_TAMANHO,
    "0",
  );
}

/** Compara dois hashes hexadecimais em tempo constante. */
export function hashesConferem(recebido: string, esperado: string): boolean {
  const bytesRecebidos = Buffer.from(recebido, "hex");
  const bytesEsperados = Buffer.from(esperado, "hex");
  return (
    bytesRecebidos.length === bytesEsperados.length &&
    timingSafeEqual(bytesRecebidos, bytesEsperados)
  );
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
