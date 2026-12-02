import { ValidationError } from "./errors/app-error";

export const MAX_ARQUIVO_BYTES = 1024 * 1024;

const DATA_URL_PATTERN = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/;

export interface DataUrlDecodificada {
  contentType: string;
  buffer: Buffer;
}

export function decodeDataUrl(url: string): DataUrlDecodificada | null {
  const match = DATA_URL_PATTERN.exec(url.trim());

  if (!match) {
    return null;
  }

  return {
    contentType: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], "base64"),
  };
}

function comecaCom(buffer: Buffer, bytes: readonly number[], inicio = 0): boolean {
  return (
    buffer.length >= inicio + bytes.length &&
    bytes.every((byte, indice) => buffer[inicio + indice] === byte)
  );
}

function ascii(texto: string): number[] {
  return [...texto].map((caractere) => caractere.charCodeAt(0));
}

export function conteudoConfereComTipo(
  buffer: Buffer,
  contentType: string,
): boolean {
  switch (contentType) {
    case "image/jpeg":
      return comecaCom(buffer, [0xff, 0xd8, 0xff]);
    case "image/png":
      return comecaCom(buffer, [0x89, 0x50, 0x4e, 0x47]);
    case "image/webp":
      return comecaCom(buffer, ascii("RIFF")) && comecaCom(buffer, ascii("WEBP"), 8);
    case "application/pdf":
      return comecaCom(buffer, ascii("%PDF"));
    default:
      return false;
  }
}

export interface ValidarArquivoDataUrlOptions {
  contentType: string;
  maxBytes: number;
}

export function validarArquivoDataUrl(
  url: string,
  options: ValidarArquivoDataUrlOptions,
): void {
  const decodificada = decodeDataUrl(url);

  if (!decodificada) {
    throw new ValidationError("O arquivo deve ser enviado em base64 (data URL)");
  }

  if (decodificada.contentType !== options.contentType) {
    throw new ValidationError(
      "Tipo do arquivo não confere com o tipo de conteúdo informado",
    );
  }

  if (decodificada.buffer.byteLength === 0) {
    throw new ValidationError("O arquivo está vazio");
  }

  if (decodificada.buffer.byteLength > options.maxBytes) {
    const limiteMb = (options.maxBytes / (1024 * 1024)).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
    });
    throw new ValidationError(`O arquivo deve ter no máximo ${limiteMb} MB`);
  }

  if (!conteudoConfereComTipo(decodificada.buffer, options.contentType)) {
    throw new ValidationError(
      "O conteúdo do arquivo não corresponde ao tipo informado",
    );
  }
}
