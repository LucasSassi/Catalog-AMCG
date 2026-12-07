export const CONFIGURACAO_COLLECTION = "configuracoes";

/** Chave do documento único com a configuração do site. */
export const CONFIGURACAO_SITE_CHAVE = "site";

export const MODO_SITE = ["CATALOGO", "INSCRICOES"] as const;
export type ModoSite = (typeof MODO_SITE)[number];

/** Modo usado enquanto não houver configuração salva. */
export const MODO_SITE_PADRAO: ModoSite = "CATALOGO";
