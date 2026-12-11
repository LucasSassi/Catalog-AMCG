# Arquitetura — Catalog-AMCG

Catálogo digital da AMCG (Campos Gerais - PR): vitrine pública de produtores/produtos, área do produtor (`/minha-conta`) e painel de curadoria. Projeto pequeno — camadas claras, sem CQRS, MediatR, workers ou OpenAPI.

**Stack:** React (Vite) · Express 5 (TypeScript) · MongoDB (Mongoose) · Zod · bcrypt · JWT · helmet · nodemailer · Docker Compose · Jest

---

## 1. Visão geral

```text
frontend (React/Vite)  --HTTP /api-->  backend (Express)
                                            |
                     application/controllers
                                            |
                              domain/services
                                            |
                    domain/repository (contratos)
                                            |
              infraestructure/repository (Mongo)
                                            |
                                         MongoDB
```

Fluxo: request HTTP → controller → service → contrato de repository → implementação Mongoose → MongoDB.

Exceções conhecidas: `conta.controller.ts` (área do produtor e listas de gestão) e `application/services/pre-cadastro.service.ts` consultam os models Mongoose diretamente.

---

## 2. Layout do monorepo

```text
Catalog-AMCG/
├── frontend/                 React + Vite
├── backend/                  Express + TypeScript
│   └── scripts/              criar-admin.ts, import-planilha.ts (+ dados-planilha/)
├── docs/                     Documentação (este arquivo)
├── .github/workflows/ci.yml  CI (build, type check dos scripts, testes, lint)
├── docker-compose.yml
└── docker-compose.dev.yml
```

### Backend (`backend/src/`)

```text
backend/src/
├── app.ts                        createApp(...)
├── application/
│   ├── controllers/              usuario, produtor (+ produtor.schemas), produto, inscricao, banner, conta
│   ├── middleware/               auth, error-handler, rate-limit
│   └── services/
│       ├── pre-cadastro.service.ts
│       ├── recuperacao-senha.service.ts
│       ├── email/                email-sender (SMTP ou console)
│       └── verificacao/          contrato do repositório e regras comuns dos códigos
├── configuration/
│   ├── dotenv.ts
│   ├── env-constants/            env.ts (validação com Zod)
│   └── factory/                  usuario, recuperacao-senha, produtor, produto, banner
├── domain/
│   ├── common/                   errors/app-error.ts, data-url.ts, review-status.ts
│   ├── server/                   server.ts (entrypoint)
│   ├── usuario/
│   ├── produtor/
│   ├── produto/
│   └── banner/
├── infraestructure/
│   ├── db/mongo/
│   │   ├── connection.ts
│   │   ├── schema/
│   │   └── models/
│   └── repository/
│       ├── usuario/
│       ├── produtor/
│       ├── produto/
│       ├── banner/
│       └── verificacao/          códigos do pré-cadastro e da recuperação de senha
└── tests/
    ├── mocks/
    ├── unit/
    └── integration/
```

A pasta de persistência usa a grafia `infraestructure`.

---

## 3. Camadas

| Camada | Onde | Contém | Não contém |
|--------|------|--------|------------|
| **Controller** | `application/controllers/` | Rotas Express, validação de request com Zod, chama o service, monta response HTTP | Regra de negócio, Mongoose (exceto `conta.controller.ts`) |
| **Middleware** | `application/middleware/` | Autenticação JWT, admin, rate limit, tradução de erros | Regra de negócio |
| **Service** | `domain/<contexto>/service/` | Regras de negócio; orquestra entity + repository | `req`/`res`, schemas Mongoose |
| **Repository (contrato)** | `domain/<contexto>/repository/` | Interfaces read/write de persistência | Implementação Mongo |
| **Repository (impl)** | `infraestructure/repository/<contexto>/` | Mongoose + adapters entity ↔ documento | Regras de negócio |
| **Schema / Model** | `infraestructure/db/mongo/` | Schemas e models Mongoose | Lógica de domínio |
| **Entity** | `domain/<contexto>/entity/` | Tipos e constantes do domínio | HTTP ou DB |

