# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Public catalog (vitrine) of small rural producers from the Campos Gerais region (PR, Brazil) for AMCG, a producer account area (`/minha-conta`) and an admin backoffice for curation. Consumers buy directly via the producer's WhatsApp (`wa.me` links built in `frontend/src/features/produto/lib/whatsapp.ts`). Domain language, identifiers, error messages and UI text are in **Portuguese** (`produto`, `produtor`, `usuario`, `inscricao`, `destaque`, `ativo`…) — keep new code consistent with that.

Monorepo with two independent npm projects: `backend/` (Express 5 + TypeScript + Mongoose + Zod) and `frontend/` (React 19 + Vite + Tailwind v4 + React Router 7). The root `package.json` is not used for development.

## Commands

The supported way to run everything is Docker Compose (requires `.env`, copied from `.env.example`). Never run both compose files at once — they share ports and container names. With `NODE_ENV=production` (the packaged compose) the backend refuses to start if `JWT_SECRET` is the default or shorter than 32 chars, or if `SMTP_HOST` is missing (`configuration/env-constants/env.ts`); without `SMTP_HOST` in dev the e-mail verification codes are only logged. The packaged compose has no MongoDB service; `MONGO_URI` must point to an external Mongo (e.g. Atlas). Only the dev compose runs a local `mongo` container. In the packaged compose Nginx serves HTTPS on 443 (80 only redirects) with a Cloudflare Origin Certificate mounted from `certs/origin.pem` and `certs/origin.key` (git-ignored; a self-signed pair works locally), restores the visitor IP from `CF-Connecting-IP` (`frontend/nginx/cloudflare-realip.conf`) and overwrites `X-Forwarded-For` with it, so the backend's `trust proxy` of 1 sees the real client; the API is published only on `127.0.0.1:3000`. `scripts/backup-mongo.sh` (repo root, run from cron on the server) dumps `MONGO_URI` from `.env` with `mongodump` in a `mongo:7` container into `$BACKUP_DIR` and prunes old archives. Other SMTP vars: `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

```bash
docker compose -f docker-compose.dev.yml up --build   # dev: hot reload, catalog at :5173, API at :3000
docker compose up --build                             # packaged: Nginx build, HTTPS at :443 (:80 redirects), needs certs/
```

Backend (`cd backend`):

```bash
npm test                                   # Jest (ts-jest), tests live in src/tests/**/*.test.ts
npx jest src/tests/unit/produto            # single folder/file
npx jest -t "Quando cadastrar"             # single test by name
npm run build                              # tsc (also the type check)
npx tsc -p tsconfig.scripts.json --noEmit  # type check of src + scripts/criar-admin.ts (run in CI)
npm run criar-admin                        # create/promote an admin (ADMIN_EMAIL/ADMIN_NOME/ADMIN_SENHA or --email/--nome/--senha; needs MONGO_URI)
npx tsx scripts/import-planilha.ts         # import producers/products from scripts/dados-planilha (idempotent, enters APROVADO)
# inside dev compose: docker compose -f docker-compose.dev.yml exec backend npx tsx scripts/criar-admin.ts
# production image (compiled via tsconfig.scripts.json): docker compose exec backend node dist-scripts/scripts/criar-admin.js
```

Frontend (`cd frontend`): `npm run lint` (oxlint) and `npm run build` (`tsc -b && vite build`, the type check). There is no frontend test runner.

CI (`.github/workflows/ci.yml`, Node 22) runs backend `npm ci`, `npm run build`, the scripts type check and `npm test`, and frontend `npm ci`, `npm run lint`, `npm run build`.

In dev, `node_modules` live in Docker volumes; run `npm ci` locally in each project if you need editor types or to run tests outside the container.

## Backend architecture

Layered: controller → service → repository contract → Mongo implementation. Note the folder spelling `infraestructure`.

