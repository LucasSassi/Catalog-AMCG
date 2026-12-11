import { useId, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LoginForm } from '../../features/auth/components/LoginForm'
import { RegisterForm } from '../../features/auth/components/RegisterForm'
import { ImageDropzone } from '../../features/produtor/components/ImageDropzone'
import { InscriptionFileInput } from '../../features/produtor/components/InscriptionFileInput'
import {
  AWARD_ACCEPT,
  AWARD_CONTENT_TYPES,
  YES_NO_OPTIONS,
} from '../../features/produtor/constants'
import { buildProductPayload } from '../../features/produtor/lib/build-inscription-payload'
import { fileToArquivo } from '../../features/produtor/lib/file-to-arquivo'
import { createProductDraft } from '../../features/produtor/lib/product-draft'
import type {
  InscriptionProductDraft,
  YesNoOption,
} from '../../features/produtor/types'
import { createOwnProduct } from '../../features/produto/api/products'
import { CatalogPagination } from '../../features/produto/components/CatalogPagination'
import { InscriptionProductFields } from '../../features/produto/components/InscriptionProductFields'
import { OwnProductCard } from '../../features/produto/components/OwnProductCard'
import { OwnProductDetailsModal } from '../../features/produto/components/OwnProductDetailsModal'
import type {
  Product,
  ProductAward,
  ProductFile,
} from '../../features/produto/types'
import {
  MAX_AWARDS,
  MAX_DESCRICAO_BREVE_LENGTH,
} from '../../features/produto/constants'
import { apiRequest } from '../../shared/api/client'
import { isAdminAuthToken } from '../../shared/api/auth-token'
import { useSession } from '../../features/auth/session-context'
import { Modal } from '../../shared/components/Modal'
import { Button } from '../../shared/components/Button'
import { useManagementPage } from '../../shared/lib/useManagementPage'
import { revealFirstInvalidField } from '../../shared/lib/form-validation'

