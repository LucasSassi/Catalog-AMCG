# 🌾 Catálogo do Produtor Regional — AMCG (Campos Gerais - PR)

Plataforma web voltada ao fortalecimento da economia local nos Campos Gerais do Paraná. O sistema atua como uma vitrine digital para pequenos produtores rurais e artesãos realizarem vendas diretas via WhatsApp, contando com um painel de retaguarda (backoffice) para curadoria, validação e governança da **Associação dos Municípios dos Campos Gerais (AMCG)**.

---

## 🏛️ Realização e Apoio

Este projeto é uma iniciativa desenvolvida dentro do projeto de extensão/pesquisa:

* **Projeto:** *Tecnologias no Campo e Capacitação de Pequenos Produtores* — **UEPG** (Universidade Estadual de Ponta Grossa)
* **Professora Coordenadora:** Maria Salete M. Gomes
* **Parceria:** Associação dos Municípios dos Campos Gerais (AMCG)

---

## 📌 Sobre o Projeto

O objetivo do projeto é encurtar a distância entre os pequenos produtores e os consumidores regionais, eliminando intermediários, promovendo os produtos típicos dos municípios da AMCG e capacitando os produtores para o uso de tecnologias digitais.

### **Como funciona:**
1. **Produtor:** Cadastra seu perfil e seus produtos no sistema.
2. **Backoffice (AMCG/Administração):** Analisa o cadastro, verifica os requisitos de qualidade/origem e aprova a publicação.
3. **Consumidor:** Navega pelo catálogo, filtra por categoria ou cidade e clica para negociar e comprar direto pelo **WhatsApp do próprio produtor**.

---

## 🚀 Funcionalidades

### 🛒 Vitrine Pública (Catálogo)
- **Busca & Filtros:** Busca por nome do produto, categoria e município da AMCG.
- **Página do Produtor:** Perfil com história, localização e catálogo completo de itens/produtor.
- **Venda Direta:** Botão integrado com a API do WhatsApp configurado com mensagem automática informando o item de interesse.

### 🛡️ Painel Administrativo (Backoffice)
- **Aprovação de Produtores:** Análise de novos cadastros com opção de aceitar, rejeitar ou solicitar ajustes.
- **Curadoria de Produtos:** Aprovação individual de novos itens postados na plataforma.
- **Gestão Regional:** Painel com relatórios básicos de produtores ativos por município.

---

## 🛠️ Tecnologias Utilizadas

- **Frontend:** React (Vite) · Tailwind CSS
- **Backend:** TypeScript (Node / Express) · bcrypt · JWT
- **Banco de Dados:** MongoDB (Mongoose)
- **Testes:** Jest (backend)
- **Integração:** API do WhatsApp (`https://wa.me/`)
- **Containers:** Docker Compose (frontend, backend; MongoDB só no desenvolvimento)

Arquitetura: [`docs/BACKEND_ARCHITECTURE.md`](docs/BACKEND_ARCHITECTURE.md) · [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md).

---

## Como rodar

**Pré-requisito:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado e aberto. Não é preciso instalar Node nem Mongo na máquina.

Há dois arquivos Compose. **Não suba os dois ao mesmo tempo** (eles usam as mesmas portas e nomes de container).

| Arquivo | Para que serve | Catálogo |
| -------- | -------------- | -------- |
| `docker-compose.dev.yml` | Programar: `npm run dev` nos containers, o código recarrega ao salvar | http://localhost:5173 |
| `docker-compose.yml` | Empacotado: build + Nginx com HTTPS, como o sistema sobe “de verdade” | https://localhost |

### Primeira vez

1. Clone o repositório e entre na pasta:

```bash
git clone https://github.com/LucasSassi/Catalog-AMCG.git
cd Catalog-AMCG
```

2. Crie o `.env` a partir do exemplo (valores locais já vêm preenchidos; altere a senha se quiser):

```bash
cp .env.example .env
```

No Windows (PowerShell): `Copy-Item .env.example .env`

3. Suba no modo **desenvolvimento** (recomendado para o time):

```bash
docker compose -f docker-compose.dev.yml up --build
```

