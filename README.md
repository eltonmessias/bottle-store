# Bottle Store — Sistema de Gestão e Vendas

Sistema para gerir e registar vendas de uma bottle store (Moçambique): vendas ao balcão,
controlo de stock e relatórios de receita e lucro. Interface toda em **Português**, moeda
**Metical** apresentada como `1 234,50 MT`.

A especificação completa está em [`docs/`](docs/).

## Estrutura

```
/backend     API REST em Spring Boot 3.3 (Java 21, Maven)
/frontend    Interface em React 19 + Vite + TypeScript (PWA)
/docs        especificação do produto e esquema SQL
```

## Requisitos

| Ferramenta | Versão | Notas |
|---|---|---|
| Java | 21 | obrigatório para o backend |
| Maven | — | não precisa de instalar: usa-se o wrapper `./mvnw` |
| Node.js | 22 LTS (ou ≥ 20.19) | o Vite 8 não arranca em versões anteriores |
| Docker | qualquer recente | opcional, só para o Postgres local |

## Arranque rápido

### 1. Base de dados

Para desenvolvimento local, sobe o Postgres com Docker:

```bash
docker compose up -d
```

O Postgres local fica na porta **5433** (a 5432 costuma estar ocupada por outras
instalações). Para mudar, define `POSTGRES_PORT` antes do `docker compose up` e ajusta
`DB_URL` no `.env` do backend.

Em alternativa, aponta para o Postgres do Supabase através das variáveis de ambiente
(ver `backend/.env.example`).

### 2. Backend

```bash
cd backend
cp .env.example .env     # preencher se não usar os valores locais por omissão
./mvnw spring-boot:run
```

A API fica em `http://localhost:8080`. Estado do serviço: `http://localhost:8080/actuator/health`.

Em Windows (PowerShell) usa `.\mvnw.cmd spring-boot:run`.

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

A interface fica em `http://localhost:5173`.

## Testes e build

```bash
cd backend  && ./mvnw test        # testes do backend
cd frontend && npm run build      # verificação de tipos + build de produção
cd frontend && npm run lint       # oxlint
```

Os testes de integração do backend usam Testcontainers, por isso precisam do Docker a correr.

## Variáveis de ambiente

Nenhum segredo entra no repositório. Cada projeto tem um `.env.example` com a lista
completa de variáveis:

- `backend/.env.example` — ligação ao Postgres, issuer e JWKS do Supabase, origens CORS.
- `frontend/.env.example` — URL da API e chave pública (anon) do Supabase.

## Regras de negócio que o código respeita

1. Um produto tem 1 a 3 níveis de venda (ex.: Caixa, Maço, Unidade); cada nível tem o seu
   `fator_base`, `preco_compra` e `preco_venda`.
2. O stock é **sempre** calculado a partir do ledger de movimentos:
   `stock = stock_inicial + soma(qtd_base)`. Nunca existe um campo de quantidade editável.
3. Vender `q` de um nível cria um movimento de `−(q × fator_base)` unidades base; o backend
   recalcula e rejeita (HTTP 409) se o stock ficasse negativo.
4. `sale_items` guarda a cópia de `preco_venda`, `preco_compra` e `fator_base` do momento da
   venda, para os relatórios históricos não mudarem quando os preços mudam.
5. Lucro de uma linha = `(preco_venda − preco_compra) × quantidade`. Vendas canceladas não contam.
6. Cancelar uma venda põe o estado em `cancelada` e cria movimentos de `devolucao` que repõem
   o stock. Nunca se apaga uma venda.
7. O `id` de `sales` e `stock_movements` é gerado no cliente (uuid) e o backend faz upsert,
   para o reenvio offline nunca duplicar.

### Convenções dos relatórios

- Um **dia de vendas** é o dia no fuso `Africa/Maputo`, não em UTC.
- O **valor do stock** usa, por unidade base, o `preco_compra` do nível de maior
  `fator_base` (é por aí que a mercadoria entra: compra-se à caixa) e o `preco_venda` do
  nível de menor `fator_base` (é assim que se vende ao balcão).
- Em **produtos mais vendidos**, a ordem é pela quantidade em unidades base — a única
  medida comparável entre quem vende à caixa e quem vende à unidade. A receita por produto
  não distribui o desconto da venda, porque não há forma justa de o repartir.
- O **CSV** tem uma linha por item vendido, separador `;`, decimais com vírgula e BOM UTF-8,
  para abrir direto no Excel em Português. Inclui as vendas canceladas, com o estado na linha.

## Estado do desenvolvimento (Parte 1 — MVP)

- [x] **Fase 0** — esqueleto do monorepo, Postgres local, README
- [x] **Fase 1** — migração Flyway `V1__schema.sql` e vista `stock_atual`
- [x] **Fase 2** — backend: produtos, categorias e stock
- [x] **Fase 3** — backend: vendas, validação de stock e cancelamento
- [x] **Fase 4** — backend: relatórios e export CSV
- [ ] **Fase 5** — autenticação com Supabase Auth (JWT/JWKS) e papéis
- [ ] **Fase 6** — frontend base: router, api client, `formatMT`, login
- [ ] **Fase 7** — frontend: ponto de venda
- [ ] **Fase 8** — frontend: produtos/stock e relatórios
- [ ] **Fase 9** — offline/PWA: IndexedDB, fila de sincronização, service worker
