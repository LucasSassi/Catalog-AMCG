import {
  MAX_PRODUCT_PHOTOS,
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
} from '../constants'
import type { ProductCategory } from '../types'
import {
  InscriptionField,
  inscriptionControlClassName,
  inscriptionTextareaClassName,
} from '../../produtor/components/InscriptionField'
import { ImageDropzone } from '../../produtor/components/ImageDropzone'
import { InscriptionFileInput } from '../../produtor/components/InscriptionFileInput'
import {
  AWARD_ACCEPT,
  IMAGE_CONTENT_TYPES,
  YES_NO_OPTIONS,
} from '../../produtor/constants'
import type {
  InscriptionProductDraft,
  ProducerFile,
  YesNoOption,
} from '../../produtor/types'
import { Button } from '../../../shared/components/Button'

interface InscriptionProductFieldsProps {
  product: InscriptionProductDraft
  index: number
  canRemove: boolean
  onRemove: () => void
  onChange: (product: InscriptionProductDraft) => void
  onPickComprovante: (files: FileList | null) => void
}

function countWords(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) {
    return 0
  }

  return trimmed.split(/\s+/).length
}

export function InscriptionProductFields({
  product,
  index,
  canRemove,
  onRemove,
  onChange,
  onPickComprovante,
}: InscriptionProductFieldsProps) {
  function update<K extends keyof InscriptionProductDraft>(
    field: K,
    value: InscriptionProductDraft[K],
  ) {
    onChange({ ...product, [field]: value })
  }

  function handleDescricaoBreve(value: string) {
    if (countWords(value) > 20) {
      return
    }

    update('descricaoBreve', value)
  }

  function handleSeloArte(value: YesNoOption | '') {
    onChange({
      ...product,
      seloArte: value,
      numeroRegistro: value === 'Sim' ? product.numeroRegistro : '',
    })
  }

  function handlePremiado(value: YesNoOption | '') {
    if (value === 'Sim') {
      update('premiado', value)
      return
    }

    onChange({
      ...product,
      premiado: value,
      premiacaoNome: '',
      premiacaoAno: '',
      premiacaoDescricao: '',
      comprovantePremiacao: undefined,
    })
  }

  const comprovanteRequired = product.premiado === 'Sim'
  const anoAtual = new Date().getFullYear()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-700">
          {index === 0 ? 'Novo Produto' : `Produto ${index + 1}`}
        </p>
        {canRemove ? (
          <Button type="button" variant="danger" onClick={onRemove}>
            Remover
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <InscriptionField label="Nome do Produto" required>
          <input
            required
            type="text"
            value={product.nome}
            onChange={(event) => update('nome', event.target.value)}
            className={inscriptionControlClassName}
            placeholder="Nome do produto"
          />
        </InscriptionField>

        <InscriptionField label="Categoria do Produto" required>
          <select
            required
            value={product.categoria}
            onChange={(event) =>
              update('categoria', event.target.value as ProductCategory)
            }
            className={inscriptionControlClassName}
          >
            {PRODUCT_CATEGORIES.map((categoria) => (
              <option key={categoria} value={categoria}>
                {PRODUCT_CATEGORY_LABELS[categoria]}
              </option>
            ))}
          </select>
        </InscriptionField>

        <InscriptionField label="Descrição Breve" required>
          <input
            required
            type="text"
            maxLength={200}
            value={product.descricaoBreve}
            onChange={(event) => handleDescricaoBreve(event.target.value)}
            className={inscriptionControlClassName}
            placeholder="Descrição curta (máx. 20 palavras)"
          />
        </InscriptionField>

        <InscriptionField label="Selo Arte" required>
          <select
            required
            value={product.seloArte}
            onChange={(event) =>
              handleSeloArte(event.target.value as YesNoOption | '')
            }
            className={inscriptionControlClassName}
          >
            <option value="">Selecione</option>
            {YES_NO_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </InscriptionField>

        {product.seloArte === 'Sim' ? (
          <InscriptionField label="Número do Registro" required>
            <input
              required
              type="text"
              value={product.numeroRegistro}
              onChange={(event) => update('numeroRegistro', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="Nº registro"
            />
          </InscriptionField>
        ) : null}
      </div>

      <InscriptionField label="Descrição Completa" required>
        <textarea
          required
          value={product.descricaoCompleta}
          onChange={(event) => update('descricaoCompleta', event.target.value)}
          className={inscriptionTextareaClassName}
          placeholder="Descrição Completa"
        />
      </InscriptionField>

      <div className="grid gap-4 md:grid-cols-2">
        <InscriptionField label="Premiado" required>
          <select
            required
            value={product.premiado}
            onChange={(event) =>
              handlePremiado(event.target.value as YesNoOption | '')
            }
            className={inscriptionControlClassName}
          >
            <option value="">Selecione</option>
            {YES_NO_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </InscriptionField>

        {comprovanteRequired ? (
          <InscriptionField
            label="Comprovações de Premiações (pdf, jpg)"
            required
          >
            <InscriptionFileInput
              accept={AWARD_ACCEPT}
              fileNames={fileNames(product.comprovantePremiacao)}
              onChange={onPickComprovante}
              required
            />
          </InscriptionField>
        ) : null}

        {comprovanteRequired ? (
          <InscriptionField label="Nome da premiação" required>
            <input
              required
              type="text"
              value={product.premiacaoNome}
              onChange={(event) => update('premiacaoNome', event.target.value)}
              className={inscriptionControlClassName}
              placeholder="Ex.: Prêmio Queijos do Paraná"
            />
          </InscriptionField>
        ) : null}

        {comprovanteRequired ? (
          <InscriptionField label="Ano da premiação" required>
            <input
              required
              type="number"
              min={1900}
              max={anoAtual}
              step={1}
              value={product.premiacaoAno}
              onChange={(event) => update('premiacaoAno', event.target.value)}
              className={inscriptionControlClassName}
              placeholder={String(anoAtual)}
            />
          </InscriptionField>
        ) : null}
      </div>

      {comprovanteRequired ? (
        <InscriptionField label="Descrição da premiação" required>
          <textarea
            required
            rows={2}
            value={product.premiacaoDescricao}
            onChange={(event) =>
              update('premiacaoDescricao', event.target.value)
            }
            className={inscriptionControlClassName}
            placeholder="Ex.: Medalha de ouro na categoria mel silvestre"
          />
        </InscriptionField>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <ImageDropzone
          label="Fotos de avaliação (rótulo)"
          description="Usadas só pela curadoria: rótulo, embalagem e registro."
          files={product.fotosAvaliacao}
          max={MAX_PRODUCT_PHOTOS}
          allowedTypes={IMAGE_CONTENT_TYPES}
          onChange={(files) => update('fotosAvaliacao', files)}
          required
        />
        <ImageDropzone
          label="Fotos de divulgação"
          description="Aparecem no catálogo. A primeira foto vira a capa."
          files={product.fotosDivulgacao}
          max={MAX_PRODUCT_PHOTOS}
          allowedTypes={IMAGE_CONTENT_TYPES}
          onChange={(files) => update('fotosDivulgacao', files)}
          required
        />
      </div>

      <div className="max-w-xs">
        <InscriptionField label="Valor do Produto (R$)" required>
          <input
            required
            type="text"
            value={product.valorReais}
            onChange={(event) => update('valorReais', event.target.value)}
            className={inscriptionControlClassName}
            placeholder="00,00"
          />
        </InscriptionField>
      </div>

      <InscriptionField label="Outras Informações">
        <textarea
          value={product.outrasInformacoes}
          onChange={(event) =>
            update('outrasInformacoes', event.target.value)
          }
          className={inscriptionTextareaClassName}
          placeholder="Outras informações sobre o produto (como: composição nutricional, ingredientes, características, peculiaridades e demais detalhes relevantes)"
        />
      </InscriptionField>
    </div>
  )
}

function fileNames(file?: ProducerFile): string[] {
  if (!file) {
    return []
  }

  return [file.nomeOriginal]
}
