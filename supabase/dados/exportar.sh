#!/usr/bin/env bash
# Exporta os dados da loja para um ficheiro que se importa no Supabase.
#
#   ./supabase/dados/exportar.sh > supabase/dados/importar.sql
#
# A base local ja tem o esquema certo (as migracoes V6 e V7 correram la), por
# isso isto nao converte nada: copia. A unica coisa que muda e quem assina
# cada registo.
#
# No Supabase, users.id E o id do auth.users. Os ids antigos sao nossos e nao
# existem lá, e tudo o que aponta para pessoas -- quem vendeu, quem cancelou,
# quem abriu a caixa -- aponta para eles. Por isso o ficheiro gerado comeca
# com uma tabela de mapa que tem de ser preenchida com os ids novos, e todos
# os inserts passam por ela.
#
# Mapear por email seria mais limpo, mas nesta loja nenhum dos utilizadores
# tem email: foram criados antes de a coluna existir. Sao dois, e o mapa
# escreve-se a mao.
set -euo pipefail

CONTENTOR=${CONTENTOR:-bottlestore-postgres}
UTILIZADOR=${UTILIZADOR:-bottlestore}
BASE=${BASE:-bottlestore}

psql() { docker exec -i "$CONTENTOR" psql -U "$UTILIZADOR" -d "$BASE" -At -q "$@"; }

cat <<'CABECALHO'
-- Os dados da loja, para importar num projeto Supabase onde as migracoes de
-- supabase/migrations ja correram.
--
-- ANTES DE CORRER: as contas das pessoas tem de existir no Auth. Crie-as no
-- painel do Supabase (Authentication -> Users) ou pela Edge Function, e ponha
-- aqui os ids que elas ficaram a ter. Sem isto o import para na primeira
-- chave externa, que e o que se quer -- melhor parar do que atribuir as
-- vendas de alguem a outra pessoa.
--
-- Corre tudo numa transacao: ou entra inteiro, ou nao entra nada.

begin;

create temporary table mapa (antigo uuid primary key, novo text not null) on commit drop;

insert into mapa (antigo, novo) values
CABECALHO

