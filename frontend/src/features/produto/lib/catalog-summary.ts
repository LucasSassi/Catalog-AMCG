import type { CatalogSummary, ProductCategory } from '../types'

const MAX_SUMMARY_CATEGORIES = 6

const SUMMARY_CATEGORY_LABELS: Record<ProductCategory, string> = {
  BEBIDAS_ARTESANAIS: 'bebidas artesanais',
  QUEIJOS_E_LACTEOS: 'queijos',
  MEL_E_DERIVADOS: 'méis',
  PANIFICADOS: 'pães',
  CONSERVAS: 'conservas',
  EMBUTIDOS_E_DEFUMADOS: 'embutidos',
  CEREAIS_E_GRAOS: 'grãos',
  OUTROS: 'outros',
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) {
    return items.join('')
  }

  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
}

export function formatCatalogSummary(summary: CatalogSummary): string {
  const counts = `${pluralize(summary.produtos, 'produto', 'produtos')} de ${pluralize(summary.produtores, 'produtor', 'produtores')} em ${pluralize(summary.municipios, 'município', 'municípios')}`
  const categories = summary.categorias
    .filter((categoria) => categoria !== 'OUTROS')
    .slice(0, MAX_SUMMARY_CATEGORIES)
    .map((categoria) => SUMMARY_CATEGORY_LABELS[categoria] ?? categoria)

  if (categories.length === 0) {
    return `${counts}.`
  }

  return `${counts}: ${joinWithAnd(categories)}.`
}