4. Confira no navegador:

| Serviço | URL |
| -------- | --- |
| Catálogo (Vite) | http://localhost:5173 |
| Entrar / criar conta | http://localhost:5173/minha-conta/login |
| API (health) | http://localhost:3000/api/health |
| Catálogo público (API) | http://localhost:3000/api/produtos/catalogo |
| MongoDB | localhost:27017 |

Edite os arquivos em `frontend/` e `backend/` no VS Code. Os containers recarregam sozinhos. O Vite encaminha `/api` para o serviço `backend`. Dentro da rede Docker, o Mongo usa o hostname `mongo` (veja `MONGO_URI` no `.env`).

### Já rodei antes (desenvolver)

```bash
docker compose -f docker-compose.dev.yml up
```

Use `--build` de novo se mudou o Dockerfile. Se mudou `package.json` ou o lockfile, o `--build` não basta: veja o aviso abaixo.

> **Atenção:** no desenvolvimento, os `node_modules` do backend e do frontend ficam em volumes do Docker (`backend_node_modules` e `frontend_node_modules`), que **não são atualizados sozinhos** quando as dependências mudam, nem com `up --build`. Sintoma: depois de baixar uma branch que mudou `package.json`/`package-lock.json`, o backend cai com `Cannot find module '<pacote>'` e o catálogo mostra "O servidor está indisponível no momento". Para corrigir, com o compose de desenvolvimento no ar:
>
> ```bash
> docker compose -f docker-compose.dev.yml exec backend npm ci
> docker compose -f docker-compose.dev.yml restart backend
> ```
>
> Faça o mesmo com `frontend` quando as dependências do frontend mudarem.

### Primeiro acesso: criar o administrador

Contas criadas pela tela de login entram como `usuario`. Para acessar o `/backoffice` é preciso um administrador, criado pelo script `backend/scripts/criar-admin.ts`. Ele usa as mesmas validações do cadastro (senha com no mínimo 6 caracteres, e-mail único) e é idempotente:

- se o e-mail não existir, cria o usuário já como `admin` (exige nome e senha);
- se o e-mail já existir, apenas promove para `admin` (a senha atual é mantida);
- se já for `admin`, não altera nada.

Os dados podem vir de variáveis de ambiente (`ADMIN_EMAIL`, `ADMIN_NOME`, `ADMIN_SENHA`) ou de argumentos (`--email`, `--nome`, `--senha`). Prefira as variáveis de ambiente para a senha não ficar no histórico do terminal.

Com o compose de desenvolvimento no ar:

```bash
docker compose -f docker-compose.dev.yml exec \
  -e ADMIN_EMAIL=admin@exemplo.com -e ADMIN_NOME="Administrador" -e ADMIN_SENHA='troque-esta-senha' \
  backend npx tsx scripts/criar-admin.ts
```

Ou, de dentro de `backend/` (com `npm ci` feito) e `MONGO_URI` apontando para um Mongo acessível da máquina (ex.: `mongodb://catalog:catalog@localhost:27017/catalog_amcg?authSource=admin`):

```bash
ADMIN_EMAIL=admin@exemplo.com ADMIN_NOME="Administrador" ADMIN_SENHA='troque-esta-senha' npm run criar-admin
```

A imagem de produção (`docker-compose.yml`) não tem o `tsx`, mas já traz o script compilado em `dist-scripts/`. Com o stack empacotado no ar:

```bash
docker compose exec \
  -e ADMIN_EMAIL=admin@exemplo.com -e ADMIN_NOME="Administrador" -e ADMIN_SENHA='troque-esta-senha' \
  backend node dist-scripts/scripts/criar-admin.js
```

Depois, entre em `/minha-conta/login` com esse e-mail e senha.

Para parar:

```bash
docker compose -f docker-compose.dev.yml down
```

No compose de desenvolvimento, os dados do Mongo ficam no volume `mongo_data`.

### Empacotado (build + Nginx)

