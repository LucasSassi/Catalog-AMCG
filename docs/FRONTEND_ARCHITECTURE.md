# Arquitetura Frontend — Catalog-AMCG

Catálogo digital da AMCG (Campos Gerais - PR): vitrine pública de produtores/produtos, área do produtor (`/minha-conta`) e painel de curadoria. Projeto pequeno — Feature-based, sem Clean Architecture, FSD completo ou estado global pesado.

**Stack:** React 19 (Vite) · TypeScript · React Router 7 · Tailwind CSS v4 · Docker Compose

Contrato com o backend: HTTP JSON sob `/api`. Camadas do servidor: [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md).

---

## 1. Visão geral

```text
Page (rota)
    |
Feature hook
    |
Feature api
    |
shared/api (apiRequest)
    |
HTTP /api  -->  backend (Express)
```

Fluxo: página compõe UI → hook da feature orquestra loading/erro → funções HTTP tipadas → client compartilhado → Express.

---

## 2. Layout do monorepo

```text
Catalog-AMCG/
├── frontend/                 React + Vite + Tailwind
├── backend/                  Express + TypeScript
├── docs/                     Documentação (este arquivo)
├── docker-compose.yml
└── docker-compose.dev.yml
```

### Frontend (`frontend/src/`)

```text
frontend/src/
├── app/                      # router, layouts (CatalogLayout, BackofficeLayout), dados e ações do backoffice
├── pages/
│   ├── catalog/              # vitrine: catálogo, produtores, produto, quem somos
│   ├── account/              # minha conta: login/cadastro, perfil, produtos, pré-cadastro
│   └── backoffice/           # curadoria: produtores, produtos, usuários, destaques, banners
├── features/
│   ├── produto/              # api, components, hooks, lib, types
│   ├── produtor/
│   ├── banner/
│   └── auth/                 # login/cadastro + SessionProvider (domínio usuario)
├── shared/                   # api client, assets, componentes genéricos, hooks, lib
└── styles/index.css          # entry CSS Tailwind + tokens @theme
```

Contextos espelham o backend (`produto`, `produtor`, `banner`, `usuario`); na UI, `auth` cobre o domínio `usuario`. `frontend/public/` tem o `favicon.png` e o `robots.txt` (bloqueia `/backoffice` e `/minha-conta`).

---

## 3. Camadas

| Camada | Onde | Contém | Não contém |
|--------|------|--------|------------|
| **Page** | `pages/` | Rota e composição de features | Fetch direto, regra de negócio |
| **Feature api** | `features/<contexto>/api/` | Chamadas HTTP tipadas daquele contexto | JSX, estado de tela |
| **Feature hooks** | `features/<contexto>/hooks/` | Loading, erro, orquestra a api | Express, Mongoose |
| **Feature components** | `features/<contexto>/components/` | UI específica do domínio (classes Tailwind) | Persistência, JWT no servidor |
| **Feature lib** | `features/<contexto>/lib/` | Funções puras (montar payload, formatar, link do WhatsApp) | Chamadas HTTP |
| **Feature types** | `features/<contexto>/types.ts` | DTOs alinhados à API | Schemas Mongoose / entities do backend |
| **Shared api** | `shared/api/` | `apiRequest`, token JWT, `ApiError` | Regras de produto/produtor |

Algumas páginas de `pages/account/` e `pages/backoffice/` (e o `BackofficeLayout`) ainda chamam `apiRequest` diretamente; código novo deve passar pela `api` da feature.

### Exemplo por contexto (`produto`)

O mesmo padrão vale para `produtor`, `banner` e `auth`.

**Page** — `pages/catalog/` (vitrine), `pages/account/` (produtor) ou `pages/backoffice/` (curadoria)

- Monta filtros, lista e ações de tela.
- Usa hooks da feature; não chama `fetch` diretamente.

**Feature api** — `features/produto/api/products.ts`

- Chamadas tipadas sob `/api/produtos` (proxy Vite em dev).

**Feature hooks** — `features/produto/hooks/`

- Ex.: `useCatalogProducts`, `useReviewProducts` — estado, loading e erro a partir da api.

**Feature components** — `features/produto/components/`

- Cards, filtros, formulários do domínio; utilitários Tailwind.

**Feature types** — `features/produto/types.ts`

- Formato JSON da API (não entidade Mongo).

### Pastas de uma feature

```text
frontend/src/features/produto/
├── api/
├── components/
├── hooks/
├── lib/
├── constants.ts
└── types.ts
```

Vitrine, área do produtor e backoffice compartilham as mesmas features; só as `pages/` mudam.

---

## 4. Rotas (`app/router.tsx`)

