import type { InscriptionProductDraft } from '../types'

export function createProductDraft(): InscriptionProductDraft {
  return {
    id: crypto.randomUUID(),
    nome: '',
    categoria: 'MEL_E_DERIVADOS',
    descricaoBreve: '',
    seloArte: '',
    numeroRegistro: '',
    descricaoCompleta: '',
    premiado: '',
    premiacaoNome: '',
    premiacaoAno: '',
    premiacaoDescricao: '',
    fotosAvaliacao: [],
    fotosDivulgacao: [],
    valorReais: '',
    outrasInformacoes: '',
  }
}
