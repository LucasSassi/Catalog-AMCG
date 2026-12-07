import type { CreateProductInput } from '../../produto/types'
import type {
  ProducerDocument,
  CreateInscriptionInput,
  CreateProducerInput,
  InscriptionFormState,
  InscriptionProductDraft,
  InscriptionRegistrationDraft,
  ProducerRegistration,
  ProducerSocialNetwork,
} from '../types'
import { parseDocumentNumber } from './parse-document'
import { phoneToE164 } from './phone-mask'
import { stripSocialHandle } from './social-url'

export function buildInscriptionPayload(
  form: InscriptionFormState,
  documento?: ProducerDocument,
): CreateInscriptionInput {
  return {
    produtor: buildProducerPayload(form, documento),
    produtos: form.produtos.map(buildProductPayload),
  }
}

function buildProducerPayload(
  form: InscriptionFormState,
  documento?: ProducerDocument,
): CreateProducerInput {
  if (!form.logo) {
    throw new Error('Logo da empresa é obrigatório.')
  }

  if (form.fotosDivulgacao.length === 0) {
    throw new Error(
      'Ao menos uma foto de divulgação do produtor é obrigatória.',
    )
  }

  if (!form.informarEnderecoNoSite) {
    throw new Error('Informe se deseja exibir o endereço no site.')
  }

  const municipio = form.municipio.trim()

  return {
    nomeEmpresa: form.nomeEmpresa.trim(),
    municipioId: municipio,
    documento: documento ?? parseDocumentNumber(form.documentoNumero),
    registros: buildProducerRegistrations(form.registros),
    contato: {
      telefone: phoneToE164(form.telefone),
      email: form.email.trim(),
    },
    endereco: {
      cep: form.cep.replace(/\D/g, ''),
      rua: form.endereco.trim(),
      bairro: municipio,
      cidade: municipio,
      estado: 'PR',
    },
    exibirEndereco: form.informarEnderecoNoSite === 'Sim',
    historia: form.historia.trim(),
    logo: form.logo,
    fotos: form.fotosDivulgacao,
    redesSociais: buildRedesSociais(form.instagram, form.facebook),
    site: form.site.trim() || undefined,
  }
}

function buildProducerRegistrations(
  registros: InscriptionRegistrationDraft[],
): ProducerRegistration[] {
  if (registros.length === 0) {
    throw new Error('Ao menos um registro do produtor é obrigatório.')
  }

  const result = registros.map((registro): ProducerRegistration => {
    if (!registro.tipo) {
      throw new Error('Tipo de registro é obrigatório.')
    }

    const numero = registro.numero.trim()
    if (!numero) {
      throw new Error('Número do registro é obrigatório.')
    }

    if (registro.tipo === 'Outro') {
      const tipoOutros = registro.tipoOutros.trim()
      if (!tipoOutros) {
        throw new Error('Informe qual é o registro no campo "Qual registro?".')
      }

      return { tipo: registro.tipo, tipoOutros, numero }
    }

    return { tipo: registro.tipo, numero }
  })

  const numeros = result.map((registro) => registro.numero)
  if (new Set(numeros).size !== numeros.length) {
    throw new Error('O mesmo número de registro foi informado mais de uma vez.')
  }

  return result
}

export function buildProductPayload(
  product: InscriptionProductDraft,
): Omit<CreateProductInput, 'produtorId'> {
  if (product.fotosAvaliacao.length === 0) {
    throw new Error('Foto de avaliação é obrigatória para cada produto.')
  }

  if (product.fotosDivulgacao.length === 0) {
    throw new Error('Foto de divulgação é obrigatória para cada produto.')
  }

  const hasSeloArte = product.seloArte === 'Sim'
  const isPremiado = product.premiado === 'Sim'

  if (isPremiado && !product.comprovantePremiacao) {
    throw new Error('Comprovação de premiação é obrigatória quando premiado.')
  }

  const premiacaoNome = product.premiacaoNome.trim()
  const premiacaoDescricao = product.premiacaoDescricao.trim()
  const premiacaoAno = Number(product.premiacaoAno)

  if (isPremiado && !premiacaoNome) {
    throw new Error('Nome da premiação é obrigatório quando premiado.')
  }

  if (isPremiado && !premiacaoDescricao) {
    throw new Error('Descrição da premiação é obrigatória quando premiado.')
  }

  if (
    isPremiado &&
    (!product.premiacaoAno.trim() ||
      !Number.isInteger(premiacaoAno) ||
      premiacaoAno < 1900 ||
      premiacaoAno > new Date().getFullYear())
  ) {
    throw new Error(
      'Ano da premiação deve ser um ano válido entre 1900 e o ano atual.',
    )
  }

  const numeroRegistro = product.numeroRegistro.trim()

  if (hasSeloArte && !numeroRegistro) {
    throw new Error(
      'Número do registro é obrigatório para produto com Selo Arte.',
    )
  }

  return {
    nome: product.nome.trim(),
    descricaoBreve: product.descricaoBreve.trim(),
    descricao: product.descricaoCompleta.trim(),
    categoria: product.categoria,
    unidadeMedida: 'UNIDADE',
    registros: hasSeloArte
      ? [{ tipo: 'SELO ARTE', numero: numeroRegistro }]
      : [],
    fotosAvaliacao: product.fotosAvaliacao,
    fotosDivulgacao: product.fotosDivulgacao,
    premiacoes:
      isPremiado && product.comprovantePremiacao
        ? [
            {
              nome: premiacaoNome,
              descricao: premiacaoDescricao,
              ano: premiacaoAno,
              comprovante: product.comprovantePremiacao,
            },
          ]
        : [],
    valorCentavos: reaisToCentavos(product.valorReais),
    observacoes: product.outrasInformacoes.trim() || undefined,
  }
}

function buildRedesSociais(
  instagram: string,
  facebook: string,
): ProducerSocialNetwork[] {
  const redes: ProducerSocialNetwork[] = []

  const instagramHandle = extractSocialHandle(instagram)
  if (instagramHandle) {
    redes.push({ tipo: 'INSTAGRAM', handle: instagramHandle })
  }

  const facebookHandle = extractSocialHandle(facebook)
  if (facebookHandle) {
    redes.push({ tipo: 'FACEBOOK', handle: facebookHandle })
  }

  return redes
}

function extractSocialHandle(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) {
    return undefined
  }

  try {
    const url = new URL(
      trimmed.startsWith('http') ? trimmed : `https://${trimmed}`,
    )
    const segment = url.pathname.split('/').filter(Boolean)[0]
    if (segment) {
      return stripSocialHandle(segment)
    }
  } catch {
    // plain handle
  }

  return stripSocialHandle(trimmed)
}

function reaisToCentavos(value: string): number {
  const normalized = value.trim().replace(/\./g, '').replace(',', '.')
  const amount = Number(normalized)

  if (Number.isNaN(amount) || amount < 0) {
    return 0
  }

  return Math.round(amount * 100)
}
