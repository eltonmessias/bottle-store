-- As guardas de papel, testadas sozinhas.
--
-- O 17 prova que o anon nao chega as funcoes. Este prova outra coisa: que se
-- chegasse, elas recusavam-no.
--
-- Sao duas fechaduras na mesma porta -- o EXECUTE e a verificacao de papel --
-- e testa-las juntas nao diz qual delas esta a aguentar. Esteve uma aberta
-- durante todo este trabalho sem ninguem notar: as guardas eram
--
--     if not public.is_staff() then recusar(...) end if;
--
-- e is_staff() devolvia NULL para quem nao esta autenticado, porque
-- NULL in (...) e NULL. "if not NULL" nao dispara. A guarda era inerte e o
-- EXECUTE estava a tapa-la.
--
-- Por isso este ficheiro DA ao anon o EXECUTE de proposito, confirma que as
-- funcoes o recusam mesmo assim, e volta a tirar-lho no fim.

\set ON_ERROR_STOP on

create or replace function pg_temp.guarda_recusa(nome text, instrucao text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception
        'FALHOU: % -- a funcao correu sem sessao, e a guarda devia ter recusado', nome;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from 'SEM_PERMISSAO' then
        raise exception 'FALHOU: % -- esperava SEM_PERMISSAO, veio % (%)',
            nome, coalesce(pista, '(nenhum)'), sqlerrm;
    end if;
    raise notice 'ok  %', nome;
end $$;

-- ------------------------------------- primeiro, as ajudantes nunca dao NULL

-- Sem isto, o resto deste ficheiro passava por acidente.
do $$
begin
    perform set_config('testes.uid', '', false);

    if public.is_staff() is not false then
        raise exception 'FALHOU: is_staff() devia ser falso sem sessao, e e %',
            coalesce(public.is_staff()::text, 'NULL');
    end if;
    raise notice 'ok  is_staff() e falso sem sessao, nao nulo';

    if public.is_manager() is not false then
        raise exception 'FALHOU: is_manager() devia ser falso sem sessao, e e %',
            coalesce(public.is_manager()::text, 'NULL');
    end if;
    raise notice 'ok  is_manager() e falso sem sessao, nao nulo';

    if public.is_owner() is not false then
        raise exception 'FALHOU: is_owner() devia ser falso sem sessao, e e %',
            coalesce(public.is_owner()::text, 'NULL');
    end if;
    raise notice 'ok  is_owner() e falso sem sessao, nao nulo';

    if public.tenant_is_active() is not false then
        raise exception 'FALHOU: tenant_is_active() devia ser falso sem sessao';
    end if;
    raise notice 'ok  tenant_is_active() e falso sem sessao, nao nulo';
end $$;

-- ------------------------------- agora com o EXECUTE dado ao anon de proposito
grant execute on all functions in schema public to anon;

set role anon;

-- Estas tres chegaram a correr sem sessao no projeto a serio: o
-- relatorio_diario devolvia {"dias": [], ...} e o vendas_em_csv devolvia o
-- cabecalho do CSV. Vazios por nao haver dados -- nao por serem recusados.
select pg_temp.guarda_recusa('o relatorio recusa quem nao tem sessao',
    $i$ select public.relatorio_diario(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);
select pg_temp.guarda_recusa('o CSV recusa quem nao tem sessao',
    $i$ select public.vendas_em_csv(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);
select pg_temp.guarda_recusa('o valor do stock recusa quem nao tem sessao',
    $i$ select public.valor_do_stock() $i$);

select pg_temp.guarda_recusa('listar produtos recusa quem nao tem sessao',
    $i$ select public.listar_produtos() $i$);
select pg_temp.guarda_recusa('listar vendas recusa quem nao tem sessao',
    $i$ select public.listar_vendas() $i$);
select pg_temp.guarda_recusa('listar stock recusa quem nao tem sessao',
    $i$ select public.listar_stock() $i$);
select pg_temp.guarda_recusa('listar clientes recusa quem nao tem sessao',
    $i$ select public.listar_clientes() $i$);
select pg_temp.guarda_recusa('listar a equipa recusa quem nao tem sessao',
    $i$ select public.listar_perfis() $i$);
select pg_temp.guarda_recusa('os mais vendidos recusam quem nao tem sessao',
    $i$ select public.produtos_mais_vendidos(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);
select pg_temp.guarda_recusa('a sessao de caixa recusa quem nao tem sessao',
    $i$ select public.sessao_de_caixa() $i$);
select pg_temp.guarda_recusa('o historico da caixa recusa quem nao tem sessao',
    $i$ select public.historico_de_caixa() $i$);

select pg_temp.guarda_recusa('vender recusa quem nao tem sessao',
    $i$ select public.registar_venda('{"formaPagamento":"dinheiro","itens":[]}'::jsonb) $i$);
select pg_temp.guarda_recusa('cancelar recusa quem nao tem sessao',
    $i$ select public.cancelar_venda('d0000000-0000-0000-0000-00000000000f') $i$);
select pg_temp.guarda_recusa('mover stock recusa quem nao tem sessao',
    $i$ select public.mover_stock('{"tipo":"entrada","quantidade":1}'::jsonb) $i$);
select pg_temp.guarda_recusa('receber recusa quem nao tem sessao',
    $i$ select public.receber_pagamento('{"valor":1,"formaPagamento":"dinheiro"}'::jsonb) $i$);
select pg_temp.guarda_recusa('gravar produto recusa quem nao tem sessao',
    $i$ select public.gravar_produto('{"nome":"X","unidadeBase":"unidade"}'::jsonb) $i$);
select pg_temp.guarda_recusa('gravar cliente recusa quem nao tem sessao',
    $i$ select public.gravar_cliente('{"nome":"X"}'::jsonb) $i$);
select pg_temp.guarda_recusa('criar categoria recusa quem nao tem sessao',
    $i$ select public.criar_categoria('X') $i$);
select pg_temp.guarda_recusa('abrir a caixa recusa quem nao tem sessao',
    $i$ select public.abrir_caixa() $i$);
select pg_temp.guarda_recusa('mudar papeis recusa quem nao tem sessao',
    $i$ select public.mudar_papel('cafe0000-0000-0000-0000-000000000002', 'dono') $i$);
select pg_temp.guarda_recusa('as dividas de um cliente recusam quem nao tem sessao',
    $i$ select public.divida_do_cliente('cd000000-0000-0000-0000-000000000001') $i$);
select pg_temp.guarda_recusa('o por_receber recusa quem nao tem sessao',
    $i$ select public.por_receber('d0000000-0000-0000-0000-00000000000f') $i$);

-- O eu() nao tem guarda, e nao precisa: le a linha de auth.uid(), e sem
-- sessao nao ha linha nenhuma para ler. Tem de dar nulo e nao rebentar -- o
-- frontend conta com isso para dizer "esta conta nao tem acesso".
do $$
begin
    if public.eu() is not null then
        raise exception 'FALHOU: o eu() devia dar nulo sem sessao';
    end if;
    raise notice 'ok  o eu() da nulo sem sessao, sem rebentar';
end $$;

reset role;

-- E tirar outra vez o que se deu para testar. Se este ficheiro falhar a meio,
-- o anon fica com EXECUTE -- mas isto e uma base de teste que se recria do
-- zero a cada corrida, e nao a base da loja.
revoke execute on all functions in schema public from anon;