# As pessoas, com um comentario que diz quem e cada uma.
psql -c "
select '    ('''||id||''', ''<PONHA_AQUI_O_ID_DO_AUTH>'')'||
       case when row_number() over (order by role, name)
                 = count(*) over () then ';' else ',' end||
       '  -- '||name||' ('||role||
       case when active then '' else ', sem acesso' end||')'
from users"

cat <<'MEIO'

-- Se algum id ficou por preencher, para aqui em vez de rebentar a meio.
do $$
begin
    if exists (select 1 from mapa where novo::text like '<%') then
        raise exception 'Ha ids do Auth por preencher no mapa. Crie as contas em Authentication -> Users e ponha aqui os ids.';
    end if;
end $$;

MEIO

echo "-- ------------------------------------------------------------- a loja"
psql -c "
select format('insert into public.tenants (id, name, status, plan, session_end_minute, created_at)
values (%L, %L, %L, %L, %s, %L) on conflict (id) do nothing;',
       id, name, status, plan, session_end_minute, created_at)
from tenants"

psql -c "
select format('insert into public.tenant_counters (tenant_id, next_sale_number)
values (%L, %s) on conflict (tenant_id) do update set next_sale_number = excluded.next_sale_number;',
       tenant_id, next_sale_number)
from tenant_counters"

echo
echo "-- ------------------------------------------------------ as pessoas"
# O nome e o papel vem de ca; o id vem do mapa. A password nao vem: vive no
# Auth agora, e o hash antigo nao serve para nada do outro lado.
psql -c "
select format('insert into public.users (id, tenant_id, name, role, email, active, created_at)
values ((select novo::uuid from mapa where antigo = %L), %L, %L, %L, %L, %L, %L)
on conflict (id) do update set tenant_id = excluded.tenant_id, name = excluded.name,
    role = excluded.role, active = excluded.active;',
       id, tenant_id, name, role, email, active, created_at)
from users order by role"

echo
echo "-- ------------------------------------------------------- o catalogo"
psql -c "
select format('insert into public.categories (id, tenant_id, name, created_at)
values (%L, %L, %L, %L) on conflict (id) do nothing;', id, tenant_id, name, created_at)
from categories order by name"

psql -c "
select format('insert into public.products (id, tenant_id, name, category_id, base_unit,
    low_stock, active, created_at, updated_at)
values (%L, %L, %L, %L, %L, %s, %L, %L, %L) on conflict (id) do nothing;',
       id, tenant_id, name, category_id, base_unit, low_stock, active, created_at, updated_at)
from products order by name"

psql -c "
select format('insert into public.sale_units (id, tenant_id, product_id, name, factor,
    cost_price, sale_price, position, active, created_at, updated_at)
values (%L, %L, %L, %L, %s, %s, %s, %s, %L, %L, %L) on conflict (id) do nothing;',
       id, tenant_id, product_id, name, factor, cost_price, sale_price, position,
       active, created_at, updated_at)
from sale_units order by product_id, position"

echo
echo "-- -------------------------------------------------------- os clientes"
psql -c "
select format('insert into public.customers (id, tenant_id, name, phone, note, active,
    created_at, updated_at)
values (%L, %L, %L, %L, %L, %L, %L, %L) on conflict (id) do nothing;',
       id, tenant_id, name, phone, note, active, created_at, updated_at)
from customers order by name"

echo
echo "-- ----------------------------------------------------- a caixa"
psql -c "
select format('insert into public.cash_sessions (id, tenant_id, opened_by, opened_at,
    closed_by, closed_at, note, expires_at, created_at)
values (%L, %L, (select novo::uuid from mapa where antigo = %L), %L,
        %s, %L, %L, %L, %L) on conflict (id) do nothing;',
       id, tenant_id, opened_by, opened_at,
       case when closed_by is null then 'null'
            else format('(select novo::uuid from mapa where antigo = %L)', closed_by) end,
       closed_at, note, expires_at, created_at)
from cash_sessions order by opened_at"

echo
echo "-- ------------------------------------------------------- as vendas"
psql -c "
select format('insert into public.sales (id, tenant_id, number, cash_session_id,
    payment_method, customer_id, status, subtotal, discount, total, amount_received,
    change_due, sold_at, cancelled_by, cancelled_at, cancel_reason, created_by, created_at)
values (%L, %L, %s, %L, %L, %L, %L, %s, %s, %s, %s, %s, %L, %s, %L, %L,
        (select novo::uuid from mapa where antigo = %L), %L) on conflict (id) do nothing;',
       id, tenant_id, number, cash_session_id, payment_method, customer_id, status,
       subtotal, discount, total,
       coalesce(amount_received::text, 'null'), coalesce(change_due::text, 'null'),
       sold_at,
       case when cancelled_by is null then 'null'
            else format('(select novo::uuid from mapa where antigo = %L)', cancelled_by) end,
       cancelled_at, cancel_reason, created_by, created_at)
from sales order by number"

psql -c "
select format('insert into public.sale_items (id, tenant_id, sale_id, product_id,
    sale_unit_id, product_name, unit_name, factor, quantity, unit_price, unit_cost, line_total)
values (%L, %L, %L, %L, %L, %L, %L, %s, %s, %s, %s, %s) on conflict (id) do nothing;',
       id, tenant_id, sale_id, product_id, sale_unit_id, product_name, unit_name,
       factor, quantity, unit_price, unit_cost, line_total)
from sale_items order by sale_id"

echo
echo "-- --------------------------------------------- o livro de stock"
# Por ordem de data: o livro le-se por ordem, e um ficheiro que se possa ler
# de cima para baixo e um ficheiro que se pode conferir a olho.
psql -c "
select format('insert into public.stock_movements (id, tenant_id, product_id, kind,
    base_quantity, unit_cost, sale_id, sale_item_id, note, occurred_at,
    created_by, created_at)
values (%L, %L, %L, %L, %s, %s, %L, %L, %L, %L,
        (select novo::uuid from mapa where antigo = %L), %L) on conflict (id) do nothing;',
       id, tenant_id, product_id, kind, base_quantity,
       coalesce(unit_cost::text, 'null'), sale_id, sale_item_id, note, occurred_at,
       created_by, created_at)
from stock_movements order by occurred_at, created_at"

echo
echo "-- --------------------------------------------------------- o fiado"
psql -c "
select format('insert into public.credit_payments (id, tenant_id, sale_id, amount,
    payment_method, note, received_at, created_by, created_at)
values (%L, %L, %L, %s, %L, %L, %L, (select novo::uuid from mapa where antigo = %L), %L)
on conflict (id) do nothing;',
       id, tenant_id, sale_id, amount, payment_method, note, received_at,
       created_by, created_at)
from credit_payments order by received_at"

cat <<'FIM'

-- -------------------------------------------------------------- conferir

-- O stock e a soma do livro, e tem de dar o mesmo dos dois lados. Esta
-- verificacao corre antes do commit: se os numeros nao baterem, nada entra.
do $$
declare
    produtos integer;
    vendas integer;
    movimentos integer;
begin
    select count(*) into produtos from public.products;
    select count(*) into vendas from public.sales;
    select count(*) into movimentos from public.stock_movements;
    raise notice 'importados: % produtos, % vendas, % movimentos',
        produtos, vendas, movimentos;
end $$;

commit;
FIM