| Rota | Página |
|------|--------|
| `/`, `/produtores`, `/produtores/:id`, `/produtos/:id`, `/quem-somos` | Vitrine, dentro do `CatalogLayout` |
| `/minha-conta/login` | Login e cadastro de conta |
| `/minha-conta/recuperar-senha` | Recuperação de senha em três etapas: e-mail, código de 6 dígitos e nova senha |
| `/minha-conta/perfil` | Perfil do produtor: inscrição, vínculo a pré-cadastro, edição do perfil e dos produtos |
| `/backoffice/produtores`, `/produtos`, `/usuarios`, `/destaques`, `/banners` | Curadoria (só admin), dentro do `BackofficeLayout` |

Redirecionamentos: `/inscricao` e `/backoffice/login` → `/minha-conta/login`; `/minha-conta/produtos` → `/minha-conta/perfil`; `/backoffice` → `/backoffice/produtores`; rota desconhecida → `/`.

- As páginas de `minha-conta` e do backoffice (e o próprio `BackofficeLayout`) são carregadas com `lazy`, dentro de `Suspense` e do `LazyLoadBoundary` (mostra "Recarregar" se o chunk falhar).
- `ProtectedRoute` manda quem não está logado para `/minha-conta/login` e quem não é admin para `/minha-conta/perfil`.
- `BackofficeLayout` carrega produtores e produtos uma vez e compartilha os dados e as ações com "Desfazer" pelo Outlet context (`useBackofficeData`).

---

## 5. Autenticação e sessão

- O token JWT fica em `localStorage`, ou em `sessionStorage` quando "Manter conectado" está desmarcado (`shared/api/auth-token.ts`). Gravar ou remover o token dispara `AUTH_CHANGED_EVENT`.
- `SessionProvider` (`features/auth/SessionProvider.tsx`, envolvendo o app em `App.tsx`) expõe via `useSession()` (`features/auth/session-context.ts`) `authenticated`, `isAdmin`, o perfil do produtor (`/api/minha-conta/perfil`) e funções para recarregá-lo. Remove o token quando ele expira.
- `apiRequest(path, { authenticated: true })` envia o token; em 401 limpa o token e redireciona para `/minha-conta/login` (`LOGIN_PATH` em `shared/api/client.ts`). Erros da API viram `ApiError` com `status`; respostas sem JSON (backend fora do ar) viram uma mensagem legível.
- O papel (`admin`) lido do token serve só para a UI; o backend confere de novo em cada rota de admin.

---

## 6. Contrato com a API

- Única fonte de dados no frontend: **HTTP JSON** sob `/api`.
- Em desenvolvimento, o Vite encaminha `/api` para o backend (ver `vite.config.ts` e `API_PROXY_TARGET`); no build empacotado, o Nginx (`frontend/nginx.conf`).
- Arquivos vão como data URL no JSON: até 700 KB por arquivo (`features/produtor/lib/file-to-arquivo.ts`) e 1,5 MB por imagem de banner (`features/banner/constants.ts`).
- Validação de formulário no client é só UX; a validação oficial fica no controller Express (Zod).
- Regras de negócio (aprovação, publicação, filtros de catálogo) ficam no **service** do backend — não no React.

---

## 7. Estilos e assets

- **Stack:** Tailwind CSS v4 + plugin `@tailwindcss/vite` em `vite.config.ts`.
- **Entry:** `src/styles/index.css` (`@import "tailwindcss"`), importado por `main.tsx`.
- **Uso:** classes utilitárias nos JSX de `features/`, `shared/components/` e `app/`.
- **Tokens de marca:** `@theme` no CSS entry — sem `tailwind.config.js` clássico do v3.
- **Imagens estáticas:** em `shared/assets/`, preferencialmente em WebP (logos, banners padrão, fotos); só o selo do mapa e o logo do IDR continuam em PNG.

| Contém | Não contém |
|--------|------------|
| Utilitários Tailwind nos componentes | CSS-in-JS, CSS Modules como padrão |
| `@theme` para tokens compartilhados | Folhas CSS por feature sem necessidade |
| Plugin Vite oficial | Dependência de runtime de CSS-in-JS |

---

## 8. Testes

Não há runner de testes no `frontend/`. A verificação é `npm run lint` (oxlint) e `npm run build` (`tsc -b && vite build`), as duas rodando também na CI (`.github/workflows/ci.yml`).

Prioridade de qualidade: testes Jest no **backend** (services e integração HTTP) — ver [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md).

---

## 9. Backend

- Toda regra de domínio e persistência: Express em camadas (controller → service → repository).
- Auth: JWT/bcrypt no backend; o front só guarda/envia o token via `shared/api`.
- Detalhes: [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md).

---

## 10. Desenvolvimento local

Use Docker Compose conforme o [README](../README.md):

- Dev: `docker compose -f docker-compose.dev.yml up --build`
- Health: `http://localhost:3000/api/health`
- Catálogo (Vite): `http://localhost:5173`

---

## 11. Fora de escopo deste projeto

Não usamos Clean Architecture / Hexagonal no front, Feature-Sliced Design completo, Redux/saga, React Query como obrigação, OpenAPI client gerado, microfrontends, CSS-in-JS nem CSS Modules como padrão. Organização é Feature-based + HTTP `/api` + Tailwind.
