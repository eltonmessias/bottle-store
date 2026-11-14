-- As regras da venda.
--
-- Esta e a parte que o Postgres sozinho nao faz, e que alguem tem de fazer: recusar
-- uma venda que deixa o stock negativo, nao repor stock duas vezes ao
-- cancelar, dar numeros sem os repetir. Sem estes testes, "passou a correr
-- em Supabase" quer dizer so que o SQL compilou.
--
-- Semeia a sua propria loja, com ids proprios: assim nao depende do que os
-- ficheiros anteriores deixaram na base -- e o 11 deixa o caixa promovido.

-- Nota: o stock le-se pela vista current_stock e nao somando
-- stock_movements. Nao e so estilo -- o caixa nao ve stock_movements, e um
-- sum() sobre zero linhas visiveis da NULL, nao zero. Medir pela vista e
-- medir o que a aplicacao ve.

\set ON_ERROR_STOP on

insert into auth.users (id, email) values
    ('cafe0000-0000-0000-0000-000000000001', 'dono@c.mz'),
    ('cafe0000-0000-0000-0000-000000000002', 'caixa@c.mz');

insert into public.tenants (id, name) values
    ('33333333-3333-3333-3333-333333333333', 'Loja C');
insert into public.tenant_counters (tenant_id, next_sale_number) values
    ('33333333-3333-3333-3333-333333333333', 1);

insert into public.users (id, tenant_id, name, role, email) values
    ('cafe0000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'Dono C',  'owner',   'dono@c.mz'),
    ('cafe0000-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333', 'Caixa C', 'cashier', 'caixa@c.mz');

insert into public.customers (id, tenant_id, name) values
    ('cd000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'Dona Rosa');

-- Uma cerveja vendida a unidade e a grade de 24.
insert into public.products (id, tenant_id, name, base_unit, low_stock) values
    ('c0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'Laurentina', 'unidade', 10);
insert into public.sale_units (id, tenant_id, product_id, name, factor, cost_price, sale_price, position) values
    ('c1000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'c0000000-0000-0000-0000-000000000001', 'Unidade', 1,  50, 80, 1),
    ('c1000000-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333', 'c0000000-0000-0000-0000-000000000001', 'Grade',  24, 1100, 1800, 2);

-- 100 unidades de abertura.
insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity, occurred_at, created_by)
values ('c2000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333',
        'c0000000-0000-0000-0000-000000000001', 'opening', 100, now(),
        'cafe0000-0000-0000-0000-000000000001');

create or replace function pg_temp.conferir2(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

-- Espera uma recusa com um codigo de negocio concreto. O codigo importa: e o
-- que o ecra usa para dizer "stock insuficiente" em vez de "erro".
create or replace function pg_temp.recusa_com(nome text, codigo text, instrucao text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception 'FALHOU: % -- passou, e devia ter sido recusada com %', nome, codigo;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    -- O hint so se le assim: fora de um bloco de excecao nao existe.
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from codigo then
        raise exception 'FALHOU: % -- esperava o codigo %, veio % (%)',
            nome, codigo, coalesce(pista, '(nenhum)'), sqlerrm;
    end if;
    raise notice 'ok  % (%)', nome, codigo;
end $$;

set role authenticated;

-- ------------------------------------------------- a caixa barra quem vende
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');

select pg_temp.recusa_com('o caixa nao vende com a caixa fechada', 'CAIXA_FECHADA', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro',
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

-- O dono vende sempre: a caixa nunca o barra.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir2('o dono vende com a caixa fechada',
    (select (public.registar_venda(jsonb_build_object(
        'id', 'd0000000-0000-0000-0000-00000000000f',
        'formaPagamento', 'dinheiro',
        'valorRecebido', 100,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1))))->>'numero')::bigint), 1::bigint);

select pg_temp.conferir2('e o troco esta certo',
    (select change_due from public.sales where id = 'd0000000-0000-0000-0000-00000000000f'), 20::numeric);

-- ------------------------------------------------------- com a caixa aberta
select public.abrir_caixa('Turno da manha');
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');

-- Uma grade (24) mais duas unidades = 26 unidades base.
select pg_temp.conferir2('o caixa vende com a caixa aberta',
    (select (public.registar_venda(jsonb_build_object(
        'id', 'd0000000-0000-0000-0000-000000000001',
        'formaPagamento', 'dinheiro',
        'valorRecebido', 2000,
        'itens', jsonb_build_array(
            jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                               'nivelId', 'c1000000-0000-0000-0000-000000000002', 'quantidade', 1),
            jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                               'nivelId', 'c1000000-0000-0000-0000-000000000001', 'quantidade', 2))
        ))->>'total')::numeric), 1960::numeric);

-- 100 - 1 (a do dono) - 26 = 73
select pg_temp.conferir2('o stock desceu pelo livro',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 73::numeric);

-- Contar vendas e com o dono. O caixa nao ve sales -- e contar como ele daria
-- zero sem erro nenhum, que e a maneira mais facil de escrever um teste que
-- parece passar e nao esta a medir nada.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir2('os numeros nao se repetem',
    (select count(distinct number)::int from public.sales
     where tenant_id = '33333333-3333-3333-3333-333333333333'), 2);
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');

-- ------------------------------------------------------------- idempotencia
-- Reenviar a mesma venda e o que o telemovel faz quando a rede volta.
select public.registar_venda(jsonb_build_object(
    'id', 'd0000000-0000-0000-0000-000000000001',
    'formaPagamento', 'dinheiro',
    'valorRecebido', 2000,
    'itens', jsonb_build_array(
        jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                           'nivelId', 'c1000000-0000-0000-0000-000000000002', 'quantidade', 1),
        jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                           'nivelId', 'c1000000-0000-0000-0000-000000000001', 'quantidade', 2))));

