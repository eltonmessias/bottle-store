-- Gravar produtos, clientes e papeis.
--
-- A parte que interessa e a sincronizacao dos niveis: um nivel que ja foi
-- usado numa venda nao se pode apagar, porque a venda aponta para ele. Antes
-- isso era um erro de integridade apanhado e traduzido depois do facto; aqui e
-- uma decisao tomada antes de apagar.

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir6(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

create or replace function pg_temp.recusa6(nome text, codigo text, instrucao text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception 'FALHOU: % -- passou, e devia ter sido recusada com %', nome, codigo;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from codigo then
        raise exception 'FALHOU: % -- esperava %, veio % (%)',
            nome, codigo, coalesce(pista, '(nenhum)'), sqlerrm;
    end if;
    raise notice 'ok  % (%)', nome, codigo;
end $$;

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- ---------------------------------------------------------- criar produto
create temporary table novo as
    select public.gravar_produto(jsonb_build_object(
        'nome', '2M', 'unidadeBase', 'unidade', 'stockMinimo', 12,
        'stockInicial', 60,
        'niveis', jsonb_build_array(
            jsonb_build_object('nome', 'Unidade', 'fatorBase', 1, 'precoCompra', 55, 'precoVenda', 85),
            jsonb_build_object('nome', 'Grade', 'fatorBase', 24, 'precoCompra', 1200, 'precoVenda', 1900))
    )) as j;

select pg_temp.conferir6('o produto grava-se com os niveis',
    (select jsonb_array_length(j->'niveis') from novo), 2);
select pg_temp.conferir6('e o stock inicial e um movimento',
    (select (j->>'stockAtual')::numeric from novo), 60::numeric);
select pg_temp.conferir6('que se le como stock de abertura',
    (select (j->>'stockInicial')::numeric from novo), 60::numeric);

-- --------------------------------------------------------- mudar produto
select pg_temp.conferir6('mudar o nome e o minimo',
    (public.gravar_produto(jsonb_build_object(
        'id', (select j->>'id' from novo),
        'nome', '2M Gelada', 'unidadeBase', 'unidade', 'stockMinimo', 20,
        'niveis', (select j->'niveis' from novo)))->>'nome'), '2M Gelada');

-- O stock inicial muda mexendo no mesmo movimento, nao criando outro: ha um
-- indice unico que so admite uma abertura por produto.
select pg_temp.conferir6('mudar o stock inicial nao cria outra abertura',
    (public.gravar_produto(jsonb_build_object(
        'id', (select j->>'id' from novo),
        'nome', '2M Gelada', 'unidadeBase', 'unidade', 'stockMinimo', 20,
        'stockInicial', 72,
        'niveis', (select j->'niveis' from novo)))->>'stockAtual')::numeric, 72::numeric);

-- Um nivel que nunca foi usado e tirado da lista desaparece.
select pg_temp.conferir6('um nivel nao usado apaga-se',
    jsonb_array_length(public.gravar_produto(jsonb_build_object(
        'id', (select j->>'id' from novo),
        'nome', '2M Gelada', 'unidadeBase', 'unidade', 'stockMinimo', 20,
        'niveis', jsonb_build_array((select j->'niveis'->0 from novo))))->'niveis'), 1);

-- ------------------------------------------------- o nivel que foi vendido
-- A Laurentina tem dois niveis e os dois foram usados em vendas. Tirar a
-- grade da lista nao a pode apagar: as vendas antigas apontam para ela.
select pg_temp.conferir6('um nivel vendido so se desativa',
    jsonb_array_length(public.gravar_produto(jsonb_build_object(
        'id', 'c0000000-0000-0000-0000-000000000001',
        'nome', 'Laurentina', 'unidadeBase', 'unidade', 'stockMinimo', 10,
        'niveis', jsonb_build_array(jsonb_build_object(
            'id', 'c1000000-0000-0000-0000-000000000001',
            'nome', 'Unidade', 'fatorBase', 1, 'precoCompra', 50, 'precoVenda', 80))))
        ->'niveis'), 1);

-- E a venda antiga continua a ler-se, com o nome do nivel que levou.
select pg_temp.conferir6('e a venda antiga nao se perde',
    ((public.listar_vendas(null, null, 'cancelada')->'conteudo'->0)->'itens'->0)
        ->>'nivelNome' is not null, true);

-- Devolver a grade a lista reativa-a, em vez de criar outra.
select pg_temp.conferir6('e devolve-se a lista sem duplicar',
    jsonb_array_length(public.gravar_produto(jsonb_build_object(
        'id', 'c0000000-0000-0000-0000-000000000001',
        'nome', 'Laurentina', 'unidadeBase', 'unidade', 'stockMinimo', 10,
        'niveis', jsonb_build_array(
            jsonb_build_object('id', 'c1000000-0000-0000-0000-000000000001',
                'nome', 'Unidade', 'fatorBase', 1, 'precoCompra', 50, 'precoVenda', 80),
            jsonb_build_object('id', 'c1000000-0000-0000-0000-000000000002',
                'nome', 'Grade', 'fatorBase', 24, 'precoCompra', 1100, 'precoVenda', 1800))))
        ->'niveis'), 2);

-- ----------------------------------------------------------- o que recusa
select pg_temp.recusa6('mais de tres niveis nao', 'NIVEIS_INVALIDOS', $i$
    select public.gravar_produto(jsonb_build_object(
        'nome', 'Teste', 'unidadeBase', 'unidade',
        'niveis', jsonb_build_array(
            jsonb_build_object('nome','A','fatorBase',1,'precoVenda',1),
            jsonb_build_object('nome','B','fatorBase',2,'precoVenda',2),
            jsonb_build_object('nome','C','fatorBase',3,'precoVenda',3),
            jsonb_build_object('nome','D','fatorBase',4,'precoVenda',4)))) $i$);

-- 'Grade' e 'grade' dao duas linhas iguais no ecra do balcao.
select pg_temp.recusa6('dois niveis com o mesmo nome nao', 'NIVEIS_INVALIDOS', $i$
    select public.gravar_produto(jsonb_build_object(
        'nome', 'Teste', 'unidadeBase', 'unidade',
        'niveis', jsonb_build_array(
            jsonb_build_object('nome','Grade','fatorBase',24,'precoVenda',1800),
            jsonb_build_object('nome','grade','fatorBase',12,'precoVenda',900)))) $i$);

select pg_temp.recusa6('um produto sem niveis nao se vende', 'NIVEIS_INVALIDOS', $i$
    select public.gravar_produto(jsonb_build_object(
        'nome', 'Teste', 'unidadeBase', 'unidade', 'niveis', '[]'::jsonb)) $i$);

-- ------------------------------------------------------- desativar produto
select pg_temp.conferir6('desativar nao apaga',
    (public.mudar_estado_do_produto((select (j->>'id')::uuid from novo), false)
        ->>'ativo')::boolean, false);
select pg_temp.conferir6('e reativa-se',
    (public.mudar_estado_do_produto((select (j->>'id')::uuid from novo), true)
        ->>'ativo')::boolean, true);

-- ---------------------------------------------------------------- clientes
select pg_temp.conferir6('um cliente grava-se',
    public.gravar_cliente(jsonb_build_object(
        'nome', '  Senhor Jose  ', 'telefone', '840000000'))->>'nome', 'Senhor Jose');
select pg_temp.recusa6('sem nome nao', 'VALIDACAO', $i$
    select public.gravar_cliente(jsonb_build_object('nome', '   ')) $i$);

-- -------------------------------------------------------------- categorias
select pg_temp.conferir6('uma categoria cria-se',
    public.criar_categoria('Cervejas')->>'nome', 'Cervejas');
-- Criar a mesma outra vez devolve a que ja existe, em vez de rebentar no
-- indice unico: o dono que toca duas vezes no botao nao leva um erro.
select pg_temp.conferir6('e criar a mesma devolve a que ha',
    public.criar_categoria('Cervejas')->>'id',
    public.criar_categoria('cervejas')->>'id');

-- ------------------------------------------------------------- os papeis
select pg_temp.conferir6('o dono promove o caixa',
    public.mudar_papel('cafe0000-0000-0000-0000-000000000002', 'gerente')->>'papel', 'gerente');

-- Uma loja sem dono e uma loja onde ninguem pode dar acesso a ninguem.
select pg_temp.recusa6('o ultimo dono nao se despromove', 'ULTIMO_DONO', $i$
    select public.mudar_papel('cafe0000-0000-0000-0000-000000000001', 'caixa') $i$);
select pg_temp.recusa6('nem se tira o acesso a si proprio', 'NAO_SE_PODE_REMOVER', $i$
    select public.mudar_acesso('cafe0000-0000-0000-0000-000000000001', false) $i$);

select pg_temp.conferir6('mas retira-se a outra pessoa',
    (public.mudar_acesso('cafe0000-0000-0000-0000-000000000002', false)
        ->>'ativo')::boolean, false);
select pg_temp.conferir6('e devolve-se',
    (public.mudar_acesso('cafe0000-0000-0000-0000-000000000002', true)
        ->>'ativo')::boolean, true);

-- Volta a caixa, para os outros ficheiros nao mudarem de sentido.
select public.mudar_papel('cafe0000-0000-0000-0000-000000000002', 'caixa');

-- ------------------------------------------------------------- e o caixa
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa6('o caixa nao grava produtos', 'SEM_PERMISSAO', $i$
    select public.gravar_produto(jsonb_build_object(
        'nome', 'Pirata', 'unidadeBase', 'unidade',
        'niveis', jsonb_build_array(
            jsonb_build_object('nome','Unidade','fatorBase',1,'precoVenda',1)))) $i$);
select pg_temp.recusa6('nem clientes', 'SEM_PERMISSAO', $i$
    select public.gravar_cliente(jsonb_build_object('nome', 'Pirata')) $i$);
select pg_temp.recusa6('nem muda papeis', 'SEM_PERMISSAO', $i$
    select public.mudar_papel('cafe0000-0000-0000-0000-000000000002', 'dono') $i$);

reset role;
