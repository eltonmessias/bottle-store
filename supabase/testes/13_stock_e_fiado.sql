-- Entradas, ajustes e recebimentos de fiado.
--
-- Continua na Loja C, onde o 12_vendas deixou: 94 unidades de Laurentina e
-- uma venda fiada de 400 MT em nome da Dona Rosa (5 unidades a 80).

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir3(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

create or replace function pg_temp.recusa_com3(nome text, codigo text, instrucao text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception 'FALHOU: % -- passou, e devia ter sido recusada com %', nome, codigo;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from codigo then
        raise exception 'FALHOU: % -- esperava o codigo %, veio % (%)',
            nome, codigo, coalesce(pista, '(nenhum)'), sqlerrm;
    end if;
    raise notice 'ok  % (%)', nome, codigo;
end $$;

set role authenticated;

-- ---------------------------------------------------------------- o cenario
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

select pg_temp.conferir3('a Loja C ficou com 94',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 94::numeric);

-- ------------------------------------------------------- entradas e ajustes

-- Duas grades a entrar: 2 x 24 = 48 unidades base. A quantidade vem no nivel
-- e e o livro que a converte -- quem recebe mercadoria conta grades, nao
-- garrafas.
select pg_temp.conferir3('uma entrada em grades converte-se',
    (public.mover_stock(jsonb_build_object(
        'id', 'e0000000-0000-0000-0000-000000000001',
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'nivelId',   'c1000000-0000-0000-0000-000000000002',
        'tipo', 'entrada', 'quantidade', 2,
        'nota', 'Camiao da tarde'))->>'stockAtual')::numeric, 142::numeric);

select pg_temp.conferir3('reenviar a entrada nao a repete',
    (public.mover_stock(jsonb_build_object(
        'id', 'e0000000-0000-0000-0000-000000000001',
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'nivelId',   'c1000000-0000-0000-0000-000000000002',
        'tipo', 'entrada', 'quantidade', 2))->>'stockAtual')::numeric, 142::numeric);

-- Tres partidas no transporte.
select pg_temp.conferir3('um ajuste negativo tira do livro',
    (public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'ajuste', 'quantidade', -3,
        'nota', 'Partidas'))->>'stockAtual')::numeric, 139::numeric);

select pg_temp.recusa_com3('um ajuste nao deixa o stock negativo', 'STOCK_INSUFICIENTE', $i$
    select public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'ajuste', 'quantidade', -500)) $i$);

select pg_temp.recusa_com3('uma entrada negativa nao e uma entrada', 'QUANTIDADE_INVALIDA', $i$
    select public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'entrada', 'quantidade', -5)) $i$);

select pg_temp.recusa_com3('zero nao e um movimento', 'QUANTIDADE_INVALIDA', $i$
    select public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'ajuste', 'quantidade', 0)) $i$);

-- As vendas e as devolucoes nascem do registo de vendas. Deixar cria-las aqui
-- seria deixar mexer no stock de uma venda sem mexer na venda.
select pg_temp.recusa_com3('por aqui nao se forjam vendas', 'TIPO_NAO_PERMITIDO', $i$
    select public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'venda', 'quantidade', -1)) $i$);

select pg_temp.conferir3('e nada disso mexeu no stock',
    (select quantity from public.current_stock
     where product_id = 'c0000000-0000-0000-0000-000000000001'), 139::numeric);

-- O caixa nao mexe no stock: sempre foi so do dono e do gerente.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa_com3('o caixa nao mexe no stock', 'SEM_PERMISSAO', $i$
    select public.mover_stock(jsonb_build_object(
        'produtoId', 'c0000000-0000-0000-0000-000000000001',
        'tipo', 'entrada', 'quantidade', 10)) $i$);

-- --------------------------------------------------------------- o fiado

-- A venda fiada do 12, apanhada pelo que ela e e nao por um id fixo.
--
-- Com o dono entrado, e nao com o caixa: o caixa nao ve sales, e a tabela
-- temporaria saia vazia sem erro nenhum. E a terceira vez que isto morde
-- neste conjunto de testes, sempre da mesma maneira -- o RLS nao recusa, da
-- menos linhas, e um select sobre zero linhas da NULL em vez de falhar.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

create temporary table a_fiada as
    select id from public.sales
    where tenant_id = '33333333-3333-3333-3333-333333333333'
      and payment_method = 'credit' and status = 'completed';