export function AccountLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const register = searchParams.get('modo') === 'cadastro'
  const toggleRegister = () =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (register) next.delete('modo')
        else next.set('modo', 'cadastro')
        return next
      },
      { replace: true, state: location.state },
    )
  const { authenticated, isAdmin } = useSession()
  const destination = () => isAdminAuthToken() ? '/backoffice' : '/minha-conta/perfil'
  const loginNotice = (location.state as { loginNotice?: string } | null)?.loginNotice
  if (authenticated) return <Navigate to={isAdmin ? '/backoffice' : '/minha-conta/perfil'} replace />
  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="text-2xl font-bold">
        {register ? 'Criar conta' : 'Entrar'}
      </h1>
      {loginNotice && !register && (
        <p role="status" className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-900">
          {loginNotice}
        </p>
      )}
      {register ? (
        <RegisterForm onSuccess={() => navigate(destination(), { replace: true })} />
      ) : (
        <>
          <LoginForm
            showRemember
            onSuccess={() => navigate(destination(), { replace: true })}
          />
          <Link
            to="/minha-conta/recuperar-senha"
            className="mt-4 block text-sm font-semibold text-primary-darker underline"
          >
            Esqueceu sua senha? Recupere sua conta
          </Link>
        </>
      )}
      <button className="mt-6 underline" onClick={toggleRegister}>
        {register ? 'Já tenho uma conta' : 'Não tenho uma conta'}
      </button>
    </main>
  )
}
export function MyProducts() {
  const page = useManagementPage<Product>('/api/minha-conta/produtos')
  const [editing, setEditing] = useState<Product | null>(null)
  const [viewing, setViewing] = useState<Product | null>(null)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState('')
  const { profile } = useSession()
  const producerApproved =
    profile?.produtor?.status === 'APROVADO' && profile.produtor.ativo
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Produtos</h2>
        {page.data.vinculado === true &&
          (producerApproved ? (
            <Button
              onClick={() => {
                setNotice('')
                setCreating(true)
              }}
            >
              Adicionar produto
            </Button>
          ) : (
            <p className="text-sm text-text-muted">
              Você poderá adicionar novos produtos quando seu cadastro de
              produtor for aprovado.
            </p>
          ))}
      </div>
      {notice && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-900">
          {notice}
        </p>
      )}
      <p className="rounded-lg border border-border-soft bg-secondary-background p-3 text-sm text-foreground">
        Alterações de nome, descrições, preço, fotos ou premiação retiram o
        produto do catálogo até a aprovação.
      </p>
      <input
        aria-label="Buscar produtos"
        placeholder="Buscar produtos"
        className="w-full rounded-lg border border-border-soft bg-white p-3"
        value={page.search}
        onChange={(e) => page.setSearch(e.target.value)}
      />
      {page.error && <p role="alert">{page.error}</p>}
      {page.loading ? (
        <p role="status">Carregando...</p>
      ) : page.data.vinculado === false ? (
        <p>
          Sua conta ainda não está vinculada a um produtor. Procure a
          administração.
        </p>
      ) : !page.data.items.length ? (
        <p>Nenhum produto encontrado.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 xl:grid-cols-5">
          {page.data.items.map((product) => (
            <OwnProductCard
              key={product.id}
              product={product}
              municipio={profile?.produtor?.endereco.cidade}
              onOpen={() => setViewing(product)}
            />
          ))}
        </div>
      )}
      <CatalogPagination {...page.pagination} />
      {viewing && (
        <OwnProductDetailsModal
          key={viewing.id}
          product={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => {
            setViewing(null)
            setEditing(viewing)
          }}
        />
      )}
      {editing && (
        <ProductOwnerEdit
          key={editing.id}
          product={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            page.reload()
          }}
        />
      )}
      {creating && (
        <ProductOwnerCreate
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false)
            setNotice('Produto enviado para aprovação')
            page.reload()
          }}
        />
      )}
    </section>
  )
}
function ProductOwnerCreate({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: () => void
}) {
  const [product, setProduct] = useState<InscriptionProductDraft>(
    createProductDraft,
  )
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const invalid = revealFirstInvalidField(e.currentTarget)
    if (invalid) {
      setError(invalid)
      return
    }
    setError('')
    let payload
    try {
      payload = buildProductPayload(product)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao validar o produto')
      return
    }
    setBusy(true)
    try {
      await createOwnProduct(payload)
      onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao enviar o produto')
    } finally {
      setBusy(false)
    }
  }
  async function handleComprovanteChange(files: FileList | null) {
    setError('')
    if (!files || files.length === 0) {
      setProduct((current) => ({ ...current, comprovantePremiacao: undefined }))
      return
    }
    try {
      const comprovantePremiacao = await fileToArquivo(
        files[0],
        AWARD_CONTENT_TYPES,
      )
      setProduct((current) => ({ ...current, comprovantePremiacao }))
    } catch (e) {
      setProduct((current) => ({ ...current, comprovantePremiacao: undefined }))
      setError(e instanceof Error ? e.message : 'Falha ao ler o arquivo.')
    }
  }
  return (
    <Modal
      title="Adicionar produto"
      size="wide"
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form noValidate onSubmit={save} className="space-y-5">
        <fieldset disabled={busy} className="space-y-5">
          <InscriptionProductFields
            product={product}
            index={0}
            canRemove={false}
            onRemove={() => {}}
            onChange={setProduct}
            onPickComprovante={(files) => void handleComprovanteChange(files)}
          />
          <p>O produto ficará fora do catálogo até a aprovação.</p>
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-3">
            <Button type="submit">{busy ? 'Enviando...' : 'Enviar'}</Button>
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
function ProductOwnerEdit({
  product,
  onClose,
  onSaved,
}: {
  product: Product
  onClose: () => void
  onSaved: () => void
}) {
  const [nome, setNome] = useState(product.nome),
    [price, setPrice] = useState((product.valorCentavos / 100).toFixed(2))
  const [descricaoBreve, setDescricaoBreve] = useState(product.descricaoBreve)
  const [descricao, setDescricao] = useState(product.descricao)
  const [avaliacao, setAvaliacao] = useState(product.fotosAvaliacao),
    [divulgacao, setDivulgacao] = useState(product.fotosDivulgacao)
  const hadAwards = product.premiacoes.length > 0
  const awardLimitReached = product.premiacoes.length >= MAX_AWARDS
  const [premiado, setPremiado] = useState<YesNoOption>(
    hadAwards ? 'Sim' : 'Não',
  )
  const [comprovante, setComprovante] = useState<ProductFile>()
  const [awardNome, setAwardNome] = useState('')
  const [awardAno, setAwardAno] = useState('')
  const [awardDescricao, setAwardDescricao] = useState('')
  const currentYear = new Date().getFullYear()
  const addingAward =
    premiado === 'Sim' &&
    !awardLimitReached &&
    (!hadAwards ||
      awardNome !== '' ||
      awardAno !== '' ||
      awardDescricao !== '' ||
      comprovante !== undefined)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const awardsListId = useId()
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const invalid = revealFirstInvalidField(e.currentTarget)
    if (invalid) {
      setError(invalid)
      return
    }
    if (addingAward && (!awardNome.trim() || !awardDescricao.trim())) {
      setError('Informe o nome e a descrição da premiação.')
      return
    }
    setBusy(true)
    setError('')
    const premiacoes = buildPremiacoes()
    try {
      await apiRequest(`/api/minha-conta/produtos/${product.id}`, {
        method: 'PATCH',
        authenticated: true,
        body: {
          nome,
          descricaoBreve,
          descricao,
          valorCentavos: Math.round(Number(price.replace(',', '.')) * 100),
          fotosAvaliacao: avaliacao,
          fotosDivulgacao: divulgacao,
          ...(premiacoes ? { premiacoes } : {}),
          revisao: product.revisao ?? 0,
        },
      })
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar')
    } finally {
      setBusy(false)
    }
  }
  function buildPremiacoes(): ProductAward[] | undefined {
    if (premiado === 'Não') return hadAwards ? [] : undefined
    if (!addingAward || !comprovante) return undefined
    return [
      ...product.premiacoes,
      {
        nome: awardNome.trim(),
        descricao: awardDescricao.trim(),
        ano: Number(awardAno),
        comprovante,
      },
    ]
  }
  async function handleComprovanteChange(files: FileList | null) {
    setError('')
    if (!files || files.length === 0) {
      setComprovante(undefined)
      return
    }
    try {
      setComprovante(await fileToArquivo(files[0], AWARD_CONTENT_TYPES))
    } catch (e) {
      setComprovante(undefined)
      setError(e instanceof Error ? e.message : 'Falha ao ler o arquivo.')
    }
  }
  return (
    <Modal
      title={`Editar ${product.nome}`}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form noValidate onSubmit={save} className="space-y-5">
        <fieldset disabled={busy} className="space-y-5">
          <label className="block">
            Nome
            <input
              className="block w-full rounded border p-3"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </label>
          <label className="block">
            Descrição breve
            <textarea
              className="block w-full rounded border p-3"
              required
              rows={3}
              maxLength={MAX_DESCRICAO_BREVE_LENGTH}
              value={descricaoBreve}
              onChange={(e) => setDescricaoBreve(e.target.value)}
            />
            <span className="text-sm text-text-muted">
              {descricaoBreve.length}/{MAX_DESCRICAO_BREVE_LENGTH} caracteres
            </span>
          </label>
          <label className="block">
            Descrição completa
            <textarea
              className="block w-full rounded border p-3"
              required
              rows={6}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </label>
          <label className="block">
            Preço (R$)
            <input
              className="block w-full rounded border p-3"
              required
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <ImageDropzone
            label="Fotos de avaliação"
            required
            files={avaliacao}
            max={5}
            allowedTypes={['image/jpeg', 'image/png', 'image/webp']}
            onChange={setAvaliacao}
          />
          <ImageDropzone
            label="Fotos de divulgação"
            required
            files={divulgacao}
            max={5}
            allowedTypes={['image/jpeg', 'image/png', 'image/webp']}
            onChange={setDivulgacao}
          />
          <label className="block">
            Premiado
            <select
              className="block w-full rounded border p-3"
              value={premiado}
              onChange={(e) => {
                const value = e.target.value as YesNoOption
                setPremiado(value)
                if (value === 'Não') {
                  setComprovante(undefined)
                  setAwardNome('')
                  setAwardAno('')
                  setAwardDescricao('')
                }
              }}
            >
              {YES_NO_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {premiado === 'Sim' ? (
            <>
              {hadAwards && (
                <div>
                  <p id={awardsListId}>Premiações cadastradas</p>
                  <ul
                    aria-labelledby={awardsListId}
                    className="list-disc space-y-2 pl-5 text-sm"
                  >
                    {product.premiacoes.map((premiacao, index) => (
                      <li key={index}>
                        <p className="font-medium">
                          {premiacao.nome} ({premiacao.ano})
                        </p>
                        {premiacao.descricao && (
                          <p className="text-xs text-text-muted">
                            {premiacao.descricao}
                          </p>
                        )}
                        <a
                          href={premiacao.comprovante.url}
                          download={premiacao.comprovante.nomeOriginal}
                          className="underline"
                        >
                          {premiacao.comprovante.nomeOriginal}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {awardLimitReached ? (
                <p className="text-sm text-text-muted">
                  Limite de {MAX_AWARDS} premiações atingido.
                </p>
              ) : (
                <>
                  {hadAwards && (
                    <p className="text-sm text-text-muted">
                      Para adicionar outra premiação, preencha todos os campos
                      abaixo.
                    </p>
                  )}
                  <label className="block">
                    Nome da premiação
                    <input
                      className="block w-full rounded border p-3"
                      required={addingAward}
                      placeholder="Ex.: Prêmio Queijos do Paraná"
                      value={awardNome}
                      onChange={(e) => setAwardNome(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    Ano
                    <input
                      className="block w-full rounded border p-3"
                      required={addingAward}
                      type="number"
                      min="1900"
                      max={currentYear}
                      step="1"
                      value={awardAno}
                      onChange={(e) => setAwardAno(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    Descrição
                    <textarea
                      className="block w-full rounded border p-3"
                      required={addingAward}
                      rows={2}
                      placeholder="Ex.: Medalha de ouro na categoria mel silvestre"
                      value={awardDescricao}
                      onChange={(e) => setAwardDescricao(e.target.value)}
                    />
                  </label>
                  <label className="block">
                    {hadAwards
                      ? 'Adicionar comprovante da premiação (pdf, jpg, png)'
                      : 'Comprovante da premiação (pdf, jpg, png)'}
                    <InscriptionFileInput
                      accept={AWARD_ACCEPT}
                      attached={false}
                      fileNames={comprovante ? [comprovante.nomeOriginal] : []}
                      onChange={handleComprovanteChange}
                      hint="Tamanho máximo: 700 KB."
                      required={addingAward}
                    />
                  </label>
                </>
              )}
            </>
          ) : (
            hadAwards && (
              <p role="status" className="text-sm text-amber-800">
                Ao salvar, a premiação e os comprovantes enviados serão
                removidos.
              </p>
            )
          )}
          <p>O produto ficará inativo até a aprovação das alterações.</p>
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-3">
            <Button type="submit">{busy ? 'Salvando...' : 'Salvar'}</Button>
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
