-- Quem pode ver e mexer em que, imposto pelo Postgres.
--
-- No backend Java isto vivia em @PreAuthorize ao lado de cada operacao: o
-- Spring olhava para o papel antes de deixar entrar no metodo. Sem backend,
-- o telemovel fala com o Postgres directamente, e um @PreAuthorize no
-- frontend nao vale nada -- quem sabe o endereco e a chave anonima faz o
-- pedido a mao. A regra tem de estar onde os dados estao.
--
-- A matriz e a mesma que o Java impunha, tirada das anotacoes uma a uma:
--
--                            dono  gerente  caixa
--   produtos, precos (ler)     x       x       x
--   produtos (mexer)           x       x
--   clientes (ler)             x       x       x
--   clientes (mexer)           x       x
--   categorias                 x       x
--   vender                     x       x       x
--   ver e cancelar vendas      x       x
--   stock e movimentos         x       x
--   fiado: dividas todas       x       x
--   fiado: de um cliente       x       x       x
--   relatorios                 x
--   utilizadores               x
--   sessao de caixa            x
--
-- Duas coisas a reparar nesta tabela, porque nao sao obvias:
--
--   O caixa vende mas nao ve vendas. Nem as suas. No Java era @PostMapping
--   aberto ao caixa e @GetMapping fechado, e mantem-se: ele registra e
--   segue, nao folheia o dia.
--
--   O caixa ve o stock mas nao os movimentos. O stock chega-lhe no produto
--   (era o stockAtual do ProdutoResposta); o livro que o explica, nao. Por
--   isso a vista current_stock e security definer e filtra a loja por
--   dentro, em vez de depender da politica de quem pergunta.

-- ------------------------------------------------------------- quem pergunta

-- A loja de quem esta a falar.
--
-- SECURITY DEFINER e obrigatorio, nao preferencia: esta funcao e usada nas
-- politicas da propria tabela users, e uma consulta a users de dentro de uma
-- politica de users entra em recursao infinita. Correndo como dona da tabela,
-- a consulta de dentro nao passa pelas politicas e a recursao nao acontece.
--
-- O search_path fixo vai com ela. Uma funcao SECURITY DEFINER sem search_path
-- fixo corre com o do caller, e quem puder criar um esquema seu a frente do
-- public passa a decidir que tabela e que esta funcao le.
--
-- active na condicao: a quem perdeu o acesso a funcao devolve null, e
-- tenant_id = null e falso para todas as linhas. Perder o acesso fecha a
-- porta na consulta seguinte, sem ser preciso expirar o token.
create or replace function public.current_tenant()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select tenant_id from public.users where id = auth.uid() and active
$$;

-- O papel de quem esta a falar: owner, manager, cashier, ou null.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select role from public.users where id = auth.uid() and active
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() = 'owner' $$;

-- Dono ou gerente: e o corte que aparece mais vezes na matriz.
create or replace function public.is_manager()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() in ('owner', 'manager') $$;

-- Qualquer pessoa com acesso a esta loja.
create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() in ('owner', 'manager', 'cashier') $$;

-- A loja esta a funcionar? Uma loja suspensa nao le nem escreve nada.
create or replace function public.tenant_is_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1 from public.tenants
        where id = public.current_tenant() and status in ('active', 'trial')
    )
$$;

-- ------------------------------------------------------- fora com as antigas

-- As politicas que vieram das migracoes do Java eram uma por tabela, so com
-- USING. USING nao e verificado num INSERT: com o Hibernate a por o tenant_id
-- isso nunca se notou, porque nenhum cliente escrevia directamente. Agora o
-- telemovel escreve, e uma politica so com USING deixa-o inserir uma linha com
-- o tenant_id de outra loja. Sao substituidas por politicas por comando.
do $$
declare t text;
begin
    foreach t in array array[
        'tenants', 'users', 'categories', 'products', 'sale_units', 'customers',
        'sales', 'sale_items', 'stock_movements', 'credit_payments',
        'cash_sessions', 'stock_balances', 'audit_log', 'tenant_counters'
    ]
    loop
        execute format('drop policy if exists tenant_isolation on public.%I', t);
        execute format('alter table public.%I enable row level security', t);
    end loop;
end $$;

-- ---------------------------------------------------------------- a propria loja

-- Toda a gente le a sua loja: o ecra precisa do nome e da hora de fecho.
create policy loja_ler on public.tenants
    for select using (id = public.current_tenant() and public.is_staff());

-- Mudar a hora de fecho e do dono.
create policy loja_mudar on public.tenants
    for update using (id = public.current_tenant() and public.is_owner())
    with check (id = public.current_tenant() and public.is_owner());

-- ------------------------------------------------------------------ utilizadores

-- Cada um ve-se a si. E o /me, e vale mesmo a quem nao e dono.
create policy utilizador_ve_se on public.users
    for select using (id = auth.uid());

-- O dono ve a equipa toda.
create policy utilizadores_ler on public.users
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- Mudar papel, retirar e devolver acesso: do dono.
--
-- Criar nao esta aqui. Um utilizador novo nasce no auth.users, e isso so a
-- chave de servico pode fazer -- numa Edge Function, nunca no telemovel. A
-- linha desta tabela nasce com ele, pelo gatilho.
create policy utilizadores_mudar on public.users
    for update using (tenant_id = public.current_tenant() and public.is_owner())
    with check (tenant_id = public.current_tenant() and public.is_owner());

-- --------------------------------------------------------------------- catalogo

create policy categorias_ler on public.categories
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy categorias_criar on public.categories
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

