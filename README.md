# Big Brother — Sistema de Gestão e Vendas

Sistema para gerir e registar vendas da **Big Brother**, uma bottle store em Moçambique: vendas ao balcão,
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
cd frontend && npm test           # testes do frontend (Vitest)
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

0. Tudo pertence a uma loja (`tenants`). Nenhuma tabela de negócio existe sem `tenant_id`,
   e nenhuma consulta o pode esquecer — ver *Multi-loja*, abaixo.
1. Um produto tem 1 a 3 níveis de venda (`sale_units`, ex.: Caixa, Maço, Unidade); cada nível
   tem o seu `factor`, `cost_price` e `sale_price`.
2. O stock é **sempre** calculado a partir do ledger de movimentos: `stock = soma(base_quantity)`,
   sem excepções. Nunca existe um campo de quantidade editável — nem o stock de arranque, que
   é o movimento `opening`.
3. Vender `q` de um nível cria um movimento de `−(q × factor)` unidades base; o backend
   recalcula e rejeita (HTTP 409) se o stock ficasse negativo.
4. `sale_items` guarda a cópia de `product_name`, `unit_price`, `unit_cost` e `factor` do
   momento da venda, para os relatórios históricos não mudarem quando os preços mudam.
5. Lucro de uma linha = `(unit_price − unit_cost) × quantidade`. Vendas canceladas não contam.
6. Cancelar uma venda põe o estado em `cancelled`, guarda quem cancelou e cria movimentos de
   `return` que repõem o stock. Nunca se apaga uma venda.
7. O `id` de `sales` e `stock_movements` é gerado no cliente (uuid) e o backend faz upsert,
   para o reenvio offline nunca duplicar. O número que o dono lê (`sales.number`) é outra
   coisa: sequencial dentro da loja, atribuído pelo contador em `tenant_counters`.
8. As datas do negócio são separadas das de gravação: `sold_at`, `occurred_at` e `received_at`
   dizem quando a coisa aconteceu, `created_at` quando a linha chegou à base. Uma venda feita
   offline no sábado conta no sábado, mesmo que só sincronize na segunda.

### Acesso direto à base de dados (Supabase)

No Supabase, tudo o que está no esquema `public` é exposto pela Data API
(PostgREST) e alcançável com a chave `anon` — que vai dentro do JavaScript, à vista de
todos. Sem proteção, qualquer pessoa leria e escreveria nas tabelas por fora da API,
contornando as regras de stock, os preços e os papéis.

A migração `V1_1__seguranca.sql` fecha isso: liga RLS em todas as tabelas, sem criar
nenhuma política, por isso nenhum papel que não seja o dono tem acesso. O backend liga-se
como dono e não é afetado. A vista `current_stock` leva `security_invoker = on`, senão
correria com as permissões de quem a criou e passaria por cima do RLS das tabelas.

A `V6__multi_tenant.sql` acrescenta-lhe políticas por loja — ver *Multi-loja*.

> **Um passo manual, só no Supabase.** A tabela `flyway_schema_history` não pode ser
> fechada por uma migração: o `ALTER` precisa de um lock que o próprio Flyway segura
> enquanto migra, e a instrução fica à espera até expirar. Aplica-se uma vez, por fora:
>
> ```sql
> alter table flyway_schema_history enable row level security;
> ```
>
> Já está aplicada no projeto atual. Só guarda versões de migrações, mas não há razão
> para a deixar aberta.

Qualquer tabela nova (Parte 2) precisa da mesma linha de RLS na sua migração.

### Autenticação e papéis

O login acontece no frontend, com o Supabase Auth. A API valida o JWT contra a chave
pública do projeto (JWKS, ES256) e **não guarda nenhum segredo de autenticação** — só a
password da base de dados.

O papel vive na tabela `users`, não no token: o dono muda um papel na base de dados e
passa a valer logo, sem esperar que o token dessa pessoa expire. É também dessa tabela que
sai a loja do pedido.

São três papéis:

- **Dono** — faz tudo, incluindo as contas do negócio e quem tem acesso à loja.
- **Gerente** — toma conta do balcão: vende, cria produtos, dá entrada de stock e cancela
  vendas. Não vê relatórios.
- **Caixa** — só o balcão: procura o produto e regista a venda.

