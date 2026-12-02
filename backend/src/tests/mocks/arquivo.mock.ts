function toDataUrl(contentType: string, bytes: number[]): string {
  return `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
}

function ascii(texto: string): number[] {
  return [...texto].map((caractere) => caractere.charCodeAt(0));
}

export const JPEG_DATA_URL = toDataUrl("image/jpeg", [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

export const JPEG_DATA_URL_2 = toDataUrl("image/jpeg", [0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20]);

export const PNG_DATA_URL = toDataUrl(
  "image/png",
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
);

export const WEBP_DATA_URL = toDataUrl("image/webp", [
  ...ascii("RIFF"),
  0x10,
  0x00,
  0x00,
  0x00,
  ...ascii("WEBPVP8 "),
]);

export const PDF_DATA_URL = toDataUrl("application/pdf", ascii("%PDF-1.4\n"));

export function dataUrlComTamanho(bytes: number): string {
  const conteudo = Buffer.alloc(bytes);
  conteudo.set([0xff, 0xd8, 0xff]);
  return `data:image/jpeg;base64,${conteudo.toString("base64")}`;
}

export const arquivoJpegValido = {
  url: JPEG_DATA_URL,
  contentType: "image/jpeg",
  nomeOriginal: "foto.jpg",
};
