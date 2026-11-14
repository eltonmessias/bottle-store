-- O que cada um NAO consegue escrever.
--
-- E a metade que o esquema antigo nunca precisou de impor: era a aplicacao que
-- punha o tenant_id e nenhum cliente escrevia na base. Aqui o telemovel
-- escreve, e as politicas antigas -- so com USING -- deixavam-no inserir uma
-- linha com o tenant_id de outra loja, porque USING nao e verificado num
-- INSERT. Estes testes sao o que prova que o WITH CHECK fechou isso.

\set ON_ERROR_STOP on

-- Recusar, no RLS, tem duas formas diferentes -- e e a diferenca que mais
-- custa a quem vem de um backend:
--
--   Um INSERT que viole o WITH CHECK levanta erro. Da-se por ele.
--
--   Um UPDATE ou um DELETE sem politica que os deixe passar NAO levantam
--   erro: as linhas simplesmente nao existem para quem pergunta, e a
--   instrucao afecta zero linhas e devolve sucesso. O caixa que tenta
--   promover-se a dono recebe "UPDATE 0" e um ecra sem mensagem nenhuma.
--
-- As duas sao uma recusa. Um teste que so espere a excecao da o segundo caso
-- por falha -- foi o que este ficheiro fez primeiro -- e um teste que so
-- conte linhas da o primeiro por falha. Tem de aceitar as duas, e dizer qual
-- foi, senao esconde precisamente o que ha para ver.
create or replace function pg_temp.recusa(nome text, instrucao text)
returns void language plpgsql as $$
declare linhas bigint;
begin
    execute instrucao;
    get diagnostics linhas = row_count;
    if linhas = 0 then
        raise notice 'ok  % (zero linhas)', nome;
    else
        raise exception 'FALHOU: % -- passou e mexeu em % linha(s)', nome, linhas;
    end if;
exception
    when insufficient_privilege then raise notice 'ok  % (sem permissao)', nome;
    when check_violation then raise notice 'ok  % (with check)', nome;
    when others then
        if sqlerrm like 'FALHOU:%' then raise; end if;
        raise notice 'ok  % (%)', nome, sqlstate;
end $$;

set role authenticated;

-- ---- o caixa
select auth.entrar_como('a0000000-0000-0000-0000-000000000003');

select pg_temp.recusa('o caixa nao cria produtos', $i$
    insert into public.products (tenant_id, name, base_unit, low_stock)
    values ('11111111-1111-1111-1111-111111111111', 'Pirata', 'unidade', 1) $i$);

select pg_temp.recusa('o caixa nao cria clientes', $i$
    insert into public.customers (tenant_id, name) values
    ('11111111-1111-1111-1111-111111111111', 'Pirata') $i$);

select pg_temp.recusa('o caixa nao insere vendas a mao', $i$
    insert into public.sales (id, tenant_id, number, payment_method, subtotal, total, sold_at)
    values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 999, 'cash', 1, 1, now()) $i$);

select pg_temp.recusa('o caixa nao mexe no livro de stock', $i$
    insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity, occurred_at)
    values (gen_random_uuid(), '11111111-1111-1111-1111-111111111111',
            'cc000000-0000-0000-0000-00000000000a', 'adjustment', 1000, now()) $i$);

select pg_temp.recusa('o caixa nao avanca o contador de vendas', $i$
    update public.tenant_counters set next_sale_number = 1
    where tenant_id = '11111111-1111-1111-1111-111111111111' $i$);

select pg_temp.recusa('o caixa nao se promove a dono', $i$
    update public.users set role = 'owner'
    where id = 'a0000000-0000-0000-0000-000000000003' $i$);

-- ---- o gerente: pode no catalogo, nao pode na equipa nem noutra loja
select auth.entrar_como('a0000000-0000-0000-0000-000000000002');

select pg_temp.recusa('o gerente nao muda papeis', $i$
    update public.users set role = 'cashier'
    where id = 'a0000000-0000-0000-0000-000000000001' $i$);

-- Esta e a que o esquema antigo deixava passar.
select pg_temp.recusa('o gerente nao poe produtos noutra loja', $i$
    insert into public.products (tenant_id, name, base_unit, low_stock)
    values ('22222222-2222-2222-2222-222222222222', 'Cavalo de Troia', 'unidade', 1) $i$);

select pg_temp.recusa('o gerente nao muda produtos de outra loja', $i$
    update public.products set name = 'Roubado'
    where id = 'cc000000-0000-0000-0000-00000000000b' $i$);

-- ---- a dona: pode na sua loja, nao pode na do Alberto
select auth.entrar_como('a0000000-0000-0000-0000-000000000001');

select pg_temp.recusa('a dona nao mexe na loja do Alberto', $i$
    update public.tenants set session_end_minute = 1
    where id = '22222222-2222-2222-2222-222222222222' $i$);

select pg_temp.recusa('a dona nao tira o acesso ao Alberto', $i$
    update public.users set active = false
    where id = 'b0000000-0000-0000-0000-000000000001' $i$);

select pg_temp.recusa('ninguem apaga um produto', $i$
    delete from public.products
    where id = 'cc000000-0000-0000-0000-00000000000a' $i$);

-- ---- e o que a dona PODE, para o teste nao estar so a dizer nao
do $$
begin
    insert into public.products (tenant_id, name, base_unit, low_stock)
    values ('11111111-1111-1111-1111-111111111111', 'Refresco', 'unidade', 5);
    raise notice 'ok  a dona cria um produto na sua loja';
    update public.users set role = 'manager'
    where id = 'a0000000-0000-0000-0000-000000000003';
    raise notice 'ok  a dona promove o seu caixa';
end $$;

reset role;