### Exemplo por contexto (`produto`)

O mesmo padrão vale para `usuario`, `produtor` e `banner`.

**Controller** — `application/controllers/produto.controller.ts`

- Exporta `createProdutoController(deps)`, que devolve um `Router` montado em `/api/produtos`.
- Valida body/query com Zod (schemas montados a partir das constantes do domínio).
- Chama `ProdutoService` e devolve status + JSON.

**Service** — `domain/produto/service/produto.service.ts`

- Aprova/rejeita produto, aplica regras de publicação, monta filtros de catálogo.
- Usa só contratos de repository e entities — sem Express e sem Mongoose.

**Repository (contrato)** — `domain/produto/repository/`

```text
produto.repository.read.ts    # findById, listagens, cursor do catálogo, ...
produto.repository.write.ts   # create, update, removerDestaquesDoProdutor, ...
```

**Repository (impl) + adapter** — `infraestructure/repository/produto/`

```text
produto.repository.read.ts
produto.repository.write.ts
adapters/produto.adapter.ts   # document ↔ entity
```

**Schema / model** — `infraestructure/db/mongo/schema/` e `models/`

- Definem a forma do documento no MongoDB.

**Entity** — `domain/produto/entity/`

```text
produto.entity.ts
produto.constants.ts          # STATUS_PRODUTO, CATEGORIA_PRODUTO, MAX_DESTAQUES, MIN/MAX_FOTOS, ...
interfaces/
```

### Pastas de um contexto de domínio

```text
backend/src/domain/produto/
├── entity/
├── service/
│   └── produto.service.ts
├── repository/
│   ├── produto.repository.read.ts
│   └── produto.repository.write.ts
└── export/
```

### Composição (`app.ts`)

`createApp({ jwtSecret, usuarioService?, recuperacaoSenhaService?, produtorService?, produtoService?, bannerService?, rateLimits?, emailSender?, codigosVerificacao?, verificarBanco? })`:

- aplica `helmet`, CORS e `express.json` com limite de 10 MB;
- registra em `app.locals` o verificador de usuário usado pelo `requireAdmin` (`registrarVerificadorUsuario`);
- `GET /api/health` faz ping no Mongo e responde 503 quando ele está fora;
- monta os routers em `/api/usuarios`, `/api/inscricoes`, `/api/produtores`, `/api/produtos`, `/api/banners` e `/api` (conta/gestão), com rate limit nos endpoints de catálogo, login, cadastro e recuperação de senha;
- termina com o `errorHandler`.

Os services são injeções opcionais; sem eles, `configuration/factory/*.factory.ts` monta as implementações Mongo. `domain/server/server.ts` carrega o env, conecta no Mongo, prepara a coleção de códigos de verificação, cria o `emailSender` (SMTP ou console) e chama `createApp`.

---

## 4. Regras principais

### Autenticação

- JWT com payload `{ sub, email, role }` (`role`: `admin` ou `usuario`), validade de 8 h; senha com bcrypt.
- `createAuthMiddleware(secret)` aceita qualquer JWT válido; `createRequireAdmin(secret)` exige `role: "admin"` e confere no banco se o usuário ainda existe e ainda é admin.
- Os dois middlewares recusam tokens com `aud` (o `confirmacaoToken` do pré-cadastro usa `aud`, então não serve como login).

### Recuperação de senha (`RecuperacaoSenhaService`)

Rotas públicas em `usuario.controller.ts`, com o mesmo repositório de códigos do pré-cadastro (chave `recuperacao-senha:<id do usuário>`) e as mesmas regras: 10 minutos, 5 tentativas, reenvio a cada 60 s e 5 envios por hora.