| Operação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver o catálogo (é com ele que se vende) | ✓ | ✓ | ✓ |
| Registar vendas | ✓ | ✓ | ✓ |
| Ver stock e histórico de vendas | ✓ | ✓ | ✗ |
| Ver clientes | ✓ | ✓ | ✓ |
| Criar e editar clientes | ✓ | ✓ | ✗ |
| Vender fiado | ✓ | ✓ | ✓ |
| Receber de uma dívida | ✓ | ✓ | ✓ |
| Ver todas as dívidas da loja | ✓ | ✓ | ✗ |
| Registar entradas e ajustes de stock | ✓ | ✓ | ✗ |
| Criar, editar e desativar produtos; criar categorias | ✓ | ✓ | ✗ |
| Cancelar vendas | ✓ | ✓ | ✗ |
| Relatórios e export CSV | ✓ | ✗ | ✗ |
| Registar utilizadores e mudar papéis | ✓ | ✗ | ✗ |

**Quem entra:** só quem tem perfil na tabela `users`. Um utilizador autenticado no
Supabase mas sem perfil recebe 401 `PERFIL_NAO_REGISTADO`. Duas exceções controladas:

- **Arranque de uma loja nova:** se ainda não existe nenhum perfil, o primeiro a entrar
  fica `dono`. Sem isto não havia por onde começar.
- `AUTH_AUTO_REGISTO=true` cria perfis de `caixa` automaticamente. Fica **desligado**
  por omissão, e só deve ser ligado se o registo público estiver fechado no Supabase.

> **Fecha o registo público no Supabase** (*Authentication → Sign In / Providers → Email →
> Allow new users to sign up: off*). Caso contrário, qualquer pessoa cria conta no projeto;
> não entra na API enquanto o dono não a registar, mas é uma porta a menos deixá-la fechada.

Para dar acesso a alguém: o dono cria o utilizador em *Authentication → Users* no
Supabase, copia o `id` e faz `POST /api/profiles` com `{ id, nome, papel }`.

**Para retirar o acesso:** no ecrã de Utilizadores, *Retirar acesso*
(`DELETE /api/profiles/{id}`). O perfil não se apaga — `sales.created_by` aponta para ele
e é dele que vem o nome de quem registou cada venda —, fica marcado como sem acesso e
deixa de entrar. *Devolver acesso* (`POST /api/profiles/{id}/reactivate`) abre a porta
outra vez, e a loja nunca fica sem um dono que entre.

Apagar a conta em *Authentication → Users* é outra coisa: tira a forma de iniciar sessão,
mas não mexe no perfil, porque são duas bases diferentes e não há chave estrangeira entre
elas. Convém fazer as duas: retirar o acesso aqui e apagar a conta lá.

### Fiado

Três decisões da loja, e o resto segue delas:

1. **Qualquer pessoa ao balcão pode fiar**, incluindo o caixa.
2. **Não há limite de dívida.** Cresce, e vê-se no ecrã de Fiado.
3. **A venda fiada só conta na receita e no lucro quando o cliente paga**, e no dia em que
   paga. Um pagamento parcial conta a parte proporcional: metade paga, metade da receita e
   metade do lucro.

A (3) é a que mexe mais. O relatório diário deixou de contar as vendas fiadas no dia em que
se venderam e passou a contar os **recebimentos** no dia em que entraram; as vendas pagas na
altura continuam como estavam. É o que faz a caixa bater certo com o relatório, e é o preço
de bater certo: a mercadoria pode sair num mês e o lucro aparecer noutro.

A dívida nunca é uma coluna — é o total da venda menos a soma dos recebimentos, pela mesma
razão do stock. Um recebimento não se apaga nem se edita; se foi mal registado, regista-se o
contrário. Cancelar a venda faz a dívida desaparecer, porque a mercadoria voltou.

### Offline e sincronização

A app é uma PWA: depois da primeira visita, o service worker guarda os ficheiros e ela
abre sem internet. Os dados seguem duas vias:

- **Leituras** (produtos, stock, relatórios) — a cache do TanStack Query é gravada em
  IndexedDB, por isso a app abre com os últimos dados conhecidos mesmo sem ligação.
- **Escritas** (vendas, entradas de stock) — quando a rede falha, a operação entra numa
  fila em IndexedDB com o `uuid` que já tinha. A fila é enviada pela ordem de criação
  quando a ligação volta; como o id não muda, o backend faz upsert e nunca duplica.

Uma recusa do servidor (ex.: stock insuficiente) não é falha de rede: essa operação fica
marcada como recusada, deixa de ser tentada e espera decisão do utilizador. Um 401/403 é
tratado como temporário — volta a ser tentado quando a sessão voltar.

