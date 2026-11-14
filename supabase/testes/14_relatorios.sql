-- Os relatorios, contra numeros calculados a mao.
--
-- Nao basta o SQL correr: tem de dar os numeros certos. Os valores aqui sao a
-- aritmetica da Loja C feita a parte, a partir do que os ficheiros 12 e 13
-- realmente venderam, e nao o que a funcao devolveu na primeira vez. Um numero
-- esperado copiado do resultado nao testa nada.
--
-- O que a Loja C tem, no fim do 13:
--
--   venda 1  dono    1 unidade a 80, dinheiro          total 80,  lucro 30
--   venda 2  caixa   1 grade + 2 unidades  -- CANCELADA, nao conta
--   venda 3  dono    5 unidades a 80, fiado            total 400, lucro 150
--            paga em dois recebimentos: 150 mpesa + 250 dinheiro
--
--   O fiado so conta no dia em que o cliente paga, e so a parte paga:
--     150/400 = 0,375  ->  lucro 150 x 0,375 = 56,25
--     250/400 = 0,625  ->  lucro 150 x 0,625 = 93,75
--
--   receita = 80 + 150 + 250 = 480        lucro = 30 + 56,25 + 93,75 = 180

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir4(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

create temporary table r as
    select public.relatorio_diario(public.hoje_na_loja() - 30, public.hoje_na_loja()) as j;

-- ------------------------------------------------------------- o que entrou
select pg_temp.conferir4('a receita e o que entrou mesmo',
    (select sum((d->>'receita')::numeric) from r, jsonb_array_elements(j->'dias') d),
    480::numeric);

select pg_temp.conferir4('o lucro reparte-se pelo que foi pago',
    (select sum((d->>'lucro')::numeric) from r, jsonb_array_elements(j->'dias') d),
    180::numeric);

-- A venda cancelada tinha 1960 MT. Se aparecesse, a receita seria 2440.
select pg_temp.conferir4('a venda cancelada nao entra',
    (select sum((d->>'receita')::numeric) < 2000 from r, jsonb_array_elements(j->'dias') d),
    true);

-- ------------------------------------------------------ por forma de pagamento
select pg_temp.conferir4('o dinheiro soma a venda e o recebimento',
    (select (f->>'receita')::numeric from r, jsonb_array_elements(j->'formasDePagamento') f
     where f->>'formaPagamento' = 'dinheiro'), 330::numeric);

select pg_temp.conferir4('o mpesa leva o seu recebimento',
    (select (f->>'receita')::numeric from r, jsonb_array_elements(j->'formasDePagamento') f
     where f->>'formaPagamento' = 'mpesa'), 150::numeric);

-- A venda fiada por saldar nao e dinheiro que entrou. Como esta foi toda
-- paga, 'fiado' nao pode aparecer de todo nas formas de pagamento.
select pg_temp.conferir4('o fiado nao e dinheiro que entrou',
    (select count(*)::int from r, jsonb_array_elements(j->'formasDePagamento') f
     where f->>'formaPagamento' = 'fiado'), 0);

-- --------------------------------------------------------- os mais vendidos
-- 1 unidade da venda 1 + 5 da venda 3 = 6 unidades base. A cancelada nao.
select pg_temp.conferir4('conta-se em unidades base, nao em linhas',
    ((public.produtos_mais_vendidos(public.hoje_na_loja() - 30, public.hoje_na_loja())->0)
        ->>'unidadesBase')::numeric, 6::numeric);

select pg_temp.conferir4('com a receita das linhas',
    ((public.produtos_mais_vendidos(public.hoje_na_loja() - 30, public.hoje_na_loja())->0)
        ->>'receita')::numeric, 480::numeric);

-- ----------------------------------------------------- quanto vale a loja
-- Stock 139. O custo por unidade vem da grade (1100/24 = 45,8333...), que e
-- como a mercadoria entra; o preco de venda vem da unidade (80), que e como
-- sai. 139 x 1100/24 = 6370,83 e 139 x 80 = 11120.
select pg_temp.conferir4('o stock e o que o livro diz',
    ((public.valor_do_stock()->'produtos'->0)->>'stock')::numeric, 139::numeric);

select pg_temp.conferir4('o custo vem do nivel por onde entra',
    (public.valor_do_stock()->>'totalDeCusto')::numeric, 6370.83::numeric);

select pg_temp.conferir4('e o preco de venda do nivel por onde sai',
    (public.valor_do_stock()->>'totalDeVenda')::numeric, 11120::numeric);

-- ------------------------------------------------------------ e sao do dono
create or replace function pg_temp.recusa4(nome text, instrucao text)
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

select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa4('o caixa nao tira relatorios',
    $i$ select public.relatorio_diario(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);
select pg_temp.recusa4('nem ve quanto vale a loja',
    $i$ select public.valor_do_stock() $i$);
select pg_temp.recusa4('nem o que mais se vendeu',
    $i$ select public.produtos_mais_vendidos(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);

reset role;