O backend empacotado roda com `NODE_ENV=production` e **não sobe** se o `JWT_SECRET` do `.env` for o valor de exemplo ou tiver menos de 32 caracteres, nem se `SMTP_HOST` estiver vazio. Gere um segredo com `openssl rand -base64 48` e preencha as variáveis `SMTP_*` antes de subir.

O compose empacotado **não sobe MongoDB**: o `MONGO_URI` do `.env` deve apontar para um Mongo externo, como o MongoDB Atlas (ex.: `mongodb+srv://usuario:senha@cluster.xxxxx.mongodb.net/catalog_amcg?retryWrites=true&w=majority`). No Atlas, libere o IP do servidor em **Network Access**.

O Nginx serve o site em HTTPS (porta 443) e a porta 80 só redireciona para `https://`. Ele exige o certificado em `certs/origin.pem` e a chave em `certs/origin.key` na raiz do projeto (a pasta `certs/` não vai para o Git):

- **Produção:** na Cloudflare, **SSL/TLS → Origin Server → Create certificate** para `catalogo.amcg.com.br`; salve o certificado como `certs/origin.pem` e a chave privada como `certs/origin.key`. O registro DNS fica com proxy (nuvem laranja) e o modo SSL da zona `amcg.com.br` não precisa ser alterado. O Nginx usa o cabeçalho `CF-Connecting-IP` para repassar à API o IP real do visitante.
- **Teste local:** gere um certificado autoassinado (o navegador vai avisar que não é confiável):

```bash
mkdir -p certs
openssl req -x509 -nodes -newkey rsa:2048 -days 365 -keyout certs/origin.key -out certs/origin.pem -subj "/CN=localhost"
```

Sem `certs/origin.pem` e `certs/origin.key` o container do frontend não sobe (fica reiniciando); o erro aparece em `docker compose logs frontend`.

Primeira vez ou depois de mudar código que entra na imagem:

```bash
docker compose up --build
```

Já rodei (sem mudar código da imagem):

```bash
docker compose up
```

| Serviço | URL |
| -------- | --- |
| Catálogo | https://localhost |
| Entrar / criar conta | https://localhost/minha-conta/login |
| API (health) | https://localhost/api/health |
| Catálogo público (API) | https://localhost/api/produtos/catalogo |

A API só é publicada em `127.0.0.1:3000` (acesso local no servidor, para depuração); de fora, ela é acessada pelo Nginx em `/api`.

Para parar: `docker compose down`.

#### Backup do MongoDB

`scripts/backup-mongo.sh` lê o `MONGO_URI` do `.env` da raiz, roda o `mongodump` num container `mongo:7` e grava `catalog-amcg-AAAA-MM-DD_HHMM.archive.gz` em `~/backups/catalog-amcg` (mude com `BACKUP_DIR`). Backups com mais de 14 dias são apagados (mude com `BACKUP_RETENCAO_DIAS`). Para rodar todo dia às 3h, adicione ao crontab do root no servidor (`crontab -e` como root; só o root pode gravar em `/var/log`):

```bash
0 3 * * * bash /caminho/Catalog-AMCG/scripts/backup-mongo.sh >> /var/log/backup-mongo.log 2>&1
```

Guarde cópias fora do servidor. Para restaurar um arquivo (com `MONGO_URI` exportado no shell):

```bash
docker run --rm -i -e MONGO_URI mongo:7 sh -c 'mongorestore --uri="$MONGO_URI" --archive --gzip' < catalog-amcg-AAAA-MM-DD_HHMM.archive.gz
```

> **Atenção:** com `--drop` (`mongorestore --uri="$MONGO_URI" --archive --gzip --drop`) as coleções existentes são apagadas e substituídas pelo conteúdo do backup. Sem `--drop`, documentos com o mesmo `_id` não são sobrescritos.

---

## 📂 Estrutura de Pastas

O backend vive em `backend/` e o frontend em `frontend/`. Backend em camadas (`application` → `domain` → `infraestructure`). Frontend Feature-based + Tailwind. Sem workers e sem Kafka. A pasta de persistência usa a grafia `infraestructure`. Ver [`docs/BACKEND_ARCHITECTURE.md`](docs/BACKEND_ARCHITECTURE.md) e [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md).

### Frontend (`frontend/src/`)

