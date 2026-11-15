# Pôr a loja de pé no Supabase

Passo a passo, pela ordem que importa. No fim, a Big Brother vende pelo Supabase.

Lê o **passo 0** antes de começares. Há uma coisa que convém decidir antes de mexer em
nada.

---

## 0. Antes de começar

**A loja não está a vender por nada neste momento.** O servidor antigo já foi desligado e
o Supabase ainda não existe, por isso há aqui uma janela em que não se registam vendas.
Quanto mais curta, melhor: se a loja estiver aberta, aponta as vendas em papel enquanto
fazes isto, e lança-as depois.

**Os dados estão seguros.** O Postgres da loja continua de pé no Docker, com as 24 vendas
e os 8 produtos. É de lá que o passo 6 os vai buscar. Não desligues esse contentor até
tudo estar a funcionar do outro lado.

**Faz uma cópia da base, agora.** Leva dez segundos e é a única coisa que não se
recupera:

```bash
docker exec bottlestore-postgres pg_dump -U bottlestore -d bottlestore -Fc > backups/antes-do-supabase.dump
```

**Escolhe a região com cuidado.** O Supabase não tem região em África. As candidatas a
partir de Maputo são a `eu-central-1` (Frankfurt) e a `ap-south-1` (Mumbai). Qual delas é
melhor depende de como o teu operador encaminha o tráfego, e isso não se adivinha daqui —
**mede.** Cria um projeto de teste em cada uma, abre-o no telemóvel da loja e vê qual
responde melhor. Depois de criado, um projeto não muda de região, e os dados só vão para o
que escolheres.

Isto é a parte que custa desta mudança, e não é um detalhe de configuração: com o backend
na loja, a caixa registava uma venda na mesma rede do balcão. Agora cada venda faz uma
viagem até à Europa ou à Índia e volta. A fila de operações offline continua a guardar as
vendas quando a rede cai, mas ver stock, entrar e fechar o dia passam a precisar de
internet.

---

## 1. Criar o projeto

