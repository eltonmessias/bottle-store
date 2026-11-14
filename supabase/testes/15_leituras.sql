-- As leituras, na forma que os ecras esperam.
--
-- Estas funcoes sao STABLE e algumas tinham um create temporary table la
-- dentro, que numa funcao STABLE so rebenta quando corre -- nao quando e
-- criada. Carregam verdes e falham no primeiro uso. Por isso este ficheiro
-- chama todas, e nao se limita a ver se o esquema carregou.

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir5(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- ------------------------------------------------------------------- eu
select pg_temp.conferir5('o /me diz quem sou', public.eu()->>'nome', 'Dono C');
select pg_temp.conferir5('e com o papel em portugues', public.eu()->>'papel', 'dono');
select pg_temp.conferir5('e a loja vai junto', public.eu()->'loja'->>'nome', 'Loja C');
select pg_temp.conferir5('com a hora de fecho',
    (public.eu()->'loja'->>'minutoDeFecho')::int, 1080);

-- -------------------------------------------------------------- produtos
select pg_temp.conferir5('a lista de produtos tem a forma Pagina',
    (public.listar_produtos()->>'total')::int, 1);

select pg_temp.conferir5('o produto traz o stock do livro',
    ((public.listar_produtos()->'conteudo'->0)->>'stockAtual')::numeric, 139::numeric);

select pg_temp.conferir5('e o stock de abertura, que e um movimento',
    ((public.listar_produtos()->'conteudo'->0)->>'stockInicial')::numeric, 100::numeric);

select pg_temp.conferir5('e os dois niveis de venda',
    jsonb_array_length((public.listar_produtos()->'conteudo'->0)->'niveis'), 2);

-- 139 unidades, minimo 10: nao esta abaixo.
select pg_temp.conferir5('e diz se esta abaixo do minimo',
    ((public.listar_produtos()->'conteudo'->0)->>'abaixoDoMinimo')::boolean, false);

select pg_temp.conferir5('a procura por nome filtra',
    (public.listar_produtos('laurent')->>'total')::int, 1);
select pg_temp.conferir5('e nao inventa o que nao ha',
    (public.listar_produtos('cerveja preta')->>'total')::int, 0);

select pg_temp.conferir5('um produto pelo id',
    public.produto_por_id('c0000000-0000-0000-0000-000000000001')->>'nome', 'Laurentina');

-- --------------------------------------------------------------- vendas
-- Loja C: a do dono, a cancelada e a fiada = 3.
select pg_temp.conferir5('as vendas listam-se',
    (public.listar_vendas()->>'total')::int, 3);

select pg_temp.conferir5('e filtram-se por estado',
    (public.listar_vendas(null, null, 'cancelada')->>'total')::int, 1);

select pg_temp.conferir5('a venda traz o nome da forma de pagamento',
    ((public.listar_vendas(null, null, 'ativa')->'conteudo'->0)->>'formaPagamentoNome')
    is not null, true);

-- O resumo conta as ativas: a do dono (80) e a fiada (400) = 480.
select pg_temp.conferir5('o resumo soma as ativas',
    (public.resumo_de_vendas(now() - interval '1 day', now() + interval '1 day')
        ->>'recebido')::numeric, 480::numeric);
select pg_temp.conferir5('e conta as canceladas a parte',
    (public.resumo_de_vendas(now() - interval '1 day', now() + interval '1 day')
        ->>'canceladas')::int, 1);

-- ---------------------------------------------------------------- stock
select pg_temp.conferir5('o stock lista-se',
    ((public.listar_stock()->'conteudo'->0)->>'stock')::numeric, 139::numeric);

-- Abertura, venda do dono, venda do caixa, DUAS devolucoes do cancelamento,
-- venda fiada, entrada, ajuste = 8.
--
-- Duas devolucoes e nao uma: a venda cria um movimento por produto, com as
-- linhas somadas, e o cancelamento cria um por linha. A venda cancelada
-- tinha uma grade e duas unidades do mesmo produto, logo saiu num movimento
-- e voltou em dois. A soma bate certo -- o 12 ja confirmou que o stock
-- voltou exatamente ao que era -- e e o mesmo que o Java fazia, que percorria
-- os itens da venda. Fica anotado porque e o tipo de assimetria que parece
-- um erro a quem olha para o livro.
select pg_temp.conferir5('o livro do produto conta-se todo',
    (public.movimentos_do_produto('c0000000-0000-0000-0000-000000000001')->>'total')::int, 8);

select pg_temp.conferir5('e o movimento diz o tipo em portugues',
    ((public.movimentos_do_produto('c0000000-0000-0000-0000-000000000001')
        ->'conteudo'->0)->>'tipo') in ('abertura','entrada','venda','devolucao','ajuste'), true);

-- --------------------------------------------------------- utilizadores
select pg_temp.conferir5('a equipa lista-se', (public.listar_perfis()->>'total')::int, 2);

-- ------------------------------------------------------ a sessao de caixa
-- O 12 abriu a caixa e nunca a fechou.
select pg_temp.conferir5('a caixa diz o seu estado',
    public.sessao_de_caixa()->>'estado', 'aberta');

-- -------------------------------------------------- e cada um ve o seu
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.conferir5('o caixa ve produtos',
    (public.listar_produtos()->>'total')::int, 1);
select pg_temp.conferir5('o caixa ve se a caixa esta aberta',
    public.sessao_de_caixa()->>'estado', 'aberta');
select pg_temp.conferir5('o caixa ve-se a si no /me',
    public.eu()->>'papel', 'caixa');

create or replace function pg_temp.recusa5(nome text, instrucao text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception 'FALHOU: % -- passou, e devia ter sido recusada', nome;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from 'SEM_PERMISSAO' then
        raise exception 'FALHOU: % -- esperava SEM_PERMISSAO, veio %', nome, coalesce(pista, '?');
    end if;
    raise notice 'ok  %', nome;
end $$;

select pg_temp.recusa5('o caixa nao lista vendas', $i$ select public.listar_vendas() $i$);
select pg_temp.recusa5('nem o stock', $i$ select public.listar_stock() $i$);
select pg_temp.recusa5('nem a equipa', $i$ select public.listar_perfis() $i$);
select pg_temp.recusa5('nem o livro de movimentos',
    $i$ select public.movimentos_do_produto('c0000000-0000-0000-0000-000000000001') $i$);

reset role;