**Limites honestos** (também escritos no rodapé da própria app):

- A primeira abertura em cada dispositivo precisa de internet.
- Se a app for totalmente fechada sem ligação, pode não reabrir até haver rede.
  Recomendação: manter a app aberta no dispositivo do balcão.

### Caixas, embalagens e unidades

Um produto vende-se em 1 a 3 níveis, e o stock vive **sempre na unidade mais pequena**.
A Castle Lite, com caixa de 4 embalagens e venda nas duas formas, fica assim:

| | |
|---|---|
| Unidade base | `embalagem` |
| Nível *Caixa* | `fator_base = 4` |
| Nível *Embalagem* | `fator_base = 1` |

Entrada de 2 caixas soma 8; vender 1 embalagem subtrai 1; ficam 7 — que a interface
mostra como **"1 caixa e 3 embalagens"** (`lib/niveis.ts`). Só a apresentação é repartida:
guardar dois contadores criaria estados impossíveis (−1 embalagem com 2 caixas) e partiria
o offline, onde dois dispositivos somam movimentos na mesma unidade sem conflito.

O que não encher nenhum nível fica no resto, em unidades base — é o que acontece quando os
fatores não são múltiplos uns dos outros (um nível de 6 e outro de 4). O ecrã de Stock
mostra as duas leituras lado a lado: a repartida e a conta em unidades base.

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

## Multi-loja

A partir da `V6__multi_tenant.sql` a loja deixou de ser implícita — deixou de ser *a base de
dados inteira* — e passou a ser uma linha em `tenants`. Todas as tabelas de negócio levam
`tenant_id`.

**Como a loja do pedido é descoberta.** O token traz o `sub`; a linha de `users` com esse
`auth_id` diz a que loja pertence. É a única consulta que procura em todas as lojas, e é
feita uma vez por pedido, na autenticação. O valor fica em `ContextoDoTenant`, e o
`FiltroDeTenant` garante que não sobrevive ao pedido — as threads são reaproveitadas, e a
loja de uma pessoa não pode ficar à espera do pedido seguinte.

**Como o filtro é imposto.** Duas camadas, por ordem de importância:

1. **`@TenantId` do Hibernate**, em todas as entidades menos `Perfil`. O Hibernate mete
   `tenant_id = ?` em cada consulta e preenche a coluna em cada inserção. Nenhum serviço
   escreve esse `where` — é isso que o torna impossível de esquecer.
2. **Políticas de RLS** por loja, que leem `app.tenant_id` da sessão. Quem pousa esse valor
   é a `FonteDeDadosComTenant`, em cada ligação entregue pelo pool.

Hoje quem garante o isolamento é a camada 1, porque o backend liga-se como **dono** das
tabelas e o dono ignora o RLS. A camada 2 passa a primeira no dia em que a aplicação tiver
um papel próprio na base com `force row level security` — que é o passo seguinte, e está por
fazer. Não se forçou agora de propósito: forçado, qualquer transação que se esqueça de pousar
o `app.tenant_id` (o Flyway, um job, um `psql` de madrugada) vê zero linhas em vez de dar
erro, que é a pior forma de falhar.

**O que uma sessão não pode fazer.** O Hibernate lê a loja **uma vez**, ao abrir a sessão, e
fixa-a. Uma sessão nunca vê duas lojas. O reverso é que código que corra fora de um pedido
autenticado tem de pousar a loja antes de abrir transação — é o que `TesteIntegracaoBase` faz,
e porquê.

**Consultas nativas.** Os relatórios e o stock são SQL escrito à mão, onde o `@TenantId` não
chega: aí o `tenant_id` vai a mão, por `ContextoDoTenant.exigir()`. É a parte frágil, e é a
que `IsolamentoEntreLojasTest` cobre — uma venda numa loja não pode aparecer no relatório da
outra.

**Nomes.** O esquema está em inglês; o código Java e a API continuam em português. O
mapeamento vive nos `@Column`/`@Table` e nas enumerações, que guardam dois valores: um para a
base (`owner`, `cash`, `completed`) e um para o JSON (`dono`, `dinheiro`, `ativa`). Foi assim
que o esquema mudou inteiro sem o frontend se mexer.

## Estado do desenvolvimento (Parte 1 — MVP)

