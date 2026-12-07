import type { Product } from '../types'

export interface OwnProductStatus {
  label: string
  description: string
  badgeClasses: string
  dotClasses: string
}

export function getOwnProductStatus(product: Product): OwnProductStatus {
  if (product.status === 'ALTERADO') {
    return {
      label: 'Alteração em revisão',
      description: 'Após modificação · aguardando revisão',
      badgeClasses: 'bg-sky-50 text-sky-800 ring-sky-300/60',
      dotClasses: 'bg-sky-500',
    }
  }

  if (product.status === 'PENDENTE') {
    return {
      label: 'Aguardando aprovação',
      description: 'Aguardando aprovação',
      badgeClasses: 'bg-pending-soft text-pending ring-warning/40',
      dotClasses: 'bg-warning',
    }
  }

  if (product.status === 'REJEITADO') {
    return {
      label: 'Recusado',
      description: 'Rejeitado',
      badgeClasses: 'bg-danger-soft text-danger ring-danger-border',
      dotClasses: 'bg-danger',
    }
  }

  if (!product.ativo) {
    return {
      label: 'Inativo',
      description: 'Aprovado, mas oculto do catálogo pela administração',
      badgeClasses: 'bg-slate-100 text-slate-700 ring-slate-300',
      dotClasses: 'bg-slate-500',
    }
  }

  return {
    label: 'Aprovado',
    description: 'Publicado',
    badgeClasses: 'bg-approved-soft text-primary-darker ring-primary/25',
    dotClasses: 'bg-success',
  }
}
