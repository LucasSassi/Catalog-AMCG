import type { CatalogProduct } from '../types'

interface WhatsAppContact {
  telefone: string
  nomeProduto?: string
  nomeProdutor?: string
}

const BRAZIL_COUNTRY_CODE = '55'
const MIN_E164_DIGITS = 8
const MAX_E164_DIGITS = 15
const MIN_BRAZIL_DIGITS = 12
const MAX_BRAZIL_DIGITS = 13

function normalizePhone(telefone: string | undefined): string | null {
  const trimmed = (telefone ?? '').trim()
  const digits = trimmed.replace(/\D/g, '')

  if (trimmed.startsWith('+')) {
    return digits.length >= MIN_E164_DIGITS && digits.length <= MAX_E164_DIGITS
      ? digits
      : null
  }

  const phone =
    digits.length === 10 || digits.length === 11
      ? `${BRAZIL_COUNTRY_CODE}${digits}`
      : digits

  return phone.length >= MIN_BRAZIL_DIGITS && phone.length <= MAX_BRAZIL_DIGITS
    ? phone
    : null
}

export function buildWhatsAppUrl(contact: WhatsAppContact): string | null {
  const phone = normalizePhone(contact.telefone)

  if (!phone) {
    return null
  }

  let messageText =
    'Olá! Vi o Catálogo AMCG e gostaria de saber mais sobre os produtos.'

  if (contact.nomeProduto) {
    messageText = `Olá! Vi o produto "${contact.nomeProduto}" no Catálogo AMCG e gostaria de saber mais.`
  } else if (contact.nomeProdutor) {
    messageText = `Olá! Vi os produtos de "${contact.nomeProdutor}" no Catálogo AMCG e gostaria de saber mais.`
  }

  return `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`
}

export function buildProductWhatsAppUrl(
  product: CatalogProduct,
): string | null {
  return buildWhatsAppUrl({
    telefone: product.produtor.telefone,
    nomeProduto: product.nome,
  })
}