select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir2('reenviar nao cria outra venda',
    (select count(*)::int from public.sales
     where tenant_id = '33333333-3333-3333-3333-333333333333'), 2);
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.conferir2('reenviar nao tira stock outra vez',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 73::numeric);

-- ------------------------------------------------------------ o que se recusa

-- Tres grades sao 72, e so ha 73 -- cabe. Quatro sao 96, e nao cabem.
select pg_temp.recusa_com('nao se vende o que nao ha', 'STOCK_INSUFICIENTE', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'valorRecebido', 99999,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000002',
            'quantidade', 4)))) $i$);

-- Duas linhas que cabem sozinhas mas nao cabem juntas: 2 grades (48) + 2
-- grades (48) = 96. Se o stock fosse validado linha a linha, isto passava.
select pg_temp.recusa_com('as linhas do mesmo produto somam-se', 'STOCK_INSUFICIENTE', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'valorRecebido', 99999,
        'itens', jsonb_build_array(
            jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                               'nivelId', 'c1000000-0000-0000-0000-000000000002', 'quantidade', 2),
            jsonb_build_object('produtoId', 'c0000000-0000-0000-0000-000000000001',
                               'nivelId', 'c1000000-0000-0000-0000-000000000002', 'quantidade', 2)))) $i$);

select pg_temp.conferir2('e uma venda recusada nao deixa rasto',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 73::numeric);

-- A linha da venda e inserida ANTES de o stock ser validado, porque os itens
-- precisam do sale_id. Uma recusa tem portanto de desfazer a venda, os itens
-- e o numero que ja foram gravados. Desfaz: a chamada RPC e uma instrucao, e
-- uma excecao dentro dela leva tudo atras. Isto confirma-o, em vez de o
-- supor -- uma venda meia-gravada seria um buraco no livro.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir2('nem venda orfa',
    (select count(*)::int from public.sales
     where tenant_id = '33333333-3333-3333-3333-333333333333'), 2);
select pg_temp.conferir2('nem itens orfaos',
    (select count(*)::int from public.sale_items
     where tenant_id = '33333333-3333-3333-3333-333333333333'
       and sale_id not in (select id from public.sales)), 0);
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');

select pg_temp.recusa_com('fiar sem cliente nao e divida de ninguem', 'FIADO_SEM_CLIENTE', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'fiado',
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

select pg_temp.recusa_com('o troco nao sai do bolso da loja', 'VALOR_RECEBIDO_INSUFICIENTE', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'valorRecebido', 10,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

select pg_temp.recusa_com('o desconto nao passa o total', 'DESCONTO_INVALIDO', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'desconto', 500, 'valorRecebido', 0,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

select pg_temp.recusa_com('o caixa nao cancela vendas', 'SEM_PERMISSAO', $i$
    select public.cancelar_venda('d0000000-0000-0000-0000-000000000001') $i$);

-- --------------------------------------------------------------- cancelar
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

select pg_temp.conferir2('cancelar marca a venda',
    (select public.cancelar_venda('d0000000-0000-0000-0000-000000000001', 'Cliente desistiu')->>'estado'),
    'cancelada');

-- 73 + 26 devolvidas = 99 (a venda do dono, de 1, continua de pe)
select pg_temp.conferir2('cancelar repoe exatamente o que saiu',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 99::numeric);

select public.cancelar_venda('d0000000-0000-0000-0000-000000000001');
select pg_temp.conferir2('cancelar duas vezes nao repoe duas vezes',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 99::numeric);

-- ------------------------------------------------------- fiado, com cliente
-- O numero desta venda e a prova de que nenhuma das recusas acima gastou um:
-- houve duas vendas boas, logo esta e a 3. Se uma recusa tivesse ficado com o
-- numero, esta seria a 8 e havia buracos no livro -- que num livro de vendas
-- e exatamente o que ninguem quer ter de explicar.
select pg_temp.conferir2('as recusas nao gastam numeros',
    (select (public.registar_venda(jsonb_build_object(
        'formaPagamento', 'fiado',
        'clienteId', 'cd000000-0000-0000-0000-000000000001',
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 5))))->>'numero')::bigint), 3::bigint);

-- ---------------------------------------------- a numeracao e de cada loja
select pg_temp.conferir2('cada loja tem a sua numeracao',
    (select count(*)::int from public.sales s
     where s.tenant_id = '33333333-3333-3333-3333-333333333333' and s.number = 1), 1);

reset role;