1. `POST /api/usuarios/recuperar-senha/solicitar` — envia o código para o e-mail da conta. Responde sempre `200 { reenvioEmSegundos: 60 }`, exista ou não a conta e mesmo no intervalo de reenvio ou acima do limite; o SMTP não é aguardado e a falha só vai para o log.
2. `POST /api/usuarios/recuperar-senha/verificar` — com o código certo, devolve um `redefinicaoToken` (JWT de 10 minutos, `aud: "recuperacao-senha"`); qualquer falha do código dá 400 com a mesma mensagem.
3. `POST /api/usuarios/recuperar-senha/redefinir` — grava a senha nova (204). O token leva um HMAC do `senhaHash` e deixa de valer quando a senha muda.

Limites por IP a cada 15 minutos: 10 em `solicitar`; 20 somados em `verificar` e `redefinir`.

### Curadoria

- Produtores e produtos têm `status`: `PENDENTE` → `APROVADO`/`REJEITADO` (rejeição exige motivo). Editar dados de um cadastro existente o coloca em `ALTERADO` (sai do catálogo até nova aprovação e guarda `camposAlterados`).
- Edições enviam `revisao` (concorrência otimista): revisão diferente da atual → 409.
- `ativo` esconde um item aprovado; `destaque` é limitado por `MAX_DESTAQUES`. Desativar zera o `destaque`; desativar ou rejeitar um produtor também zera o `destaque` dos produtos dele.
- Só itens `ativo && APROVADO`, de produtor também `ativo && APROVADO`, aparecem nos endpoints públicos `/catalogo`.
- `GET /api/produtores/catalogo` (resumo do produtor, `pageSize` ≤ 24) e `GET /api/produtos/catalogo` (`pageSize` ≤ 20) são paginados por cursor com `lastItemId`.
- Número `CAD_PRO` é normalizado (`normalizarNumeroCadPro`) e buscado com tolerância a formatação (`buildCadProRegex`).

### Área do produtor e pré-cadastro (`conta.controller.ts`)

- `GET/PATCH /api/minha-conta/perfil` e `GET /api/minha-conta/produtos`, `PATCH /api/minha-conta/produtos/:id`: o usuário logado vê e edita o próprio produtor e os produtos dele.
- `POST /api/inscricoes` exige login: cria produtor + produtos pendentes e vincula à conta (desfaz o que criou se algo falhar).
- Vínculo a um pré-cadastro existente (`PreCadastroService`), todas as etapas com login:
  1. `POST /api/minha-conta/pre-cadastro/consultar` — acha o pré-cadastro pelo documento e envia um código de 6 dígitos para o e-mail que já estava no cadastro (sem devolver dados do produtor);
  2. `POST /api/minha-conta/pre-cadastro/verificar` — com o código certo, devolve os dados e um `confirmacaoToken` de 10 minutos preso à conta;
  3. `POST /api/minha-conta/pre-cadastro/confirmar` — vincula a conta.
- O código vale 10 minutos, aceita 5 tentativas, tem reenvio a cada 60 s e no máximo 5 envios por pré-cadastro por hora (429). Fica só como hash (repositório em `infraestructure/repository/verificacao/`).
- Gestão (admin): `GET /api/gestao/aprovacoes` e `/api/gestao/aprovacoes/produtores` (filas `PENDENTE`/`ALTERADO`), `GET /api/gestao/usuarios`, `GET /api/gestao/produtores` e `PUT /api/gestao/usuarios/:id/vinculo`.

### Banners

- CRUD admin em `/api/banners`, `ativo`, `ordem` (`PUT /api/banners/ordem`) e `inicioEm`/`fimEm` opcionais.
- Só banners vigentes (ativos e dentro das datas) contam no limite `MAX_BANNERS_ATIVOS` e só eles são servidos por `/api/banners/:id/imagem`.
- Imagens de até 1,5 MB (`MAX_BANNER_IMAGEM_BYTES`), guardadas como data URL; o `/catalogo` devolve URLs `/api/banners/:id/imagem?v=…` com cache longo.

