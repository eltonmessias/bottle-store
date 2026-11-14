-- Filtrar por dia, com o fuso da loja.
--
-- Este ficheiro existe porque faltava, e a falta era visivel na aplicacao: o
-- ecra de Vendas abre em hoje-a-hoje e nao mostrava venda nenhuma. As funcoes
-- recebiam timestamptz e faziam "sold_at < ate"; com os dois dias iguais,
-- isso e ">= meia-noite e < meia-noite", um intervalo vazio.
--
-- Nenhum dos 204 testes anteriores o apanhou porque todos passavam
-- intervalos largos -- now() - 30 dias ate now() + 1 dia. Um intervalo largo
-- nunca e vazio, e e por isso que nunca falhou. O caso que a loja usa todos
-- os dias era o unico que ninguem tinha escrito.
--
-- A segunda metade e o fuso. Maputo e UTC+2: uma venda as 00:30 do dia 14 em
-- Maputo sao as 22:30 do dia 13 em UTC. Filtrar por meia-noite UTC punha-a no
-- dia anterior -- e isso nao da erro nenhum, da uma venda no relatorio de
-- ontem.

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir7(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

-- ------------------------------------------------------------------ semear

-- Quatro vendas na Loja C, com horas escolhidas a mao para apanhar as
-- fronteiras. Inseridas directamente, como dono da base, para o sold_at ser
-- exactamente o que se quer -- o registar_venda poria now().
insert into public.sales (id, tenant_id, number, payment_method, status,
                          subtotal, discount, total, sold_at, created_by)
values
    -- 00:30 em Maputo, hoje. Em UTC isto e 22:30 de ontem.
    ('19000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333',
     9001, 'cash', 'completed', 100, 0, 100,
     (public.hoje_na_loja()::text || ' 00:30')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001'),
    -- 23:30 em Maputo, hoje. Em UTC isto e 21:30 de hoje -- mesmo dia.
    ('19000000-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333',
     9002, 'cash', 'completed', 200, 0, 200,
     (public.hoje_na_loja()::text || ' 23:30')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001'),
    -- 23:30 em Maputo, ontem.
    ('19000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333',
     9003, 'cash', 'completed', 400, 0, 400,
     ((public.hoje_na_loja() - 1)::text || ' 23:30')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001'),
    -- 00:30 em Maputo, amanha.
    ('19000000-0000-0000-0000-000000000004', '33333333-3333-3333-3333-333333333333',
     9004, 'cash', 'completed', 800, 0, 800,
     ((public.hoje_na_loja() + 1)::text || ' 00:30')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001');

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- -------------------------------------------- um dia so, que e o caso normal

-- Hoje-a-hoje. O ecra de Vendas abre assim, sempre.
select pg_temp.conferir7('hoje-a-hoje encontra as vendas de hoje',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja(), public.hoje_na_loja())->'conteudo') v
     where (v->>'total')::numeric in (100, 200)), 2);

-- 100 + 200 das duas de hoje; a de ontem e a de amanha ficam de fora.
select pg_temp.conferir7('e o resumo soma so o que e de hoje',
    (select (public.resumo_de_vendas(public.hoje_na_loja(), public.hoje_na_loja())->>'recebido')::numeric
     - (select coalesce(sum(total), 0) from public.sales
        where tenant_id = '33333333-3333-3333-3333-333333333333'
          and number < 9000 and status = 'completed'
          and sold_at >= public.inicio_do_dia(public.hoje_na_loja())
          and sold_at < public.fim_do_dia(public.hoje_na_loja()))), 300::numeric);

-- --------------------------------------------------------- as fronteiras

-- A das 00:30 de hoje e de hoje, e nao de ontem. Em UTC ela cai no dia
-- anterior, e e aqui que um filtro sem fuso a perderia.
select pg_temp.conferir7('a venda das 00:30 pertence a hoje',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja(), public.hoje_na_loja())->'conteudo') v
     where v->>'id' = '19000000-0000-0000-0000-000000000001'), 1);

select pg_temp.conferir7('e nao aparece no dia de ontem',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja() - 1, public.hoje_na_loja() - 1)->'conteudo') v
     where v->>'id' = '19000000-0000-0000-0000-000000000001'), 0);

-- A das 23:30 de hoje tambem e de hoje, e nao de amanha.
select pg_temp.conferir7('a venda das 23:30 pertence a hoje',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja(), public.hoje_na_loja())->'conteudo') v
     where v->>'id' = '19000000-0000-0000-0000-000000000002'), 1);

select pg_temp.conferir7('e nao aparece no dia de amanha',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja() + 1, public.hoje_na_loja() + 1)->'conteudo') v
     where v->>'id' = '19000000-0000-0000-0000-000000000002'), 0);

-- A de ontem as 23:30 aparece em ontem.
select pg_temp.conferir7('a de ontem fica em ontem',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja() - 1, public.hoje_na_loja() - 1)->'conteudo') v
     where v->>'id' = '19000000-0000-0000-0000-000000000003'), 1);

-- E um intervalo de dois dias apanha as duas.
select pg_temp.conferir7('ontem-a-hoje apanha os dois dias',
    (select count(*)::int from jsonb_array_elements(
        public.listar_vendas(public.hoje_na_loja() - 1, public.hoje_na_loja())->'conteudo') v
     where v->>'id' in ('19000000-0000-0000-0000-000000000001',
                        '19000000-0000-0000-0000-000000000003')), 2);

-- -------------------------------------------- o relatorio conta pelos dias

-- Tres dias, e as vendas caem cada uma no seu. O 'dia' de cada linha e
-- calculado com "at time zone", por isso a das 00:30 tem de dar hoje.
select pg_temp.conferir7('o relatorio poe a venda das 00:30 no dia de hoje',
    (select (d->>'receita')::numeric >= 300 from jsonb_array_elements(
        public.relatorio_diario(public.hoje_na_loja() - 1, public.hoje_na_loja())->'dias') d
     where (d->>'dia')::date = public.hoje_na_loja()), true);

select pg_temp.conferir7('e a de ontem no dia de ontem',
    (select (d->>'receita')::numeric >= 400 from jsonb_array_elements(
        public.relatorio_diario(public.hoje_na_loja() - 1, public.hoje_na_loja())->'dias') d
     where (d->>'dia')::date = public.hoje_na_loja() - 1), true);

-- ---------------------------------------------------- o CSV e o 'ate' nulo

-- O 'ate' omitido quer dizer "o mesmo dia", como o controlador antigo fazia.
select pg_temp.conferir7('o ate omitido vale o mesmo dia',
    (public.resumo_de_vendas(public.hoje_na_loja())->>'recebido')::numeric
    = (public.resumo_de_vendas(public.hoje_na_loja(), public.hoje_na_loja())->>'recebido')::numeric, true);

-- O CSV leva uma linha por venda, mais o cabecalho.
select pg_temp.conferir7('o CSV traz as vendas do dia',
    (select count(*)::int from regexp_split_to_table(
        public.vendas_em_csv(public.hoje_na_loja(), public.hoje_na_loja()), E'\n') linha
     where linha like '%9001%' or linha like '%9002%'), 2);

-- E a hora no CSV e a de Maputo, nao a de UTC: 00:30 e nao 22:30.
select pg_temp.conferir7('e a hora no CSV e a da loja',
    (select count(*)::int from regexp_split_to_table(
        public.vendas_em_csv(public.hoje_na_loja(), public.hoje_na_loja()), E'\n') linha
     where linha like '%9001;' || public.hoje_na_loja()::text || ' 00:30%'), 1);

reset role;
