-- O relatorio completo, contra numeros feitos a mao.
--
-- Este ficheiro semeia as suas proprias vendas, 200 dias atras, e so olha
-- para essa janela. A Loja C ja leva vendas de varios ficheiros anteriores --
-- o 19 mete-lhe quatro so para as fronteiras do fuso -- e um teste que
-- somasse tudo o que la esta passava a depender da ordem em que os ficheiros
-- correm. Numa janela so dele, as contas sao exactas e continuam exactas
-- quando alguem acrescentar outro teste.
--
-- O que se semeia, tudo no mesmo produto (Laurentina, unidade a 80 com custo
-- 50, grade de 24 a 1800 com custo 1100):
--
--   A  dono   2 unidades            dinheiro  bruto  160  desconto   0  custo  100
--   B  dono   1 grade + 1 unidade   mpesa     bruto 1880  desconto 100  custo 1150
--   C  caixa  1 unidade             CANCELADA bruto   80
--   D  caixa  3 unidades            fiado     bruto  240  desconto   0  custo  150
--
--   vendas 3        linhas 4        unidades base 2 + 25 + 3 = 30
--   bruto 2280      desconto 100    liquido 2180
--   custo 1400      lucro 2180 - 1400 = 780
--   ticket medio 2180 / 3 = 726,67
--
-- A venda B leva duas linhas de proposito. O desconto esta na venda e nao na
-- linha, e com uma linha so o erro de o somar no join com os itens nao
-- aparece -- 100 vezes um e 100. Sao precisas duas para a conta se separar.

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir22(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

-- ------------------------------------------------------------------ semear

-- Inseridas como dono da base, para o sold_at ser exactamente o que se quer:
-- o registar_venda poria now(), e a janela e no passado.
insert into public.sales (id, tenant_id, number, payment_method, status,
                          subtotal, discount, total, sold_at, created_by, customer_id)
values
    ('22000000-0000-0000-0000-00000000000a', '33333333-3333-3333-3333-333333333333',
     22001, 'cash', 'completed', 160, 0, 160,
     ((public.hoje_na_loja() - 200)::text || ' 09:30')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001', null),
    ('22000000-0000-0000-0000-00000000000b', '33333333-3333-3333-3333-333333333333',
     22002, 'mpesa', 'completed', 1880, 100, 1780,
     ((public.hoje_na_loja() - 200)::text || ' 09:45')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000001', null),
    ('22000000-0000-0000-0000-00000000000c', '33333333-3333-3333-3333-333333333333',
     22003, 'cash', 'cancelled', 80, 0, 80,
     ((public.hoje_na_loja() - 200)::text || ' 19:10')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000002', null),
    ('22000000-0000-0000-0000-00000000000d', '33333333-3333-3333-3333-333333333333',
     22004, 'credit', 'completed', 240, 0, 240,
     ((public.hoje_na_loja() - 200)::text || ' 19:45')::timestamp at time zone 'Africa/Maputo',
     'cafe0000-0000-0000-0000-000000000002', 'cd000000-0000-0000-0000-000000000001');

insert into public.sale_items (sale_id, tenant_id, product_id, sale_unit_id, unit_name,
                               factor, quantity, unit_price, unit_cost, product_name, line_total)
values
    ('22000000-0000-0000-0000-00000000000a', '33333333-3333-3333-3333-333333333333',
     'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
     'Unidade', 1, 2, 80, 50, 'Laurentina', 160),
    ('22000000-0000-0000-0000-00000000000b', '33333333-3333-3333-3333-333333333333',
     'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002',
     'Grade', 24, 1, 1800, 1100, 'Laurentina', 1800),
    ('22000000-0000-0000-0000-00000000000b', '33333333-3333-3333-3333-333333333333',
     'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
     'Unidade', 1, 1, 80, 50, 'Laurentina', 80),
    ('22000000-0000-0000-0000-00000000000c', '33333333-3333-3333-3333-333333333333',
     'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
     'Unidade', 1, 1, 80, 50, 'Laurentina', 80),
    ('22000000-0000-0000-0000-00000000000d', '33333333-3333-3333-3333-333333333333',
     'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
     'Unidade', 1, 3, 80, 50, 'Laurentina', 240);

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

create temporary table rc as
    select public.relatorio_completo(public.hoje_na_loja() - 201,
                                     public.hoje_na_loja() - 199) as j;

-- ------------------------------------------------------------------ totais

select pg_temp.conferir22('conta as vendas que sairam, a fiada incluida',
    (select (j->'totais'->>'vendas')::int from rc), 3);

select pg_temp.conferir22('e a cancelada fica de fora',
    (select (j->'totais'->>'bruto')::numeric from rc), 2280::numeric);

select pg_temp.conferir22('mas nao desaparece: fica a parte, com o seu valor',
    (select (j->'canceladas'->>'valor')::numeric from rc), 80::numeric);

select pg_temp.conferir22('as unidades sao base, nao somas de niveis',
    -- 2 unidades + 1 grade (24) + 1 unidade + 3 unidades. Somar as
    -- quantidades, sem o factor, daria 7.
    (select (j->'totais'->>'unidades')::numeric from rc), 30::numeric);

select pg_temp.conferir22('e as linhas contam-se a parte',
    (select (j->'totais'->>'linhas')::int from rc), 4);

-- O desconto esta na venda e nao na linha. Somado no join com os itens vinha
-- multiplicado pelo numero de linhas: 100 aparecia como 300.
select pg_temp.conferir22('o desconto conta uma vez por venda, nao por linha',
    (select (j->'totais'->>'desconto')::numeric from rc), 100::numeric);

select pg_temp.conferir22('o liquido e o bruto menos o desconto',
    (select (j->'totais'->>'liquido')::numeric from rc), 2180::numeric);

-- E tem de bater com o que as vendas dizem ter custado ao cliente. Se o
-- desconto fosse contado mal, os dois separavam-se.
select pg_temp.conferir22('e bate com a soma dos totais das vendas',
    (select (j->'totais'->>'liquido')::numeric from rc),
    (select sum(v.total) from public.sales v
     where v.id in ('22000000-0000-0000-0000-00000000000a',
                    '22000000-0000-0000-0000-00000000000b',
                    '22000000-0000-0000-0000-00000000000d')));

select pg_temp.conferir22('o custo e o que a mercadoria custou a entrar',
    (select (j->'totais'->>'custo')::numeric from rc), 1400::numeric);

select pg_temp.conferir22('o lucro ja leva o desconto descontado',
    (select (j->'totais'->>'lucro')::numeric from rc), 780::numeric);

select pg_temp.conferir22('o ticket medio e o liquido por venda',
    (select (j->'totais'->>'ticketMedio')::numeric from rc), 726.67::numeric);

-- ---------------------------------------------------------------- produtos

select pg_temp.conferir22('um produto vendido, um produto na lista',
    (select jsonb_array_length(j->'produtos') from rc), 1);

select pg_temp.conferir22('com a quantidade em unidades base',
    (select (j->'produtos'->0->>'quantidade')::numeric from rc), 30::numeric);

select pg_temp.conferir22('e entrou em tres vendas',
    (select (j->'produtos'->0->>'vendas')::int from rc), 3);

-- O desconto da venda nao se reparte pelas linhas -- nao ha forma justa de o
-- fazer. Por isso o lucro do produto (850) e maior do que o do periodo (750),
-- e a diferenca sao exactamente os 100 de desconto. Nao e erro: e a regra, e
-- e a mesma do produtos_mais_vendidos, para os dois nao se contradizerem.
select pg_temp.conferir22('a receita do produto e antes do desconto',
    (select (j->'produtos'->0->>'receita')::numeric from rc), 2280::numeric);

select pg_temp.conferir22('e o desconto do periodo explica a diferenca',
    (select (j->'produtos'->0->>'lucro')::numeric - (j->'totais'->>'lucro')::numeric from rc),
    (select (j->'totais'->>'desconto')::numeric from rc));

-- "29 unidades" diz menos do que "1 grade e 5 unidades", que e o que o dono
-- reconhece da prateleira.
select pg_temp.conferir22('e diz por que niveis saiu',
    (select (n->>'quantidade')::numeric from rc, jsonb_array_elements(j->'produtos'->0->'niveis') n
     where n->>'nome' = 'Unidade'), 6::numeric);

select pg_temp.conferir22('cada um com o seu',
    (select (n->>'quantidade')::numeric from rc, jsonb_array_elements(j->'produtos'->0->'niveis') n
     where n->>'nome' = 'Grade'), 1::numeric);

-- A soma dos produtos tem de dar o bruto. Era exactamente o limite de dez
-- produtos que trouxe esta funcao a existencia: com ele, isto nunca fechava.
select pg_temp.conferir22('a soma dos produtos e o bruto do periodo',
    (select sum((p->>'receita')::numeric) from rc, jsonb_array_elements(j->'produtos') p),
    2280::numeric);

-- -------------------------------------------------------------- categorias

select pg_temp.conferir22('a soma das categorias tambem fecha',
    (select sum((c->>'receita')::numeric) from rc, jsonb_array_elements(j->'porCategoria') c),
    2280::numeric);

-- Um produto sem categoria nao pode cair da conta por causa do join.
select pg_temp.conferir22('e um produto sem categoria tem um nome na mesma',
    (select c->>'nome' from rc, jsonb_array_elements(j->'porCategoria') c limit 1),
    'Sem categoria');

-- ------------------------------------------------------------------ horas

select pg_temp.conferir22('as horas somam as mesmas vendas',
    (select sum((h->>'vendas')::int)::int from rc, jsonb_array_elements(j->'porHora') h), 3);

-- Duas vendas as 9h e uma as 19h, hora de Maputo. Em UTC seriam as 7h e as
-- 17h, e um relatorio errado por duas horas manda reforcar o turno na altura
-- errada.
select pg_temp.conferir22('a hora e a da loja, nao a de UTC',
    (select (h->>'vendas')::int from rc, jsonb_array_elements(j->'porHora') h
     where (h->>'hora')::int = 9), 2);

select pg_temp.conferir22('e a venda da noite fica na noite',
    (select (h->>'vendas')::int from rc, jsonb_array_elements(j->'porHora') h
     where (h->>'hora')::int = 19), 1);

-- ---------------------------------------------------------------- pessoas

select pg_temp.conferir22('cada pessoa leva o que registou',
    (select (p->>'liquido')::numeric from rc, jsonb_array_elements(j->'porPessoa') p
     where p->>'nome' = 'Dono C'), 1940::numeric);

select pg_temp.conferir22('e as pessoas somam o liquido do periodo',
    (select sum((p->>'liquido')::numeric) from rc, jsonb_array_elements(j->'porPessoa') p),
    2180::numeric);

select pg_temp.conferir22('o desconto fica com quem o deu',
    (select sum((p->>'desconto')::numeric) from rc, jsonb_array_elements(j->'porPessoa') p),
    100::numeric);

-- --------------------------------------------------------- periodo anterior

-- O anterior tem o mesmo numero de dias, imediatamente antes. Comparar uma
-- semana com um mes nao diz nada a ninguem.
select pg_temp.conferir22('o anterior tem o mesmo tamanho',
    (select (j->'anterior'->>'de')::date from rc), public.hoje_na_loja() - 204);

select pg_temp.conferir22('e acaba na vespera do periodo pedido',
    (select (j->'anterior'->>'ate')::date from rc), public.hoje_na_loja() - 202);

select pg_temp.conferir22('e nesses dias nao se vendeu nada',
    (select (j->'anterior'->>'vendas')::int from rc), 0);

-- -------------------------------------------------------- um periodo vazio

-- Zeros e listas vazias, nunca nulos. Um nulo aqui rebentava o ecra do dono
-- num dia de folga.
create temporary table vazio as
    select public.relatorio_completo(public.hoje_na_loja() - 400,
                                     public.hoje_na_loja() - 390) as j;

select pg_temp.conferir22('sem vendas, zero e nao nulo',
    (select (j->'totais'->>'liquido')::numeric from vazio), 0::numeric);

select pg_temp.conferir22('o ticket medio nao divide por zero',
    (select (j->'totais'->>'ticketMedio')::numeric from vazio), 0::numeric);

select pg_temp.conferir22('e as listas vem vazias, nao nulas',
    (select jsonb_array_length(j->'produtos') + jsonb_array_length(j->'porCategoria')
          + jsonb_array_length(j->'porHora') + jsonb_array_length(j->'porPessoa')
     from vazio), 0);

-- ------------------------------------------------------------- e e do dono

create or replace function pg_temp.recusa22(nome text, instrucao text)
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
select pg_temp.recusa22('o caixa nao tira este relatorio',
    $i$ select public.relatorio_completo(public.hoje_na_loja() - 1, public.hoje_na_loja()) $i$);

reset role;