- [x] **Fase 0** — esqueleto do monorepo, Postgres local, README
- [x] **Fase 1** — migração Flyway `V1__schema.sql` e vista do stock
- [x] **Fase 2** — backend: produtos, categorias e stock
- [x] **Fase 3** — backend: vendas, validação de stock e cancelamento
- [x] **Fase 4** — backend: relatórios e export CSV
- [x] **Fase 5** — autenticação com Supabase Auth (JWT/JWKS) e papéis
- [x] **Fase 6** — frontend base: router, api client, `formatMT`, login
- [x] **Fase 7** — frontend: ponto de venda
- [x] **Fase 8** — frontend: produtos/stock e relatórios
- [x] **Fase 9** — offline/PWA: IndexedDB, fila de sincronização, service worker

- [x] **Fase 10** — frontend completo: histórico de vendas com cancelamento, ecrã de stock
      com o ledger, categorias, utilizadores e fila de sincronização

**Parte 1 completa.** O esquema está aplicado no Supabase (`V1` e `V1_1`) e a API arranca
ligada a ele.

### Interface

O visual é um sistema próprio, em `frontend/src/estilos/`:

- `tokens.css` — cores, espaço, escala de texto, raios e sombras. **Nenhum ecrã usa
  valores soltos**: tudo sai daqui, e é isso que mantém a aplicação coerente.
- `base.css` — reset, tipografia e as regras que valem para tudo (números tabulares,
  foco visível, movimento reduzido).
- `componentes.css` — botões, campos, tabelas, painéis, etiquetas, avisos, modais.
- `moldura.css` — navegação lateral no computador, barra inferior no telemóvel.

A marca (`Logotipo`) são duas garrafas sobrepostas — o par sugere o duplo **B** do nome e
continua legível a 16px. É SVG desenhado à mão, pelo que acompanha o tema e não precisa de
ser descarregado; o nome é texto a sério, não imagem. O mesmo símbolo serve de ícone da
aplicação (`public/icone.svg`) e do separador (`public/favicon.svg`), onde a garrafa de
trás é dispensada por fechar a esse tamanho.

> O nome técnico da base local (`bottle-store`) **não acompanha** o nome da loja: mudá-lo
> faria a app abrir uma base vazia e perder as vendas que ainda estivessem por enviar.
- `ecras.css` — o que é próprio do balcão, do recibo e das listas.

Os gráficos são feitos à mão em SVG (`GraficoDeBarras`): uma biblioteca de gráficos pesaria
mais do que a aplicação e seria descarregada no primeiro arranque, que é o único momento em
que a app precisa mesmo de internet. As cores das séries foram validadas com o verificador
de paletas em modo claro e escuro — separação ΔE 30 em deuteranopia, contraste acima de 3:1
— e cada série é também identificada por rótulo, nunca só pela cor. Ao lado de cada gráfico
há sempre a tabela com os mesmos números.

Modo claro e escuro, ambos tratados. Em desenvolvimento, **`/estilos`** mostra o catálogo
de todas as peças num sítio só — serve para ver o sistema sem passar pelo login e para
manter a coerência quando se acrescentam ecrãs. A rota não existe na build de produção.

### Ecrãs

| Ecrã | Quem | O que faz |
|---|---|---|
| Balcão | Todos | Procurar, carrinho, desconto, pagamento, troco, recibo |
| Vendas | Dono, Gerente | Histórico por data, recibo e cancelamento (repõe o stock) |
| Produtos | Dono, Gerente | Catálogo, níveis e preços; criar, editar, desativar, reativar e dar entrada |
| Stock | Dono, Gerente | Stock com alerta de mínimo, entrada e o ledger de cada produto |
| Clientes | Dono, Gerente | Quem compra na loja; o caixa lê a lista, não a muda |
| Fiado | Dono, Gerente | Quem deve, há quanto tempo, e registar o que vai pagando |
| Relatórios | Dono | Receita, lucro, mais vendidos, valor do stock, export CSV |
| Utilizadores | Dono | Dar acesso pelo id do Supabase e mudar papéis |
| Por enviar | Todos | O que ficou no dispositivo; enviar agora e descartar recusadas |

Um produto nunca se apaga — o histórico de vendas depende dele. Desativar tira-o do
balcão e das listagens; o botão **Reativar**, no cartão de um produto desativado, devolve-o
ao balcão com o stock que sempre teve (`POST /api/products/{id}/reactivate`). Para o ver,
ligue *Mostrar também os desativados* no ecrã de Produtos.
