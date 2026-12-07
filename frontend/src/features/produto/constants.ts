export const PRODUCT_CATEGORIES = [
  'BEBIDAS_ARTESANAIS',
  'QUEIJOS_E_LACTEOS',
  'MEL_E_DERIVADOS',
  'PANIFICADOS',
  'CONSERVAS',
  'EMBUTIDOS_E_DEFUMADOS',
  'CEREAIS_E_GRAOS',
  'OUTROS',
] as const

export const PRODUCT_CATEGORY_LABELS: Record<
  (typeof PRODUCT_CATEGORIES)[number],
  string
> = {
  BEBIDAS_ARTESANAIS: 'Bebidas Artesanais',
  QUEIJOS_E_LACTEOS: 'Queijos e Lácteos',
  MEL_E_DERIVADOS: 'Mel e Derivados',
  PANIFICADOS: 'Panificados',
  CONSERVAS: 'Conservas',
  EMBUTIDOS_E_DEFUMADOS: 'Embutidos e Defumados',
  CEREAIS_E_GRAOS: 'Cereais e Grãos',
  OUTROS: 'Outros',
}

export const MEASUREMENT_UNITS = [
  'KG',
  'G',
  'UNIDADE',
  'LITRO',
  'ML',
  'DÚZIA',
  'CAIXA',
  'PACOTE',
] as const

export const PRODUCT_REGISTRATION_TYPES = [
  'SELO ARTE',
  'MAPA',
  'SUSAF',
  'SIF',
  'Outro',
] as const

export const CATALOG_CERTIFICATIONS = [
  ...PRODUCT_REGISTRATION_TYPES,
  'SIM',
] as const

export const SEAL_INFO_TYPES = [
  'SIM',
  'SUSAF',
  'SIF',
  'SELO ARTE',
  'MAPA',
] as const

export type SealInfoType = (typeof SEAL_INFO_TYPES)[number]

export const SEAL_INFO: Record<
  SealInfoType,
  { short: string; detail: string }
> = {
  SIM: {
    short:
      'SIM – Inspeção Municipal: comercialização somente dentro dos respectivos municípios.',
    detail:
      'O SIM é a fiscalização sanitária do município. O produto só pode ser vendido nos municípios cobertos por esse serviço de inspeção.',
  },
  SUSAF: {
    short:
      'SUSAF – Sistema Unificado Estadual de Sanidade Agroindustrial Familiar: comercialização em todo o estado.',
    detail:
      'O SUSAF reconhece a inspeção municipal do produto agroindustrial familiar e permite que ele seja vendido em todo o estado, além do município de origem.',
  },
  'SELO ARTE': {
    short:
      'Selo ARTE: produto alimentício artesanal, com comercialização em todo o território nacional.',
    detail:
      'O Selo ARTE identifica produtos de origem animal feitos de forma artesanal, com receita e processo tradicionais. Ele permite a venda em todo o Brasil.',
  },
  SIF: {
    short:
      'SIF – Inspeção Federal: comercialização em todo o território nacional.',
    detail:
      'O SIF é a fiscalização sanitária federal. O produto pode ser vendido em todo o Brasil.',
  },
  MAPA: {
    short:
      'MAPA – Ministério da Agricultura e Pecuária: registro do produto junto ao órgão federal.',
    detail:
      'Identifica produto regularizado no MAPA. A venda segue as condições desse registro.',
  },
}

export const IMAGE_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const MAX_DESCRICAO_BREVE_LENGTH = 200

export const MAX_PRODUCT_PHOTOS = 5
export const MIN_PRODUCT_PHOTOS = 1

export const MAX_PRODUCT_DESTAQUES = 3

export const MAX_AWARDS = 5

export const PRODUCT_REJECTION_REASONS = [
  {
    id: 'fotos',
    label: 'Fotos ruins ou insuficientes',
    message: 'As fotos não mostram bem o produto (luz, foco ou enquadramento).',
  },
  {
    id: 'registro',
    label: 'Registro ausente ou inválido',
    message: 'O registro sanitário do produto está ausente, vencido ou ilegível.',
  },
  {
    id: 'descricao',
    label: 'Descrição incompleta',
    message: 'A descrição precisa explicar melhor o produto e seus ingredientes.',
  },
  {
    id: 'preco',
    label: 'Preço ou unidade incorretos',
    message: 'O preço ou a unidade de medida parecem incorretos.',
  },
  {
    id: 'categoria',
    label: 'Categoria errada',
    message: 'O produto foi cadastrado em uma categoria que não corresponde.',
  },
  {
    id: 'rotulo',
    label: 'Rótulo fora das normas',
    message: 'O rótulo não atende às normas de rotulagem.',
  },
] as const
