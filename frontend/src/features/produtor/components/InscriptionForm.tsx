import type { ProducerDocument } from '../types'
import { useState, type FormEvent } from 'react'
import { InscriptionProductFields } from '../../produto/components/InscriptionProductFields'
import { Button } from '../../../shared/components/Button'
import { Feedback } from '../../../shared/components/Feedback'
import {
  describeInvalidField,
  findFirstInvalidField,
  revealField,
} from '../../../shared/lib/form-validation'
import {
  AMCG_MUNICIPIOS,
  AWARD_CONTENT_TYPES,
  COMPANY_REGISTRATION_TYPE_OPTIONS,
  IMAGE_CONTENT_TYPES,
  MAX_PRODUCER_PHOTOS,
  YES_NO_OPTIONS,
} from '../constants'
import { useSubmitInscription } from '../hooks/useSubmitInscription'
import { buildInscriptionPayload } from '../lib/build-inscription-payload'
import { FileConversionError, fileToArquivo } from '../lib/file-to-arquivo'
import { maskPhoneInput } from '../lib/phone-mask'
import { createProductDraft } from '../lib/product-draft'
import type {
  InscriptionFormState,
  InscriptionProductDraft,
  InscriptionRegistrationDraft,
  YesNoOption,
} from '../types'
import {
  InscriptionField,
  inscriptionControlClassName,
  inscriptionTextareaClassName,
} from './InscriptionField'
import { ImageDropzone } from './ImageDropzone'
import { InscriptionSection } from './InscriptionSection'

interface InscriptionFormProps {
  onSuccess: () => void
  initialDocument?: ProducerDocument
}

function createRegistrationDraft(): InscriptionRegistrationDraft {
  return {
    id: crypto.randomUUID(),
    tipo: '',
    tipoOutros: '',
    numero: '',
  }
}

const initialForm: InscriptionFormState = {
  municipio: '',
  fotosDivulgacao: [],
  nomeEmpresa: '',
  documentoNumero: '',
  registros: [createRegistrationDraft()],
  cep: '',
  endereco: '',
  informarEnderecoNoSite: '',
  telefone: '',
  email: '',
  instagram: '',
  facebook: '',
  site: '',
  historia: '',
  produtos: [createProductDraft()],
}