-- A divida le-se pelo divida_do_cliente e nao pelo por_receber.
--
-- O por_receber deixou de ser chamavel de fora -- era SECURITY DEFINER sem
-- verificacao de papel, e com o EXECUTE que o Postgres da a PUBLIC por
-- omissao qualquer pessoa com a chave publica o podia chamar. Corre agora so
-- de dentro das funcoes que o usam, e o teste tem de medir pelo mesmo caminho
-- que a aplicacao usa.
select pg_temp.conferir3('a Dona Rosa deve 400',
    ((public.divida_do_cliente('cd000000-0000-0000-0000-000000000001')->0)
        ->>'emDivida')::numeric, 400::numeric);

select pg_temp.conferir3('e aparece na lista de quem deve',
    (select (public.dividas()->0)->>'clienteNome'), 'Dona Rosa');

-- O caixa recebe: e ele que esta ao balcao quando o cliente passa a pagar.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.conferir3('o caixa recebe fiado',
    (select (public.receber_pagamento(jsonb_build_object(
        'id', 'f0000000-0000-0000-0000-000000000001',
        'vendaId', (select id from a_fiada),
        'valor', 150, 'formaPagamento', 'mpesa'))->>'valor')::numeric), 150::numeric);

select pg_temp.conferir3('e a divida desce',
    ((public.divida_do_cliente('cd000000-0000-0000-0000-000000000001')->0)
        ->>'emDivida')::numeric, 250::numeric);

select pg_temp.conferir3('reenviar o recebimento nao cobra duas vezes',
    (select (public.receber_pagamento(jsonb_build_object(
        'id', 'f0000000-0000-0000-0000-000000000001',
        'vendaId', (select id from a_fiada),
        'valor', 150, 'formaPagamento', 'mpesa'))->>'valor')::numeric), 150::numeric);
select pg_temp.conferir3('a divida ficou na mesma',
    ((public.divida_do_cliente('cd000000-0000-0000-0000-000000000001')->0)
        ->>'emDivida')::numeric, 250::numeric);

select pg_temp.recusa_com3('nao se recebe mais do que se deve', 'RECEBIMENTO_A_MAIS', $i$
    select public.receber_pagamento(jsonb_build_object(
        'vendaId', (select id from a_fiada),
        'valor', 9999, 'formaPagamento', 'dinheiro')) $i$);

select pg_temp.recusa_com3('fiado nao paga fiado', 'FIADO_NAO_PAGA_FIADO', $i$
    select public.receber_pagamento(jsonb_build_object(
        'vendaId', (select id from a_fiada),
        'valor', 10, 'formaPagamento', 'fiado')) $i$);

select pg_temp.recusa_com3('uma venda paga na altura nao tem nada a receber', 'VENDA_NAO_E_FIADA', $i$
    select public.receber_pagamento(jsonb_build_object(
        'vendaId', 'd0000000-0000-0000-0000-00000000000f',
        'valor', 10, 'formaPagamento', 'dinheiro')) $i$);

-- O caixa ve a conta de um cliente de cada vez, para a poder cobrar.
select pg_temp.conferir3('o caixa ve a conta do cliente',
    (select ((public.divida_do_cliente('cd000000-0000-0000-0000-000000000001')->0)
             ->>'emDivida')::numeric), 250::numeric);
select pg_temp.conferir3('com os recebimentos ja feitos',
    (select jsonb_array_length((public.divida_do_cliente(
        'cd000000-0000-0000-0000-000000000001')->0)->'recebimentos')), 1);

-- Mas a lista de quem deve, toda, continua a ser do dono e do gerente.
--
-- Recusa, e nao devolve vazio. Antes a verificacao estava dentro do WHERE e
-- o caixa recebia [] -- que nao se distingue de "ninguem deve nada", e deixa
-- quem olha para o ecra sem saber que lhe faltam permissoes.
select pg_temp.recusa_com3('o caixa nao ve a lista de quem deve', 'SEM_PERMISSAO',
    $i$ select public.dividas() $i$);

-- Pagar o resto tira a venda da lista.
select pg_temp.conferir3('pagar o resto salda a conta',
    (select (public.receber_pagamento(jsonb_build_object(
        'vendaId', (select id from a_fiada),
        'valor', 250, 'formaPagamento', 'dinheiro'))->>'valor')::numeric), 250::numeric);

select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir3('e ninguem fica a dever',
    (select jsonb_array_length(public.dividas())), 0);

reset role;