Em [supabase.com](https://supabase.com), **New project**. Guarda a password da base de
dados que ele te pede — não é a mesma coisa que as chaves, e só a vês uma vez.

Depois, em *Project Settings → API*, copia:

- a **Project URL**
- a chave **publica**: nos projetos recentes aparece como **publishable** e comeca por
  `sb_publishable_`; nos antigos como **anon public**, um JWT que comeca por `eyJ`. As
  duas servem

A **service_role** key fica onde está. Não a copies para nenhum ficheiro: ela passa por
cima de todas as políticas e de todas as lojas. O Supabase dá-a às Edge Functions
automaticamente, e é o único sítio onde ela é precisa.

---

## 2. Fechar o registo público

*Authentication → Sign In / Providers → Email* e põe **Allow new users to sign up: off**.

Faz isto antes de aplicares as migrações, não depois. Enquanto estiver aberto, qualquer
pessoa com o endereço do projeto cria uma conta nele. Ela não entraria na loja — não teria
linha na tabela `users` — mas é uma porta a menos deixá-la fechada.

---

## 3. Aplicar o esquema

Com a CLI:

```bash
npm install -g supabase
```

```bash
supabase link --project-ref <a-ref-do-teu-projeto>
```

```bash
supabase db push
```

A `ref` do projeto é o que está na URL do painel e na Project URL
(`https://<ref>.supabase.co`).

Isto aplica os oito ficheiros de `supabase/migrations/` por ordem: o esquema, as
políticas, e as funções da caixa, das vendas, do stock e do fiado, dos relatórios, das
leituras e do catálogo.

**Se preferires não instalar a CLI**, cola o conteúdo de cada ficheiro no *SQL Editor* do
painel, **um a um e por esta ordem**:

```
20261114120000_esquema.sql
20261114120100_rls.sql
20261114120200_regras_caixa.sql
20261114120300_regras_venda.sql
20261114120400_regras_stock_fiado.sql
20261114120500_relatorios.sql
20261114120600_leituras.sql
20261114120700_catalogo.sql
```

A ordem não é arbitrária: as funções do catálogo chamam as das leituras, as das leituras
chamam as das vendas, e todas chamam as ajudantes das políticas. Fora de ordem, param com
"function does not exist".

---

## 4. Publicar as Edge Functions

São o único código que corre do lado do servidor, e existem por uma razão só: **criar uma
conta e mudar a password de outra pessoa exigem a chave de serviço** — a chave que passa
por cima de todas as políticas. Essa chave não pode estar no telemóvel de quem está ao
balcão, por isso fica aqui, do lado de dentro.

Sem elas, a aplicação funciona toda — menos o botão **Dar acesso** e o repor passwords.
Ambos dão o erro "A função ainda não está publicada no Supabase".

### Pelo painel, sem instalar nada

No projeto: **Edge Functions → Deploy a new function → Via Editor**.

**4.1.** Nome: `criar-utilizador`. Apaga o exemplo que vem no editor, cola o conteúdo de
[`supabase/functions/criar-utilizador/index.ts`](../supabase/functions/criar-utilizador/index.ts)
e carrega em **Deploy function**.

**4.2.** Outra vez, com o nome `repor-password` e o conteúdo de
[`supabase/functions/repor-password/index.ts`](../supabase/functions/repor-password/index.ts).

Não é preciso configurar segredos nenhuns: o `SUPABASE_URL`, o `SUPABASE_ANON_KEY` e o
`SUPABASE_SERVICE_ROLE_KEY` são postos pelo Supabase em todas as funções do projeto.

O painel não guarda versões do que lá está — mas o código vive neste repositório, que é
onde as versões são para estar. Se precisares de voltar atrás, colas outra vez.

O editor **verifica os tipos antes de publicar**, e quando alguma coisa não lhe agrada não
publica: a lista fica como estava, sem nada a dizer que falhou. Se carregares em *Deploy* e
a função não aparecer, olha para baixo do editor — a razão está lá — ou usa o caminho a
seguir, que não verifica nada.

### Ou pela linha de comandos, que é o caminho que não falha calado

Precisa de uma só coisa tua: um *access token* (*Account → Access Tokens*, no painel). Qual
é o projeto sai do `frontend/.env.local`, que já está preenchido.

No Windows, na janela do PowerShell que abre por omissão:

```powershell
$env:SUPABASE_ACCESS_TOKEN = "o-teu-token"
```

```powershell
.\supabase\publicar-funcoes.ps1
```

No macOS, no Linux, ou numa linha de comandos com `bash`:

```bash
SUPABASE_ACCESS_TOKEN=o-teu-token bash supabase/publicar-funcoes.sh
```

Corre na raiz do repositório. Publica as duas, e diz o que correu mal se correr.

O token fica só nessa linha de comandos — não o escrevas em ficheiro nenhum, e ele não
precisa de passar por mais lado nenhum.

### Confirmar que ficaram de pé

Na aplicação, em **Utilizadores → Dar acesso**. Se a função não estiver publicada, o erro
diz-te isso com todas as letras em vez de um "não foi possível".

---

## 5. A conta do dono

Esta é a única que se cria à mão. Todas as outras passam a ser dadas por ti, na aplicação.

**5.1.** *Authentication → Users → Add user*. Põe o teu email e uma password, e liga
**Auto Confirm User** (senão ficas à espera de um email de confirmação para entrar na tua
própria loja).

**5.2.** Copia o **User UID** que aparece na lista.

**5.3.** No *SQL Editor*, cria a loja e põe-te nela como dono:

```sql
insert into public.tenants (id, name)
values (gen_random_uuid(), 'Big Brother')
returning id;
```

Copia o `id` que isso devolve e usa-o nas duas instruções seguintes:

```sql
insert into public.users (id, tenant_id, name, role, email)
values ('<o-User-UID-do-passo-5.2>', '<o-id-da-loja>', 'Elton', 'owner', 'o-teu@email.mz');

insert into public.tenant_counters (tenant_id, next_sale_number)
values ('<o-id-da-loja>', 1);
```

O `tenant_counters` não é opcional: é dele que saem os números das vendas. Sem a linha, a
primeira venda cria-a sozinha a começar em 1 — e se os teus dados antigos já têm vendas
numeradas até 24, isso dava números repetidos. O passo 6 corrige-o com o valor certo, mas
é melhor não contar com isso.

---

## 6. Passar os dados

**6.1.** Gera o ficheiro a partir da base local:

```bash
./supabase/dados/exportar.sh > supabase/dados/importar.sql
```

**6.2.** Abre o `supabase/dados/importar.sql`. No topo tem isto:

```sql
insert into mapa (antigo, novo) values
    ('5ee0cab2-...', '<PONHA_AQUI_O_ID_DO_AUTH>'),  -- Elton (cashier, sem acesso)
    ('ec43d951-...', '<PONHA_AQUI_O_ID_DO_AUTH>');  -- eltonguambe1006 (owner)
```

No `owner`, põe o User UID do passo 5.2 — é a tua conta.

O outro é o **Elton (cashier, sem acesso)**: uma conta antiga, já desactivada, que assina
movimentos de stock antigos. Nenhum dos dois tem email na base antiga, por isso não há
como os emparelhar automaticamente. Tens duas opções:

- **Guardar a autoria** (recomendado): cria uma conta no Auth para ele, com um email
  qualquer que controles (`elton.antigo@...`), e põe esse UID aqui. A conta entra
  desactivada, por isso ninguém a pode usar, e o histórico mantém quem fez o quê.
- **Perder a autoria**: põe o teu próprio UID. Os movimentos dele passam a aparecer como
  teus. Não perdes nenhum movimento nem nenhuma venda — só o nome de quem os registou.

**6.3.** Cola o ficheiro inteiro no *SQL Editor* e corre.

Corre tudo numa transacção: ou entra inteiro, ou não entra nada. Se algum id ficar por
preencher, para com uma mensagem a dizê-lo em vez de atribuir as tuas vendas a outra
pessoa.

**6.4.** Confere, no *SQL Editor*:

```sql
select (select count(*) from products) as produtos,
       (select count(*) from sales) as vendas,
       (select count(*) from stock_movements) as movimentos,
       (select sum(total) from sales where status = 'completed') as vendido;
```

Tem de dar **8 produtos, 24 vendas, 73 movimentos e 667000.00**. Se der, os dados estão
todos lá — testei esta importação contra a tua base e os números batem ao cêntimo.

---

## 7. Ligar a aplicação

```bash
cd frontend
cp .env.example .env.local
```

Preenche com a Project URL e a anon key do passo 1:

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

```bash
npm install
npm run dev
```

Entra com o email e a password do passo 5.1. Devias ver os teus 8 produtos e o stock
certo.

**Abre a caixa** (ecrã *Caixa* → *Abrir caixa*). Sem ela, o caixa e o gerente entram mas
não conseguem vender — é a regra que escreveste, e agora é imposta no momento da venda e
não na entrada. Tu, como dono, vendes sempre.

**Dá acesso à tua equipa** no ecrã *Utilizadores*, com email, password inicial e papel.

---

## 8. O Postgres local fica

O servidor antigo já está desligado — não há nada a parar.

Mas o Postgres local **não o desligues**. Fica lá com os dados originais, e é a tua rede
de segurança nas primeiras semanas: se algo correr mal do lado do Supabase, é de lá que se
volta a exportar. Os testes do SQL também correm nele:

```bash
./supabase/testes/correr.sh
```

---

## 9. As duas coisas que faltam fazer, e que eu não posso fazer por ti

**Cópias de segurança.** O plano gratuito do Supabase guarda poucos dias de histórico, e o
que lá está agora são as vendas reais da tua loja. Põe um `pg_dump` a correr sozinho, para
fora do Supabase:

```bash
pg_dump "postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres" -Fc > bottlestore-$(date +%F).dump
```

Agendado, e a guardar num sítio que não seja o mesmo disco.

**Testar com a rede da loja, antes de confiar.** Leva o telemóvel do balcão, entra, e
regista uma venda a sério num dia calmo. A latência até à Europa não se mede a partir
daqui — mede-se lá.

---

## Se algo correr mal

**"function public.xxx does not exist"** — faltou uma migração, ou foram aplicadas fora de
ordem. Volta ao passo 3 e aplica-as todas, pela ordem da lista.

**"permission denied for table xxx"** — é um grant a faltar, não uma política. A migração
`20261114120100_rls.sql` é que os dá; confirma que correu.

**Entras e a aplicação aparece vazia, sem erro nenhum.** É quase sempre a tua linha na
tabela `users`: ou não existe, ou tem `active = false`, ou o `tenant_id` não aponta para
nenhuma loja. O RLS não dá erro quando recusa — dá menos linhas. Confirma com:

```sql
select u.name, u.role, u.active, t.name as loja
from public.users u left join public.tenants t on t.id = u.tenant_id;
```

**O caixa entra mas não consegue vender.** A caixa está fechada. É o comportamento certo:
abre-a no ecrã *Caixa*.

**"Esta conta não tem acesso a nenhuma loja"** — a conta existe no Auth mas não tem linha
em `users`. Foi o passo 5.3 que ficou por fazer, ou o UID está trocado.
