# Big Brother — Sistema de Gestão e Vendas

Sistema para gerir e registar vendas da **Big Brother**, uma bottle store em Moçambique: vendas ao balcão,
controlo de stock e relatórios de receita e lucro. Interface toda em **Português**, moeda
**Metical** apresentada como `1 234,50 MT`.

A especificação completa está em [`docs/`](docs/).

## Estrutura

```
/frontend    Interface em React 19 + Vite + TypeScript (PWA)
/supabase    O backend: esquema, políticas, funções e Edge Functions
/docs        especificação do produto e esquema SQL
```

Não há servidor de aplicação. As regras — stock, caixa, permissões, numeração de
vendas — vivem em funções `plpgsql` dentro da base de dados, e o telemóvel fala com
elas directamente.

A razão é simples: sem backend, quem fala com a base é um telemóvel que qualquer
pessoa pode abrir e inspeccionar. Uma regra escrita no frontend não é uma regra — é
uma sugestão. Por isso tudo o que decide está do lado de dentro.

```
/supabase/migrations   esquema, políticas RLS, grants e as funções de negócio
/supabase/testes       o arnês: um auth.users imitado e 149 afirmações
/supabase/functions    Edge Functions (só o que precisa da chave de serviço)
/supabase/dados        exportação dos dados da loja para o projeto Supabase
```

## Requisitos

| Ferramenta | Versão | Notas |
|---|---|---|
| Node.js | 22 LTS (ou ≥ 20.19) | o Vite 8 não arranca em versões anteriores |
| Docker | qualquer recente | só para correr os testes do SQL localmente |
| Supabase CLI | opcional | para aplicar migrações e publicar Edge Functions |

## Arranque rápido

Para pôr a loja a funcionar de verdade num projeto Supabase — incluindo passar os dados
que já existem —, o guia passo a passo é
[`docs/por-de-pe-no-supabase.md`](docs/por-de-pe-no-supabase.md). O que está aqui é o
resumo.

### 1. O projeto Supabase