### Arquivos

- Enviados como JSON `{ url, contentType, nomeOriginal }`, com `url` em data URL base64.
- `domain/common/data-url.ts` confere o tipo permitido, se ele bate com o `contentType` e com os bytes iniciais (JPEG, PNG, WebP, PDF) e o limite `MAX_ARQUIVO_BYTES` (1 MB decodificado).

### Erros

- Services lançam subclasses de `AppError` (`ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409, `TooManyRequestsError` 429).
- O `errorHandler` responde `{ error: mensagem }` e também traduz erros do body-parser (JSON inválido 400, corpo grande demais 413), `CastError` do Mongoose (404 em `_id`, 400 nos demais campos) e chave duplicada `E11000` (409). O resto vira 500.

---

## 5. Persistência e ambiente

- **MongoDB** é a única fonte de dados.
- **Mongoose** fica em `infraestructure` (schemas, models, repositories), com as exceções da seção 1.
- Variáveis (ver `.env.example`): `MONGO_URI`, `JWT_SECRET`, `PORT` e `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
- Com `NODE_ENV=production` o backend não sobe se o `JWT_SECRET` for o padrão ou tiver menos de 32 caracteres, nem sem `SMTP_HOST`. Em desenvolvimento, sem `SMTP_HOST`, o código de verificação só aparece no log.

---

## 6. Scripts

| Comando | O que faz |
|---------|-----------|
| `npm run criar-admin` | Cria o primeiro admin ou promove um usuário (`ADMIN_EMAIL`/`ADMIN_NOME`/`ADMIN_SENHA` ou `--email`/`--nome`/`--senha`); idempotente |
| `npx tsx scripts/import-planilha.ts` | Importa produtores e produtos de `scripts/dados-planilha/` já aprovados; idempotente |

Na imagem de produção o `criar-admin` roda compilado (via `tsconfig.scripts.json`): `docker compose exec backend node dist-scripts/scripts/criar-admin.js`.

---

## 7. Testes (Jest)

Framework: **Jest** com `ts-jest`. Rodar `npm test` dentro de `backend/`. Não precisa de MongoDB real.

```text
backend/src/tests/
├── mocks/           # repositórios em memória (InMemory*Repository), FakeEmailSender, arquivos de exemplo
├── unit/            # services, middlewares, env, regex do CAD_PRO
└── integration/
    └── controller/  # HTTP via Supertest contra createApp(...)
```

| Tipo | Foco |
|------|------|
| Unitário | Services com os repositórios em memória; middlewares e validação do env |
| Integração | Controllers via Supertest, com services sobre os mocks e tokens assinados com um segredo de teste |

Os testes de conta, perfil e pré-cadastro (`conta`, `perfil`, `inscricao`) usam `jest.spyOn` nos models Mongoose, já que essas rotas acessam os models diretamente.

Convenção de nomes: todo `describe` começa com "Quando …" e todo `it` com "Deve …".

---

## 8. Frontend

- React + Vite + Tailwind em `frontend/`.
- Arquitetura Feature-based (pages → features → shared); detalhes em [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md).
- Em desenvolvimento, o Vite encaminha `/api` para o backend (proxy); no build empacotado, o Nginx.
- Contrato com a API: HTTP JSON sob `/api`.

---

## 9. Desenvolvimento local

Use Docker Compose conforme o [README](../README.md):

- Dev: `docker compose -f docker-compose.dev.yml up --build`
- Health: `http://localhost:3000/api/health`
- Catálogo (Vite): `http://localhost:5173`

---

## 10. Fora de escopo deste projeto

Não usamos CQRS/MediatR, workers, Kafka, camada de contrato OpenAPI nem PostgreSQL. Persistência é MongoDB; organização é controller → service → repository.