-- O caixa le produtos e precos: e o que ele tem no balcao. O stock vem-lhe
-- pela vista current_stock, que o traz somado e sem o historico.
create policy produtos_ler on public.products
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy produtos_criar on public.products
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy produtos_mudar on public.products
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

create policy unidades_ler on public.sale_units
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy unidades_criar on public.sale_units
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy unidades_mudar on public.sale_units
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

-- Apagar um produto e desativa-lo (active = false). Nao ha DELETE em lado
-- nenhum do catalogo: um produto apagado levava com ele as vendas que o
-- citam, e o historico da loja nao se apaga para arrumar uma lista.

-- --------------------------------------------------------------------- clientes

create policy clientes_ler on public.customers
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy clientes_criar on public.customers
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy clientes_mudar on public.customers
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

-- ----------------------------------------------------------------------- vendas

-- Ler vendas e do dono e do gerente. O caixa vende e segue.
create policy vendas_ler on public.sales
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy itens_ler on public.sale_items
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- Nao ha politica de INSERT, de UPDATE nem de DELETE em sales, sale_items,
-- stock_movements, credit_payments, cash_sessions nem tenant_counters, e isso
-- e deliberado: sem politica, o Postgres recusa. Estas tabelas sao factos, e
-- um facto nao se escreve a mao a partir de um telemovel -- escreve-se pelas
-- funcoes que impoem as regras (registar_venda, cancelar_venda, mover_stock,
-- receber_pagamento, abrir_caixa...), que correm como donas e validam o
-- stock, a caixa e a numeracao antes de gravar.
--
-- E isto que impede o que o Java impedia por ter o SQL todo do lado de dentro:
-- ninguem insere uma venda sem o movimento de stock que lhe pertence.

-- ------------------------------------------------------------------------ stock

create policy movimentos_ler on public.stock_movements
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy saldos_ler on public.stock_balances
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- ------------------------------------------------------------------------ fiado

-- As dividas todas sao do dono e do gerente. O caixa ve a de um cliente de
-- cada vez, e por uma funcao -- nao por esta tabela.
create policy pagamentos_ler on public.credit_payments
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- -------------------------------------------------------------- sessao de caixa

-- O historico da caixa e do dono, como no Java.
create policy caixa_ler on public.cash_sessions
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- ---------------------------------------------------------------------- auditoria

create policy auditoria_ler on public.audit_log
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- O contador de vendas nao se le nem se escreve de fora: so a funcao que
-- atribui numeros lhe toca. Fica com RLS ligado e sem politica nenhuma.

-- ------------------------------------------------- as duas vistas, outra vez

-- As duas vistas vieram do esquema do Java com security_invoker='on', porque
-- la o backend ja tinha decidido quem podia perguntar antes de chegar ao SQL.
-- Aqui nao: com invoker, a vista corre com as politicas de quem pergunta, e o
-- caixa -- que nao ve stock_movements -- receberia zero em todos os produtos.
-- Zero nao e um erro visivel: e uma loja que parece vazia.
--
-- Passam a correr como suas donas, com a loja filtrada por dentro. A vista
-- deixa de depender da politica de quem pergunta e passa a impor a sua.

create or replace view public.current_stock
    with (security_invoker = 'off') as
select p.tenant_id,
       p.id as product_id,
       coalesce(sum(m.base_quantity), 0::numeric) as quantity
  from public.products p
  left join public.stock_movements m on m.product_id = p.id
 where p.tenant_id = public.current_tenant()
   and public.is_staff()
 group by p.tenant_id, p.id;

-- A caixa aberta e a unica coisa da caixa que o caixa precisa de saber: se
-- pode vender. O historico continua a ser so do dono, pela tabela.
create or replace view public.open_cash_session
    with (security_invoker = 'off') as
select id, tenant_id, opened_by, opened_at, closed_by, closed_at, note,
       created_at, expires_at
  from public.cash_sessions
 where tenant_id = public.current_tenant()
   and public.is_staff()
   and closed_at is null
   and expires_at > now();

-- ------------------------------------------------------------------- os grants

-- As politicas dizem quais linhas; os grants dizem se a tabela se ve. Faltar
-- um grant da "permission denied for table", que nao se parece nada com uma
-- politica a recusar, e manda-se depurar a politica errada durante uma hora.
--
-- O papel authenticated e o de quem entrou; o anon e de quem nao entrou.
-- Nesta aplicacao nada e publico: o anon nao leva nada. Uma loja nao tem
-- pagina aberta ao publico, tem pessoal.

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;

grant select on public.tenants, public.users, public.categories,
               public.products, public.sale_units, public.customers,
               public.sales, public.sale_items, public.stock_movements,
               public.stock_balances, public.credit_payments,
               public.cash_sessions, public.audit_log
    to authenticated;

grant select on public.current_stock, public.open_cash_session to authenticated;

grant insert on public.categories, public.products, public.sale_units,
                public.customers
    to authenticated;

grant update on public.tenants, public.users, public.products,
                public.sale_units, public.customers
    to authenticated;

-- O tenant_counters nao aparece em nenhum destes: nem grant, nem politica.
-- Duas fechaduras na mesma porta, e de proposito -- quem conseguisse avancar
-- o contador a mao reciclava numeros de venda, e duas vendas com o mesmo
-- numero sao uma loja sem livro.

-- Ninguem apaga nada por aqui. Desativa-se (active = false) e os factos
-- ficam. Nao ha um unico grant de DELETE nesta aplicacao.