Criar um projeto em [supabase.com](https://supabase.com) e aplicar o que está em
`supabase/migrations/`, por ordem — pelo *SQL Editor* do painel ou com a CLI:

```bash
supabase link --project-ref <ref-do-projeto>
supabase db push
```

Depois publicar as duas Edge Functions, que são o único código do lado do servidor:

```bash
supabase functions deploy criar-utilizador
supabase functions deploy repor-password
```

**Fechar o registo público** (*Authentication → Sign In / Providers → Email → Allow new
users to sign up: off*). Quem dá acesso é o dono, pela aplicação; deixar o registo aberto
permite a qualquer pessoa criar conta no projeto.

### 2. A primeira conta

Criar a conta do dono em *Authentication → Users* e depois, no *SQL Editor*, dar-lhe a
loja e o papel:

```sql
insert into public.tenants (id, name) values (gen_random_uuid(), 'Big Brother')
returning id;

insert into public.users (id, tenant_id, name, role, email)
values ('<id-da-conta-no-auth>', '<id-da-loja>', 'Nome do dono', 'owner', 'dono@exemplo.mz');

insert into public.tenant_counters (tenant_id, next_sale_number) values ('<id-da-loja>', 1);
```

A partir daí o dono dá acesso aos outros pela própria aplicação, no ecrã de Utilizadores.

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local    # preencher com a URL e a chave anónima do projeto
npm install
npm run dev
```

### 4. Pôr online

A app é só ficheiros estáticos — não há servidor de aplicação para manter de pé. O
`frontend/vercel.json` traz o comando de construção, a pasta de saída, o reencaminhamento
das rotas (sem ele, abrir `/vendas` directamente dá 404, porque as rotas são decididas no
telemóvel) e a cache: os ficheiros com hash no nome guardam-se para sempre, o `sw.js` e o
`index.html` nunca.

Os passos, com as variáveis e o que confirmar no fim, estão em
[`docs/por-a-app-online-na-vercel.md`](docs/por-a-app-online-na-vercel.md). O único campo
que não sai do ficheiro é o **Root Directory**, que tem de ser `frontend`.

## Testes

### O SQL

Correm numa base limpa no Postgres do Docker. Não precisam de conta Supabase nem da
CLI: o `auth.users` e o `auth.uid()` são imitados em `supabase/testes/00_auth_falso.sql`,
e as políticas não sabem a diferença — são elas que estão a ser testadas, não o Auth.

```bash
docker compose up -d
./supabase/testes/correr.sh
```

Correm como `authenticated` e não como dono da base, de propósito: ao dono da tabela o
RLS não se aplica, e um teste feito com ele passa inclusive com as políticas todas
apagadas.

### O frontend

```bash
cd frontend
npm test
npm run lint
npx tsc --noEmit
```

## Variáveis de ambiente

Só duas, as duas no frontend (ver `frontend/.env.example`):

| Variável | O que é |
|---|---|
| `VITE_SUPABASE_URL` | o endereço do projeto |
| `VITE_SUPABASE_ANON_KEY` | a chave anónima — pública, vai no pacote do telemóvel |

A chave anónima não dá acesso a nada por si: quem decide o que se vê e se faz são as
políticas RLS e as funções, que olham para o utilizador autenticado.

A **chave de serviço** (`service_role`) nunca aparece no frontend. Ela passa por cima de
todas as políticas, de todas as lojas, e num ficheiro do frontend acabava no telemóvel de
quem está ao balcão. Vive nos segredos das Edge Functions, que o Supabase lhes dá
automaticamente.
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

### Segurança: o telemóvel fala directamente com a base

Tudo o que está no esquema `public` é exposto pela Data API (PostgREST) e alcançável com
a chave `anon`, que vai dentro do JavaScript, à vista de todos. Sem proteção, qualquer
pessoa leria e escreveria nas tabelas por fora da aplicação, contornando as regras de
stock, os preços e os papéis.

São duas camadas, e as duas são necessárias:

**As políticas RLS** decidem *quais linhas* cada pessoa vê e escreve, por comando. Por
comando e não uma por tabela, porque `USING` não é verificado num `INSERT`: uma política
só com `USING` deixava o gerente inserir um produto na loja do vizinho.

**Os grants** decidem *se a tabela se vê*. Faltar um grant dá "permission denied for
table", que não se parece nada com uma política a recusar, e manda depurar a política
errada durante uma hora. O papel `anon` não leva nada — uma loja não tem página aberta ao
público, tem pessoal. E não há um único grant de `DELETE` em toda a aplicação: desativa-se
(`active = false`) e os factos ficam.

As vendas, os itens, os movimentos de stock, os pagamentos, a caixa e o contador de vendas
ficam **sem política de escrita nenhuma**, e isso é deliberado: sem política o Postgres
recusa. São factos, e um facto não se escreve à mão a partir de um telemóvel —
escreve-se pelas funções que impõem as regras, que validam o stock, a caixa e a numeração
antes de gravar. É isto que impede alguém de inserir uma venda sem o movimento de stock
que lhe pertence.

> **Recusar tem duas formas, e a diferença custa.** Um `INSERT` contra o `WITH CHECK`
> levanta erro. Um `UPDATE` sem política que o deixe passar **não levanta nada**: as
> linhas não existem para quem pergunta, a instrução devolve `UPDATE 0` com sucesso, e o
> caixa que se tente promover a dono não recebe mensagem nenhuma. O RLS não recusa,
> filtra em silêncio.

Qualquer tabela nova precisa de RLS ligado, políticas por comando e os seus grants.

### Autenticação e papéis

A autenticação é do **Supabase Auth**. O token dura uma hora e é renovado sozinho pelo
`supabase-js` — sem renovação, o caixa era posto fora a meio do turno.

`public.users.id` **é** o id do `auth.users`: a mesma chave, sem coluna intermédia. Isso
poupa uma consulta em cada política RLS, e as políticas correm em todas as linhas de todas
as consultas.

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

**Com a caixa fechada, quem só tem o balcão não entra.** O `exigir_caixa_aberta()` já
recusava a venda, mas só ao confirmar — depois de o carrinho estar montado e a quantidade
dita em voz alta ao cliente, que ao balcão é tarde. A porta fecha-se à entrada
(`features/cash/PortaDoCaixa.tsx`): o caixa vê uma folha a dizer que a caixa está fechada
e nada mais, e ela desaparece sozinha quando o dono a abrir.

O gerente e o dono passam na mesma: o gerente tem produtos, stock, clientes e fiado para
tratar com a caixa fechada, e o dono é quem a abre — barrá-los era trancar a chave do lado
de dentro.

Uma caixa que o servidor já considera expirada conta como fechada, e isso verifica-se pela
hora e não só pelo estado: a resposta guardada continua a dizer "aberta" depois da hora de
fecho. E **não se sabe não é fechada**: sem ligação, o balcão abre na mesma e a venda fica
na fila — trancá-lo por causa da internet era fechar a loja na hora em que a rede falha.

**Quem entra:** só quem tem linha na tabela `users`, activa. Uma conta autenticada no Auth
sem essa linha é posta fora outra vez com `SEM_ACESSO` — a conta existe, a loja é que não
a conhece. Não há registo automático: quem dá acesso é o dono.

**Para dar acesso a alguém:** no ecrã de Utilizadores, *Dar acesso*, com email, password
inicial e papel. Por baixo isso é a Edge Function `criar-utilizador`, que é o único sítio
onde a chave de serviço existe — criar uma conta no `auth.users` exige-a, e no telemóvel
ela acabava no aparelho de quem está ao balcão.

A ordem das verificações nessa função é o que a torna segura, e não o facto de existir:
primeiro confirma-se, com o token de quem pediu e pela base, que ele é dono; só depois se
toca na chave de serviço. Ao contrário, bastava chamá-la com um token de caixa para criar
um dono.

**Para retirar o acesso:** *Retirar acesso*. A linha não se apaga — `sales.created_by`
aponta para ela e é dela que vem o nome de quem registou cada venda —, fica marcada como
sem acesso e deixa de entrar. *Devolver acesso* abre a porta outra vez, e a loja nunca
fica sem um dono que entre: o último dono não se despromove nem se desactiva a si mesmo.

Apagar a conta em *Authentication → Users* apaga também a linha daqui, por `ON DELETE
CASCADE`. Não apaga o que essa pessoa registou: as vendas e os movimentos apontam para ela
com `ON DELETE NO ACTION`, por isso o Postgres recusa apagar quem já vendeu. Quem sai
perde o acesso, não a assinatura do que fez.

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

- Um **dia de vendas** é o dia no fuso `Africa/Maputo`, não em UTC — e é o dia em que a
  venda foi **feita**, não aquele em que chegou ao servidor. O balcão carimba a hora ao
  confirmar e manda-a no pedido (`vendidaEm`); sem isso, uma venda feita sem rede na sexta
  à noite e sincronizada no sábado contava no sábado. O servidor não acredita nela
  cegamente: mais de cinco minutos à frente, ou mais de sete dias atrás, e usa a hora dele
  — um telemóvel com o relógio por acertar punha a venda em 2019 (`hora_da_venda`).
- A **caixa** não é só uma janela de tempo: tem fundo de maneio, contagem ao fechar e a
  diferença entre as duas coisas. O que devia estar na gaveta é o fundo, mais as vendas em
  dinheiro do turno, mais o fiado pago em dinheiro durante ele — M-Pesa, e-Mola e cartão
  não passam pela gaveta. O número é **gravado no fecho**, não recalculado: uma venda
  cancelada na semana seguinte não pode mudar um acerto já assinado.
- O **valor do stock** usa, por unidade base, o `preco_compra` do nível de maior
  `fator_base` (é por aí que a mercadoria entra: compra-se à caixa) e o `preco_venda` do
  nível de menor `fator_base` (é assim que se vende ao balcão).
- Em **produtos mais vendidos**, a ordem é pela quantidade em unidades base — a única
  medida comparável entre quem vende à caixa e quem vende à unidade. A receita por produto
  não distribui o desconto da venda, porque não há forma justa de o repartir.
- Há **duas bases de contagem**, e não batem certo de propósito. O `relatorio_diario` conta
  **dinheiro que entrou**: vendas pagas na hora mais os recebimentos de fiado, no dia em que
  o dinheiro chegou. O `relatorio_completo` conta **mercadoria que saiu**: todas as vendas
  concluídas, fiado incluído, no dia em que saíram da loja. A diferença entre as duas é o
  fiado por saldar, e vê-se no ecrã de Fiado. O ecrã de Relatórios diz qual é qual em cada
  número que mostra.
- O `relatorio_completo` traz **todos** os produtos, sem limite, mais os cortes por
  categoria, por hora do dia (hora de Maputo) e por quem registou a venda, e o mesmo
  período imediatamente antes para comparar. Tudo numa chamada: o telemóvel da loja nem
  sempre tem rede, e sete pedidos são sete oportunidades de falhar a meio.
- **Partilhar** entrega o PDF à folha de partilha do sistema — WhatsApp, email, o que o
  telemóvel tiver — com um resumo de poucas linhas no corpo, que se lê na lista de conversas
  sem abrir o anexo. Não há botão do WhatsApp: quem sabe que aplicações existem é o
  telemóvel, e um botão só dele deixava de fora quem manda ao contabilista por email. Num
  aparelho que não anexa ficheiros vai só o resumo; no computador, onde não há folha de
  partilha, o resumo é copiado. Cancelar não é erro e não mostra aviso nenhum.
- O **PDF** é gerado no telemóvel, não no servidor. A biblioteca fica fora do pacote
  instalado — são perto de 800 KB que só servem para isto — por isso o primeiro PDF precisa
  de ligação. O separador de milhares da aplicação é um espaço fino (U+202F) que as fontes
  de série do PDF não têm: sem o trocar por um espaço normal, **todos** os valores acima de
  999 saíam em branco (`features/reports/pdfDoRelatorio.ts`).
- O **CSV** tem uma linha por item vendido, separador `;`, decimais com vírgula e BOM UTF-8,
  para abrir direto no Excel em Português. Inclui as vendas canceladas, com o estado na linha.

## Multi-loja

O esquema é multi-loja desde a `V6`: cada tabela de negócio tem `tenant_id`, a numeração
de vendas é por loja e as políticas RLS filtram por loja em todas as consultas.

Quem decide a loja é a base, e não o cliente:

```sql
create function public.current_tenant() returns uuid
    language sql stable security definer set search_path = public, pg_temp
as $$ select tenant_id from public.users where id = auth.uid() and active $$;
```

Isto é melhor do que o que havia antes. Com backend, a loja vinha do token e era pousada
na sessão da base (`set app.tenant_id`) — e quem conseguisse pousar outro valor via outra
loja. Aqui a loja é lida da tabela a partir de `auth.uid()`, que vem do token assinado
pelo Auth: o telemóvel não tem como a declarar.

**O `security definer` é obrigatório, não preferência.** Esta função é usada nas políticas
da própria tabela `users`, e uma consulta a `users` de dentro de uma política de `users`
entra em recursão infinita. Correndo como dona da tabela, a consulta de dentro não passa
pelas políticas e a recursão não acontece. O `search_path` fixo vai com ela: uma função
`security definer` sem ele corre com o `search_path` de quem a chama, e quem puder criar
um esquema à frente do `public` passa a decidir que tabela é que a função lê.

**`active` na condição.** A quem perdeu o acesso a função devolve `null`, e
`tenant_id = null` é falso para todas as linhas. Perder o acesso fecha a porta na consulta
seguinte, sem ser preciso esperar que o token expire.

**Nomes.** O esquema está em inglês; a API e os ecrãs continuam em português. As funções
traduzem nas duas direcções (`forma_para_bd`, `forma_para_api`, `estado_para_api`), e é
isso que permitiu trocar todo o motor sem mexer numa linha do frontend.

**Uma loja nova** precisa de uma linha em `tenants`, uma em `tenant_counters` e um dono em
`users` — ver *Arranque rápido*. Não há ainda registo de lojas pela aplicação: é o passo
que falta para isto ser um SaaS a sério.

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

E **`/exemplo`** é a aplicação inteira com uma loja inventada: os ecrãs todos, com
produtos, vendas, clientes e dívidas, sem sessão e sem servidor. O corte é no `fetch`, por
isso passa-se pela camada que traduz os caminhos em funções do Supabase, pelos hooks e pela
cache tal como na loja a sério — um ecrã novo aparece ali sem se lhe mexer. Serve para
afinar a interface no telemóvel sem entrar na loja de ninguém, e foi assim que se
encontraram as datas que apareciam como travessão em Clientes e em Fiado. Também não entra
na build de produção; `supabase/dados` continua a ser o sítio dos dados a sério.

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
| Por enviar | Todos | O que ficou no dispositivo; enviar agora, tentar outra vez e descartar |

Um produto nunca se apaga — o histórico de vendas depende dele. Desativar tira-o do
balcão e das listagens; o botão **Reativar**, no cartão de um produto desativado, devolve-o
ao balcão com o stock que sempre teve (*Devolver ao catálogo*). Para o ver,
ligue *Mostrar também os desativados* no ecrã de Produtos.