export function InscriptionForm({
  onSuccess,
  initialDocument,
}: InscriptionFormProps) {
  const [form, setForm] = useState<InscriptionFormState>(() => ({
    ...initialForm,
    documentoNumero:
      initialDocument?.tipo === 'CAD_PRO'
        ? initialDocument.numero.replace(/^CAD-/i, '')
        : (initialDocument?.numero ?? ''),
  }))
  const [companyOpen, setCompanyOpen] = useState(true)
  const [productOpen, setProductOpen] = useState(true)
  const [localError, setLocalError] = useState('')
  const { submit, error, isLoading } = useSubmitInscription()

  function updateField<K extends keyof InscriptionFormState>(
    field: K,
    value: InscriptionFormState[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function updateRegistration(
    index: number,
    changes: Partial<Omit<InscriptionRegistrationDraft, 'id'>>,
  ) {
    setForm((current) => ({
      ...current,
      registros: current.registros.map((item, itemIndex) => {
        if (itemIndex !== index) {
          return item
        }
        const next = { ...item, ...changes }
        if (next.tipo !== 'Outro') {
          next.tipoOutros = ''
        }
        return next
      }),
    }))
  }

  function addRegistration() {
    setForm((current) => ({
      ...current,
      registros: [...current.registros, createRegistrationDraft()],
    }))
  }

  function removeRegistration(index: number) {
    setForm((current) => {
      if (current.registros.length <= 1) {
        return current
      }

      return {
        ...current,
        registros: current.registros.filter(
          (_, itemIndex) => itemIndex !== index,
        ),
      }
    })
  }

  function updateProduct(index: number, product: InscriptionProductDraft) {
    setForm((current) => {
      const produtos = current.produtos.map((item, itemIndex) =>
        itemIndex === index ? product : item,
      )
      return { ...current, produtos }
    })
  }

  function addProduct() {
    setForm((current) => ({
      ...current,
      produtos: [...current.produtos, createProductDraft()],
    }))
    setProductOpen(true)
  }

  function removeProduct(index: number) {
    setForm((current) => {
      if (current.produtos.length <= 1) {
        return current
      }

      return {
        ...current,
        produtos: current.produtos.filter(
          (_, itemIndex) => itemIndex !== index,
        ),
      }
    })
  }

  async function handleComprovanteChange(
    index: number,
    files: FileList | null,
  ) {
    setLocalError('')

    try {
      if (!files || files.length === 0) {
        const product = form.produtos[index]
        updateProduct(index, {
          ...product,
          comprovantePremiacao: undefined,
        })
        return
      }

      const arquivo = await fileToArquivo(files[0], AWARD_CONTENT_TYPES)
      const product = form.produtos[index]
      updateProduct(index, { ...product, comprovantePremiacao: arquivo })
    } catch (conversionError) {
      setLocalError(toErrorMessage(conversionError))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError('')

    const invalidField = findFirstInvalidField(event.currentTarget)
    if (invalidField) {
      setLocalError(describeInvalidField(invalidField))
      // Abre a seção recolhida que contém o campo antes de rolar até ele.
      const section = invalidField
        .closest('[data-section]')
        ?.getAttribute('data-section')
      if (section === 'empresa') setCompanyOpen(true)
      if (section === 'produtos') setProductOpen(true)
      requestAnimationFrame(() => revealField(invalidField))
      return
    }

    try {
      const payload = buildInscriptionPayload(
        form,
        initialDocument
          ? { tipo: initialDocument.tipo, numero: form.documentoNumero }
          : undefined,
      )
      const didSubmit = await submit(payload)

      if (didSubmit) {
        onSuccess()
      }
    } catch (buildError) {
      setLocalError(toErrorMessage(buildError))
    }
  }

  const displayError = localError || error
  const canRemoveProduct = form.produtos.length > 1
  const canRemoveRegistration = form.registros.length > 1
  const registrationNumbers = form.registros
    .map((registro) => registro.numero.trim())
    .filter(Boolean)
  const hasDuplicateRegistrationNumber =
    new Set(registrationNumbers).size !== registrationNumbers.length

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
      <InscriptionSection
        id="empresa"
        title="Dados da Empresa (Produtor)"
        open={companyOpen}
        onToggle={() => setCompanyOpen((current) => !current)}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <InscriptionField label="Município" required>
            <select
              required
              value={form.municipio}
              onChange={(event) => updateField('municipio', event.target.value)}
              className={inscriptionControlClassName}
            >
              <option value="">Selecione o Município</option>
              {AMCG_MUNICIPIOS.map((municipio) => (
                <option key={municipio} value={municipio}>
                  {municipio}
                </option>
              ))}
            </select>
          </InscriptionField>

          <InscriptionField label="Nome da Empresa" required>
            <input
              required
              type="text"
              value={form.nomeEmpresa}
              onChange={(event) =>
                updateField('nomeEmpresa', event.target.value)
              }
              className={inscriptionControlClassName}
              placeholder="Nome da empresa"
            />
          </InscriptionField>

          <InscriptionField
            label={
              initialDocument
                ? `Documento: ${initialDocument.tipo === 'CAD_PRO' ? 'CAD/PRO' : initialDocument.tipo}`
                : 'CNPJ / CPF / CAD-PRO'
            }
            required
          >
            <div className="flex">
              {(initialDocument?.tipo === 'CAD_PRO' ||
                (!initialDocument &&
                  form.documentoNumero.replace(/\D/g, '').length !== 11 &&
                  form.documentoNumero.replace(/\D/g, '').length !== 14 &&
                  form.documentoNumero.length > 0)) && (
                <span
                  aria-hidden="true"
                  className="inline-flex min-h-11 items-center rounded-bl-md border border-t-0 border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-slate-700"
                >
                  CAD-
                </span>
              )}
              <input
                required
                type="text"
                value={form.documentoNumero}
                onChange={(event) =>
                  updateField('documentoNumero', event.target.value)
                }
                className={`${inscriptionControlClassName} min-w-0 flex-1 ${initialDocument?.tipo === 'CAD_PRO' || (!initialDocument && form.documentoNumero.replace(/\D/g, '').length !== 11 && form.documentoNumero.replace(/\D/g, '').length !== 14 && form.documentoNumero.length > 0) ? 'rounded-bl-none' : ''}`}
                placeholder="Nº documento"
              />
            </div>
          </InscriptionField>
        </div>

        <div className="mt-4 space-y-4">
          {form.registros.map((registro, index) => (
            <div
              key={registro.id}
              className="rounded-xl border border-slate-200 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-700">
                  {form.registros.length > 1
                    ? `Registro ${index + 1}`
                    : 'Registro'}
                </p>
                {canRemoveRegistration ? (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={`Remover registro ${index + 1}`}
                    onClick={() => removeRegistration(index)}
                  >
                    Remover
                  </Button>
                ) : null}
              </div>

              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <InscriptionField label="Tipo de Registro" required>
                  <select
                    required
                    value={registro.tipo}
                    onChange={(event) =>
                      updateRegistration(index, {
                        tipo: event.target
                          .value as InscriptionRegistrationDraft['tipo'],
                      })
                    }
                    className={inscriptionControlClassName}
                  >
                    <option value="">Selecione o tipo de registro</option>
                    {COMPANY_REGISTRATION_TYPE_OPTIONS.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                </InscriptionField>

                {registro.tipo === 'Outro' ? (
                  <InscriptionField label="Qual registro?" required>
                    <input
                      required
                      type="text"
                      value={registro.tipoOutros}
                      onChange={(event) =>
                        updateRegistration(index, {
                          tipoOutros: event.target.value,
                        })
                      }
                      className={inscriptionControlClassName}
                      placeholder="Ex.: SESA-PR"
                    />
                  </InscriptionField>
                ) : null}

                <InscriptionField label="Número do Registro" required>
                  <input
                    required
                    type="text"
                    value={registro.numero}
                    onChange={(event) =>
                      updateRegistration(index, {
                        numero: event.target.value,
                      })
                    }
                    className={inscriptionControlClassName}
                    placeholder="Nº registro"
                  />
                </InscriptionField>
              </div>
            </div>
          ))}

          {hasDuplicateRegistrationNumber ? (
            <p
              className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              role="status"
              aria-live="polite"
            >
              O mesmo número de registro foi informado mais de uma vez.
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={addRegistration}>
              Adicionar registro
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[0.7fr_1.3fr_1fr]">
          <InscriptionField label="CEP" required>
            <input
              required
              type="text"
              inputMode="numeric"
              pattern="\d{5}-?\d{3}"
              title="CEP com 8 dígitos (ex.: 84010-000)"
              value={form.cep}
              onChange={(event) => updateField('cep', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="CEP"
            />
          </InscriptionField>

          <InscriptionField label="Endereço" required>
            <input
              required
              type="text"
              value={form.endereco}
              onChange={(event) => updateField('endereco', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="Endereço"
            />
          </InscriptionField>

          <InscriptionField
            label="Deseja informar o endereço no site?"
            required
          >
            <select
              required
              value={form.informarEnderecoNoSite}
              onChange={(event) =>
                updateField(
                  'informarEnderecoNoSite',
                  event.target.value as YesNoOption | '',
                )
              }
              className={inscriptionControlClassName}
            >
              <option value="">Selecione a resposta</option>
              {YES_NO_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </InscriptionField>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <InscriptionField label="Telefone" required>
            <input
              required
              type="tel"
              value={form.telefone}
              onChange={(event) =>
                updateField('telefone', maskPhoneInput(event.target.value))
              }
              className={inscriptionControlClassName}
              placeholder="(xx) xxxxx-xxxx"
            />
          </InscriptionField>

          <InscriptionField label="Email" required>
            <input
              required
              type="email"
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="Email"
            />
          </InscriptionField>

          <InscriptionField label="Instagram">
            <input
              type="text"
              value={form.instagram}
              onChange={(event) => updateField('instagram', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="@usuario ou link"
            />
          </InscriptionField>

          <InscriptionField label="Facebook">
            <input
              type="text"
              value={form.facebook}
              onChange={(event) => updateField('facebook', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="@pagina ou link"
            />
          </InscriptionField>

          <InscriptionField label="Site" className="md:col-span-2">
            <input
              type="url"
              value={form.site}
              onChange={(event) => updateField('site', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="Link do site"
            />
          </InscriptionField>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[1fr_2fr]">
          <ImageDropzone
            label="Logo"
            files={form.logo ? [form.logo] : []}
            max={1}
            allowedTypes={IMAGE_CONTENT_TYPES}
            onChange={(files) => updateField('logo', files[0])}
            required
          />
          <ImageDropzone
            label="Fotos de divulgação"
            description="Mostre a propriedade, a produção e a família. A primeira foto vira a capa."
            files={form.fotosDivulgacao}
            max={MAX_PRODUCER_PHOTOS}
            allowedTypes={IMAGE_CONTENT_TYPES}
            onChange={(files) => updateField('fotosDivulgacao', files)}
            required
          />
        </div>

        <div className="mt-4">
          <InscriptionField label="História da Empresa (Produtor)" required>
            <textarea
              required
              value={form.historia}
              onChange={(event) => updateField('historia', event.target.value)}
              className={inscriptionTextareaClassName}
              placeholder="Compartilhe um pouco da sua trajetória."
            />
          </InscriptionField>
        </div>
      </InscriptionSection>

      <InscriptionSection
        id="produtos"
        title="Dados do Produto"
        open={productOpen}
        onToggle={() => setProductOpen((current) => !current)}
      >
        <div className="space-y-8">
          {form.produtos.map((product, index) => (
            <div
              key={product.id}
              className="rounded-xl border border-slate-200 p-4"
            >
              <InscriptionProductFields
                product={product}
                index={index}
                canRemove={canRemoveProduct}
                onRemove={() => removeProduct(index)}
                onChange={(next) => updateProduct(index, next)}
                onPickComprovante={(files) =>
                  void handleComprovanteChange(index, files)
                }
              />
            </div>
          ))}
        </div>
      </InscriptionSection>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3">
        <p className="text-sm font-semibold text-slate-700">Novo Produto</p>
        <Button type="button" onClick={addProduct}>
          ADICIONAR
        </Button>
      </div>

      {displayError ? <Feedback tone="error" title={displayError} /> : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? 'Enviando...' : 'ENVIAR'}
        </Button>
      </div>
    </form>
  )
}

function toErrorMessage(error: unknown): string {
  if (error instanceof FileConversionError || error instanceof Error) {
    return error.message
  }

  return 'Não foi possível processar o formulário.'
}