```text
frontend/src/
├── app/                        router, layouts
├── pages/
│   ├── catalog/                vitrine pública
│   └── backoffice/             login e curadoria
├── features/
│   ├── auth/                   login JWT
│   ├── produto/                catálogo e curadoria de produtos
│   └── produtor/               curadoria de produtores
├── shared/                     api client, componentes genéricos, lib
└── styles/                     Tailwind + tokens de marca
```

Rotas principais: `/` (catálogo público), `/minha-conta/login` (entrada única e criação de conta), `/minha-conta/perfil` (perfil do produtor) e `/backoffice` (painel administrativo). Após entrar, administradores acessam o painel e produtores acessam o perfil. Os endereços antigos `/backoffice/login` e `/inscricao` redirecionam para a entrada única.

Em **Meu perfil**, o produtor pode editar seus dados cadastrais, documento, registros, endereço, contatos, redes sociais e imagens. Alterações efetivas ficam aguardando aprovação administrativa antes de aparecer no catálogo. O e-mail de contato do produtor é separado do e-mail usado para entrar na conta.

```text
backend/src/
├── app.ts
├── application/
│   └── controllers/              usuario, produtor, produto
├── configuration/
│   ├── dotenv.ts
│   ├── env-constants/
│   └── factory/
├── domain/
│   ├── common/
│   ├── server/
│   ├── usuario/
│   ├── produtor/
│   └── produto/
├── infraestructure/
│   ├── db/mongo/
│   │   ├── schema/
│   │   └── models/
│   ├── repository/
│   │   ├── usuario/
│   │   ├── produtor/
│   │   └── produto/
│   ├── external/services/
│   └── export/
└── tests/
    ├── mocks/
    ├── unit/
    └── integration/
```

Cada contexto de domínio (exemplo `usuario`; o mesmo padrão vale para `produtor` e `produto`):

```text
backend/src/domain/usuario/
├── entity/
│   ├── usuario.entity.ts
│   ├── usuario.constants.ts
│   └── interfaces/
│       ├── usuario.interface.ts
│       └── usuario.service.interface.ts
├── service/
│   └── usuario.service.ts
├── repository/                    contratos read/write (sem Mongo)
│   ├── usuario.repository.read.ts
│   └── usuario.repository.write.ts
└── export/
```

Implementação Mongo do repository:

```text
backend/src/infraestructure/repository/usuario/
├── usuario.repository.read.ts
├── usuario.repository.write.ts
└── adapters/
    └── usuario.adapter.ts
```

```text
backend/src/infraestructure/db/mongo/
├── schema/                       usuario, produtor, produto
└── models/
```

```text
backend/src/tests/
├── mocks/
├── unit/
│   └── usuario/service/
└── integration/
    ├── controller/
    ├── service/
    └── repository/
```

### Camadas (resumo)

| Camada | Pasta | Responsabilidade |
|--------|--------|------------------|
| Controller | `application/controllers/` | HTTP, validação de request, chama o service |
| Service | `domain/<contexto>/service/` | Regras de negócio |
| Repository (contrato) | `domain/<contexto>/repository/` | Interfaces read/write |
| Repository (Mongo) | `infraestructure/repository/<contexto>/` | Persistência Mongoose + adapters |
| Entity | `domain/<contexto>/entity/` | Tipos e constantes do domínio |

---

## 🧪 Testes e qualidade

### Backend (Jest)

Os arquivos ficam em `backend/src/tests/`:

| Pasta | Uso |
|-------|-----|
| `unit/` | Services com repository mockado (prioridade) |
| `integration/` | Controller (HTTP via Supertest), service e repository (Mongo de teste) |
| `mocks/` | Doubles compartilhados |

```bash
cd backend
npm test
```

### Frontend (Oxlint + TypeScript)

```bash
cd frontend
npm run lint
npm run build
```

> **Dica:** com Docker em desenvolvimento, as dependências ficam nos volumes `backend_node_modules` e `frontend_node_modules`. Para editar fora do container com autocomplete no editor, rode `npm ci` dentro de `backend/` e `frontend/` na máquina local.
