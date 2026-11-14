-- O que o anon consegue fazer. A resposta tem de ser: nada.
--
-- O anon e o papel de quem tem a chave publica e mais nada. Essa chave vai
-- dentro do pacote que o telemovel descarrega, por isso qualquer pessoa a
-- tem -- e pode falar com o PostgREST a mao, sem passar pela aplicacao.
--
-- Este ficheiro existe porque isto esteve mal. Em Postgres, criar uma funcao
-- concede EXECUTE a PUBLIC por omissao, e o revoke que havia corria antes de
-- as funcoes de negocio existirem. Resultado: com a chave publica e um id de
-- venda, o por_receber devolvia a divida e o venda_em_json devolvia os itens
-- da venda com o unit_cost -- os precos de compra da loja.
--
-- Nenhum teste apanhava isso, porque todos corriam como authenticated. Um
-- conjunto de testes que so prova o caminho certo nao prova seguranca
-- nenhuma.

\set ON_ERROR_STOP on

create or replace function pg_temp.anon_recusado(nome text, instrucao text)
returns void language plpgsql as $$
declare linhas bigint;
begin
    execute instrucao;
    get diagnostics linhas = row_count;
    if linhas = 0 then
        raise notice 'ok  % (zero linhas)', nome;
    else
        raise exception 'FALHOU: % -- o anon passou e trouxe % linha(s)', nome, linhas;
    end if;
exception
    when insufficient_privilege then raise notice 'ok  % (sem permissao)', nome;
    when others then
        if sqlerrm like 'FALHOU:%' then raise; end if;
        raise notice 'ok  % (%)', nome, sqlstate;
end $$;

set role anon;

-- ------------------------------------------------------------- as tabelas
select pg_temp.anon_recusado('o anon nao le produtos',
    $i$ select * from public.products $i$);
select pg_temp.anon_recusado('o anon nao le vendas',
    $i$ select * from public.sales $i$);
select pg_temp.anon_recusado('o anon nao le os itens das vendas',
    $i$ select * from public.sale_items $i$);
select pg_temp.anon_recusado('o anon nao le o livro de stock',
    $i$ select * from public.stock_movements $i$);
select pg_temp.anon_recusado('o anon nao le clientes',
    $i$ select * from public.customers $i$);
select pg_temp.anon_recusado('o anon nao le utilizadores',
    $i$ select * from public.users $i$);
select pg_temp.anon_recusado('o anon nao le as lojas',
    $i$ select * from public.tenants $i$);
select pg_temp.anon_recusado('o anon nao le pagamentos',
    $i$ select * from public.credit_payments $i$);
select pg_temp.anon_recusado('o anon nao le a caixa',
    $i$ select * from public.cash_sessions $i$);
select pg_temp.anon_recusado('o anon nao le o contador de vendas',
    $i$ select * from public.tenant_counters $i$);

-- ------------------------------------------------------------- as vistas
select pg_temp.anon_recusado('o anon nao le o stock atual',
    $i$ select * from public.current_stock $i$);
select pg_temp.anon_recusado('o anon nao ve se a caixa esta aberta',
    $i$ select * from public.open_cash_session $i$);

-- --------------------------------------------------- as funcoes internas
-- Estas duas sao as que vazavam. A primeira dava a divida de qualquer venda;
-- a segunda, com uma linha forjada a mao, dava os itens e o unit_cost.
select pg_temp.anon_recusado('o anon nao chama o por_receber',
    $i$ select public.por_receber('d0000000-0000-0000-0000-00000000000f') $i$);
select pg_temp.anon_recusado('o anon nao chama o venda_em_json',
    $i$ select public.venda_em_json(row(
        'd0000000-0000-0000-0000-00000000000f'::uuid, 0,0,'cash',0,0,'completed',
        null, now(), null, '33333333-3333-3333-3333-333333333333'::uuid,
        1, 0, null, null, null, null, now())::public.sales) $i$);
select pg_temp.anon_recusado('o anon nao chama o movimento_em_json',
    $i$ select public.movimento_em_json(m) from public.stock_movements m limit 1 $i$);
select pg_temp.anon_recusado('o anon nao consome numeros de venda',
    $i$ select public.proximo_numero_de_venda() $i$);
select pg_temp.anon_recusado('o anon nao ve a caixa aberta',
    $i$ select public.caixa_aberta() $i$);

-- ---------------------------------------------------- as funcoes da app
select pg_temp.anon_recusado('o anon nao lista produtos',
    $i$ select public.listar_produtos() $i$);
select pg_temp.anon_recusado('o anon nao tira relatorios',
    $i$ select public.relatorio_diario(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);
select pg_temp.anon_recusado('o anon nao vende',
    $i$ select public.registar_venda('{"formaPagamento":"dinheiro","itens":[]}'::jsonb) $i$);
select pg_temp.anon_recusado('o anon nao abre a caixa',
    $i$ select public.abrir_caixa() $i$);
select pg_temp.anon_recusado('o anon nao exporta o CSV',
    $i$ select public.vendas_em_csv(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);

-- ------------------------------------------------------------- a escrita
select pg_temp.anon_recusado('o anon nao cria produtos',
    $i$ insert into public.products (tenant_id, name, base_unit, low_stock)
        values ('33333333-3333-3333-3333-333333333333', 'Pirata', 'unidade', 1) $i$);
select pg_temp.anon_recusado('o anon nao cria lojas',
    $i$ insert into public.tenants (name) values ('Loja Pirata') $i$);
select pg_temp.anon_recusado('o anon nao se da acesso',
    $i$ insert into public.users (id, tenant_id, name, role)
        values (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'Pirata', 'owner') $i$);

reset role;

-- ----------------------------------------- e o authenticated continua a poder
-- Sem isto, este ficheiro passava com o EXECUTE tirado a todos -- incluindo a
-- quem precisa dele. Fechar a porta a todos nao e seguranca, e uma avaria.
set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

do $$
begin
    if (public.listar_produtos()->>'total')::int < 1 then
        raise exception 'FALHOU: o dono deixou de conseguir listar produtos';
    end if;
    raise notice 'ok  o dono continua a listar produtos';

    if public.eu()->>'papel' is distinct from 'dono' then
        raise exception 'FALHOU: o dono deixou de se conseguir identificar';
    end if;
    raise notice 'ok  o dono continua a identificar-se';

    if jsonb_array_length(public.relatorio_diario(
            public.hoje_na_loja() - 1, public.hoje_na_loja())->'dias') is null then
        raise exception 'FALHOU: o dono deixou de conseguir tirar relatorios';
    end if;
    raise notice 'ok  o dono continua a tirar relatorios';
end $$;

reset role;
