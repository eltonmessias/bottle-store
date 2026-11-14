-- Duas lojas, tres papeis em cada, e o que cada um ve.
--
-- Corre como authenticated, nao como dono da base: ao dono da tabela o RLS
-- nao se aplica, e um teste feito com ele passa sempre -- inclusive com as
-- politicas todas apagadas. Foi o erro que este ficheiro existe para evitar.

\set ON_ERROR_STOP on
\timing off

-- -------------------------------------------------------------------- semear

-- Como dono da base, para o RLS nao atrapalhar a montagem do cenario.
insert into auth.users (id, email) values
    ('a0000000-0000-0000-0000-000000000001', 'maria@a.mz'),
    ('a0000000-0000-0000-0000-000000000002', 'gerente@a.mz'),
    ('a0000000-0000-0000-0000-000000000003', 'caixa@a.mz'),
    ('b0000000-0000-0000-0000-000000000001', 'alberto@b.mz');

insert into public.tenants (id, name) values
    ('11111111-1111-1111-1111-111111111111', 'Loja A'),
    ('22222222-2222-2222-2222-222222222222', 'Loja B');

insert into public.tenant_counters (tenant_id, next_sale_number) values
    ('11111111-1111-1111-1111-111111111111', 1),
    ('22222222-2222-2222-2222-222222222222', 1);

insert into public.users (id, tenant_id, name, role, email) values
    ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Maria',   'owner',    'maria@a.mz'),
    ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Gerente', 'manager',  'gerente@a.mz'),
    ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Caixa',   'cashier',  'caixa@a.mz'),
    ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Alberto', 'owner',    'alberto@b.mz');

insert into public.products (id, tenant_id, name, base_unit, low_stock) values
    ('cc000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'Cerveja A', 'unidade', 10),
    ('cc000000-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-222222222222', 'Cerveja B', 'unidade', 10);

-- Stock de abertura, pelo livro: 50 unidades na loja A.
insert into public.stock_movements
    (id, tenant_id, product_id, kind, base_quantity, occurred_at, created_by)
values
    ('ee000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'cc000000-0000-0000-0000-00000000000a', 'opening', 50, now(), 'a0000000-0000-0000-0000-000000000001');

-- Uma venda da loja A, para o caixa nao a poder ver.
insert into public.sales (id, tenant_id, number, payment_method, subtotal, total, sold_at, created_by)
values ('dd000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 1, 'cash', 100, 100, now(), 'a0000000-0000-0000-0000-000000000001');

-- ------------------------------------------------------------------ afirmar

create or replace function pg_temp.conferir(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

set role authenticated;

-- ---- Maria, dona da loja A
select auth.entrar_como('a0000000-0000-0000-0000-000000000001');
select pg_temp.conferir('a dona ve a sua loja',           (select count(*)::int from public.tenants), 1);
select pg_temp.conferir('a dona ve o seu produto',        (select count(*)::int from public.products), 1);
select pg_temp.conferir('a dona ve a equipa toda',        (select count(*)::int from public.users), 3);
select pg_temp.conferir('a dona ve a venda',              (select count(*)::int from public.sales), 1);
select pg_temp.conferir('a dona ve o stock, somado',      (select quantity from public.current_stock), 50::numeric);
select pg_temp.conferir('a dona ve o livro de movimentos',(select count(*)::int from public.stock_movements), 1);

-- ---- o gerente da loja A
select auth.entrar_como('a0000000-0000-0000-0000-000000000002');
select pg_temp.conferir('o gerente ve a venda',           (select count(*)::int from public.sales), 1);
select pg_temp.conferir('o gerente nao ve a equipa',      (select count(*)::int from public.users), 1);
select pg_temp.conferir('o gerente nao ve a caixa',       (select count(*)::int from public.cash_sessions), 0);

-- ---- o caixa da loja A
select auth.entrar_como('a0000000-0000-0000-0000-000000000003');
select pg_temp.conferir('o caixa ve o produto',           (select count(*)::int from public.products), 1);
select pg_temp.conferir('o caixa ve o stock real',        (select quantity from public.current_stock), 50::numeric);
select pg_temp.conferir('o caixa NAO ve movimentos',      (select count(*)::int from public.stock_movements), 0);
select pg_temp.conferir('o caixa NAO ve vendas',          (select count(*)::int from public.sales), 0);
select pg_temp.conferir('o caixa NAO ve categorias',      (select count(*)::int from public.categories), 0);
select pg_temp.conferir('o caixa ve-se a si',             (select count(*)::int from public.users), 1);

-- ---- Alberto, dono da loja B: nada da loja A
select auth.entrar_como('b0000000-0000-0000-0000-000000000001');
select pg_temp.conferir('a loja B nao ve produtos da A',  (select count(*)::int from public.products where name = 'Cerveja A'), 0);
select pg_temp.conferir('a loja B ve o seu',              (select count(*)::int from public.products), 1);
select pg_temp.conferir('a loja B nao ve vendas da A',    (select count(*)::int from public.sales), 0);
select pg_temp.conferir('a loja B nao ve a equipa da A',  (select count(*)::int from public.users where tenant_id = '11111111-1111-1111-1111-111111111111'), 0);
select pg_temp.conferir('a loja B nao ve a loja A',       (select count(*)::int from public.tenants where name = 'Loja A'), 0);

reset role;