- `src/app.ts` — `createApp({ jwtSecret, usuarioService?, recuperacaoSenhaService?, produtorService?, produtoService?, bannerService?, rateLimits?, emailSender?, codigosVerificacao?, verificarBanco? })` applies `helmet`, CORS and the 10 MB JSON parser, mounts all routers under `/api/*`, rate limiters and the final `errorHandler`. Services are optional injections; when omitted they are built by `configuration/factory/*.factory.ts`, which wire the Mongo repositories. `GET /api/health` pings Mongo and answers 503 when it is down. `domain/server/server.ts` is the entrypoint (loads env, connects Mongo, builds the SMTP/console e-mail sender, calls `createApp`).
- `application/controllers/*.controller.ts` — each exports `createXController(deps)` returning an Express `Router`. Request validation is done here with Zod schemas built from the domain constants. `inscricao.controller.ts` handles the producer+products inscription (requires login and links the new producer to the account). `conta.controller.ts` (mounted at `/api`) serves `/api/minha-conta/*` (the producer's profile and own products) and admin `/api/gestao/*` lists (approval queues, users and their producer link); unlike the other controllers it queries the Mongoose models directly.
- Pre-registration link (`application/services/pre-cadastro.service.ts`, code repository contract in `application/services/verificacao/`, Mongo impl in `infraestructure/repository/verificacao/`): `POST /api/minha-conta/pre-cadastro/consultar` (find by document, e-mail a 6-digit code to the address already on file), `/verificar` (code → data + short-lived `confirmacaoToken`), `/confirmar` (link). All three require login; at most 5 codes per pre-registration per hour (429). E-mail goes through `application/services/email/email-sender.ts` (nodemailer, or console when `SMTP_HOST` is unset).
- Password recovery (`application/services/recuperacao-senha.service.ts`, public routes in `usuario.controller.ts`): `POST /api/usuarios/recuperar-senha/solicitar` (e-mail a code; always the same 200, whether or not the account exists, and SMTP is not awaited), `/verificar` (code → 10-minute `redefinicaoToken`, one generic 400 message for any code failure), `/redefinir` (new password, 204; the token stops working once the password changes). Reuses the code repository with the key `recuperacao-senha:<userId>` in `produtorId`; limits and helpers shared with the pre-registration live in `application/services/verificacao/codigo-verificacao.ts`.
- `application/middleware/` — `createAuthMiddleware(secret)` (any valid JWT) and `createRequireAdmin(secret)` (JWT with `role: "admin"` **and** the user re-checked in the DB through the verifier `createApp` registers in `app.locals` with `registrarVerificadorUsuario`). Both reject tokens carrying `aud` (e.g. the pre-registration `confirmacaoToken`). JWT payload is `{ sub, email, role }`, roles `admin`/`usuario`. Rate limit presets live in `rate-limit.middleware.ts`.
- `domain/<contexto>/` — `entity/` (types, `*.constants.ts` with `as const` enums like `STATUS_PRODUTO`, `CATEGORIA_PRODUTO`, limits like `MAX_DESTAQUES`, `MIN/MAX_FOTOS`), `service/` (business rules, no Express/Mongoose), `repository/` (read/write interfaces only).
- `infraestructure/repository/<contexto>/` implements those interfaces with Mongoose; `adapters/*.adapter.ts` convert documents ↔ entities. Schemas/models in `infraestructure/db/mongo/`.
- Errors: throw subclasses of `AppError` from `domain/common/errors/app-error.ts` (`ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409, `TooManyRequestsError` 429); the error-handler middleware maps them to `{ error: message }` JSON responses. It also maps body-parser errors (invalid JSON 400, too large 413), Mongoose `CastError` (404 on `_id`, otherwise 400) and duplicate key `E11000` (409); anything else is 500.

Key domain rules (in services): producers and products have `status` (`PENDENTE` → `APROVADO`/`REJEITADO`, plus `ALTERADO` when existing data is edited — it leaves the catalog until re-approved, listing `camposAlterados`) set by admin curation, plus `ativo` (admin can hide an approved item from the catalog) and `destaque` (featured, capped by `MAX_DESTAQUES`). Edits send `revisao` for optimistic concurrency (409 on mismatch). Only `ativo && APROVADO` items — whose producer is also `ativo && APROVADO` — appear in public `/catalogo` endpoints. Deactivating clears `destaque`; deactivating or rejecting a producer also clears the `destaque` of its products. `CAD_PRO` document numbers are normalized (`normalizarNumeroCadPro`) and searched tolerantly (`buildCadProRegex`). `GET /api/produtores/catalogo` and `/api/produtos/catalogo` are cursor-paginated (`pageSize` ≤ 24 / ≤ 20, `lastItemId`); the producer catalog returns a summary shape.

Banners (`domain/banner`, `/api/banners`) control the catalog carousel: admin CRUD, `ativo`, `ordem` (`PUT /api/banners/ordem`) and optional `inicioEm`/`fimEm`. Only banners in effect (active and within their dates) count toward `MAX_BANNERS_ATIVOS`, and only they are served by `/imagem`. Images (≤ 1.5 MB, `MAX_BANNER_IMAGEM_BYTES`) are stored as data URLs but the public `/catalogo` endpoint returns `/api/banners/:id/imagem?v=…` URLs that stream the decoded bytes with long cache headers.

Files (logos, photos, comprovantes) are sent as JSON `{ url, contentType, nomeOriginal }` where `url` must be a base64 data URL; `domain/common/data-url.ts` checks the allowed type, that it matches `contentType` and the magic bytes (JPEG, PNG, WebP, PDF), and `MAX_ARQUIVO_BYTES` (1 MB decoded). The frontend caps files at 700 KB; backend JSON body limit is 10 MB. There is no separate upload service.

### Tests

- `tests/unit/` — services with in-memory repositories from `tests/mocks/` (`InMemoryProdutoRepository`, `InMemoryCodigoVerificacaoRepository`, `FakeEmailSender`, etc., implementing both read and write contracts); also middleware and env tests.
- `tests/integration/controller/` — Supertest against `createApp(...)` with services built on the in-memory mocks and tokens signed with a test secret. Account, profile and pre-registration tests (`conta`, `perfil`, `inscricao`) stub the Mongoose models with `jest.spyOn`. No real MongoDB is needed for the test suite.
- Naming rule (from `.cursor/rules/describeCerto.mdc`): every `describe` starts with **"Quando …"** and every `it` with **"Deve …"**; rewrite non-conforming titles when editing a test file.

## Frontend architecture

Feature-based: `pages/` (route composition) → `features/<contexto>/hooks` (loading/error state) → `features/<contexto>/api` (typed HTTP calls) → `shared/api/client.ts` (`apiRequest`). Pages should not call `fetch` directly; business rules stay in the backend (a few account/backoffice pages still call `apiRequest` directly).

- Features: `produto`, `produtor`, `banner`, `auth` (covers backend `usuario`). Each has `api/`, `components/`, `hooks/`, `lib/`, `types.ts` (API DTOs, not backend entities). Catalog and backoffice share the same features; only pages differ.
- Routes (`app/router.tsx`): public under `CatalogLayout` (`/`, `/produtores`, `/produtores/:id`, `/produtos/:id`, `/quem-somos`, `/minha-conta/login`, `/minha-conta/perfil` — the producer's profile, products, pre-registration link and inscription); `/inscricao`, `/backoffice/login` (→ `/minha-conta/login`) and `/minha-conta/produtos` (→ `/minha-conta/perfil`) are redirects. `/backoffice` sits behind `ProtectedRoute` (logged in and `isAdmin`, otherwise to `/minha-conta/login` or `/minha-conta/perfil`): `produtores`, `produtos`, `usuarios`, `destaques`, `banners`. Account and backoffice pages are `lazy` inside `LazyLoadBoundary`. `BackofficeLayout` loads producers/products once and shares them plus undo-able actions via Outlet context (`useBackofficeData`).
- Auth: JWT in `localStorage`, or `sessionStorage` when "Manter conectado" is unchecked (`shared/api/auth-token.ts`, which fires `AUTH_CHANGED_EVENT`). `SessionProvider`/`useSession` (`features/auth/`) expose `authenticated`, `isAdmin` and the producer profile. `apiRequest(path, { authenticated: true })` attaches the token and on 401 clears it and redirects to `/minha-conta/login` (`LOGIN_PATH`). API errors surface as `ApiError` with `status`.
- Files are read as data URLs capped at 700 KB (`features/produtor/lib/file-to-arquivo.ts`); banner images at 1.5 MB. Static images in `shared/assets/` are WebP (except two small PNGs); `public/robots.txt` disallows `/backoffice` and `/minha-conta`.
- Vite proxies `/api` to the backend in dev; Nginx does it in the packaged build. Styling is Tailwind v4 utilities with `@theme` tokens (no `tailwind.config.js`).

Further detail: `docs/BACKEND_ARCHITECTURE.md`, `docs/FRONTEND_ARCHITECTURE.md`.
