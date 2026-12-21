-- A hora da venda, e a caixa que se conta.
--
-- Como o 22, este ficheiro semeia o que precisa e olha so para isso. A Loja C
-- ja leva caixas abertas e fechadas de ficheiros anteriores, e um teste que
-- somasse o que la esta passava a depender da ordem em que correm.
--
-- O turno semeado, aberto ha duas horas com 500 de fundo:
--
--   venda A   dinheiro  300   concluida      -> conta
--   venda B   dinheiro  200   concluida      -> conta
--   venda C   M-Pesa   1000   concluida      -> NAO conta (nao vai a gaveta)
--   venda D   dinheiro   50   CANCELADA      -> NAO conta
--   receb. E  dinheiro  150   durante o turno-> conta
--   receb. F  cartao    400   durante o turno-> NAO conta
--   receb. G  dinheiro   90   ANTES de abrir -> NAO conta
--
--   esperado = 500 + 300 + 200 + 150 = 1150

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir23(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

-- ==================================================== a hora da venda

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- Uma hora de ha pouco e de acreditar: e o caso de uma venda que esperou na
-- fila por causa da rede, que e para isto que a guarda existe.
select pg_temp.conferir23('uma hora de ha pouco fica como veio',
    public.hora_da_venda((now() - interval '3 hours')::text)
        between now() - interval '3 hours' - interval '1 second'
            and now() - interval '3 hours' + interval '1 second',
    true);

-- Um relogio adiantado nao pode pos a venda no futuro: ela ficaria fora de
-- qualquer relatorio de hoje e so aparecia quando o dia chegasse.
select pg_temp.conferir23('uma hora do futuro vale agora',
    public.hora_da_venda((now() + interval '2 days')::text) <= now() + interval '1 second',
    true);

-- Cinco minutos de adianto sao o desacerto normal de um telemovel, e nao se
-- deitam fora: a venda e mesmo de agora.
select pg_temp.conferir23('mas um minuto de adianto ainda e de agora',
    public.hora_da_venda((now() + interval '1 minute')::text) > now(),
    true);

-- Um relogio por acertar poe a venda em 2019 e estraga um ano de relatorios.
-- A hora de agora esta errada por pouco; essa estaria errada por anos.
select pg_temp.conferir23('uma hora velha de mais vale agora',
    public.hora_da_venda('2019-03-04T10:00:00Z') > now() - interval '1 minute',
    true);

select pg_temp.conferir23('e uma hora que nao se le nao rebenta',
    public.hora_da_venda('terca-feira a tarde') > now() - interval '1 minute',
    true);

select pg_temp.conferir23('sem hora nenhuma, e agora',
    public.hora_da_venda(null) > now() - interval '1 minute', true);

-- E a venda a serio leva-a: e o caminho que o balcao usa.
select pg_temp.conferir23('a venda gravada fica com a hora que lhe mandaram',
    (select (public.registar_venda(jsonb_build_object(
        'id', '23000000-0000-0000-0000-00000000000f',
        'vendidaEm', (now() - interval '4 hours')::text,
        'formaPagamento', 'dinheiro', 'desconto', 0, 'valorRecebido', 80,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId', 'c1000000-0000-0000-0000-000000000001', 'quantidade', 1))
     ))->>'vendidaEm')::timestamptz
     between now() - interval '4 hours' - interval '5 seconds'
         and now() - interval '4 hours' + interval '5 seconds'),
    true);

reset role;

-- ====================================================== a caixa contada

-- Ha um indice unico que so deixa uma caixa aberta por loja, e os ficheiros
-- anteriores deixam a deles. Fecha-se o que estiver aberto antes de semear a
-- nossa, senao o insert bate no indice.
-- Alem de fechadas, mandam-se para tras no tempo: a sessao_de_caixa devolve
-- a mais recente por opened_at, e a nossa e de ha duas horas -- sem isto, a
-- de outro ficheiro ficava a frente dela e o teste lia a caixa errada.
update public.cash_sessions
   set closed_at = coalesce(closed_at, now()),
       opened_at = opened_at - interval '30 days',
       expires_at = expires_at - interval '30 days'
 where tenant_id = '33333333-3333-3333-3333-333333333333';

-- O mesmo aos recebimentos de fiado que ja la estavam. As vendas de um turno
-- sabem-se pelo cash_session_id, por isso nao se misturam; os recebimentos
-- vao pela hora, e os do ficheiro 13 caem dentro desta janela. Como este e o
-- ultimo ficheiro da suite, mexer-lhes nas horas nao afecta ninguem -- quem
-- acrescentar um ficheiro 24 tem de contar com isto.
update public.credit_payments
   set received_at = received_at - interval '30 days'
 where tenant_id = '33333333-3333-3333-3333-333333333333';

-- O turno, semeado como dono da base para as horas serem exactamente estas.
insert into public.cash_sessions (id, tenant_id, opened_by, opened_at, expires_at,
                                  opening_float, note)
values ('23000000-0000-0000-0000-00000000000a',
        '33333333-3333-3333-3333-333333333333',
        'cafe0000-0000-0000-0000-000000000001',
        now() - interval '2 hours', now() + interval '2 hours',
        500, 'turno semeado');

insert into public.sales (id, tenant_id, number, cash_session_id, payment_method, status,
                          subtotal, discount, total, sold_at, created_by)
values
    ('23000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333',
     23001, '23000000-0000-0000-0000-00000000000a', 'cash', 'completed',
     300, 0, 300, now() - interval '90 minutes', 'cafe0000-0000-0000-0000-000000000001'),
    ('23000000-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333',
     23002, '23000000-0000-0000-0000-00000000000a', 'cash', 'completed',
     200, 0, 200, now() - interval '80 minutes', 'cafe0000-0000-0000-0000-000000000001'),
    ('23000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333',
     23003, '23000000-0000-0000-0000-00000000000a', 'mpesa', 'completed',
     1000, 0, 1000, now() - interval '70 minutes', 'cafe0000-0000-0000-0000-000000000001'),
    ('23000000-0000-0000-0000-000000000004', '33333333-3333-3333-3333-333333333333',
     23004, '23000000-0000-0000-0000-00000000000a', 'cash', 'cancelled',
     50, 0, 50, now() - interval '60 minutes', 'cafe0000-0000-0000-0000-000000000001');

-- Os recebimentos de fiado nao tem sessao: vao pela hora.
insert into public.credit_payments (id, tenant_id, sale_id, amount, payment_method, received_at,
                                    created_by)
values
    ('23000000-0000-0000-0000-00000000000b', '33333333-3333-3333-3333-333333333333',
     '23000000-0000-0000-0000-000000000001', 150, 'cash',
     now() - interval '50 minutes', 'cafe0000-0000-0000-0000-000000000001'),
    ('23000000-0000-0000-0000-00000000000c', '33333333-3333-3333-3333-333333333333',
     '23000000-0000-0000-0000-000000000001', 400, 'card',
     now() - interval '45 minutes', 'cafe0000-0000-0000-0000-000000000001'),
    ('23000000-0000-0000-0000-00000000000d', '33333333-3333-3333-3333-333333333333',
     '23000000-0000-0000-0000-000000000001', 90, 'cash',
     now() - interval '5 hours', 'cafe0000-0000-0000-0000-000000000001');

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- ------------------------------------------------- o que devia la estar

select pg_temp.conferir23('o fundo de maneio faz parte do que la devia estar',
    (public.sessao_de_caixa()->>'fundo')::numeric, 500::numeric);

select pg_temp.conferir23('o esperado soma o fundo, o dinheiro e o fiado pago em dinheiro',
    (public.sessao_de_caixa()->>'esperado')::numeric, 1150::numeric);

-- O M-Pesa sao 1000. Se entrasse, o esperado seria 2150 -- e o dono procurava
-- mil meticais que nunca estiveram na gaveta.
select pg_temp.conferir23('o M-Pesa nao vai a gaveta',
    (public.sessao_de_caixa()->>'esperado')::numeric < 2000, true);

-- Antes de se contar, nao ha contagem nem diferenca. Zero seria mentira:
-- zero e um resultado, e isto e a ausencia dele.
select pg_temp.conferir23('antes de contar nao ha contagem',
    public.sessao_de_caixa()->>'contado', null::text);

select pg_temp.conferir23('nem diferenca',
    public.sessao_de_caixa()->>'diferenca', null::text);

-- --------------------------------------------------------- o fecho

select pg_temp.conferir23('fechar com menos do que devia da a falta',
    (public.fechar_caixa('contei duas vezes', 1100)->>'diferenca')::numeric,
    -50::numeric);

select pg_temp.conferir23('e grava o que devia la estar',
    (public.sessao_de_caixa()->>'esperado')::numeric, 1150::numeric);

select pg_temp.conferir23('e o que foi contado',
    (public.sessao_de_caixa()->>'contado')::numeric, 1100::numeric);

select pg_temp.conferir23('a caixa fica fechada',
    public.sessao_de_caixa()->>'estado', 'fechada');

reset role;

-- O acerto de um turno fechado e historia: cancelar uma venda na semana
-- seguinte muda o que a conta daria hoje, e nao pode mudar o que ja foi
-- fechado e assinado. E por isso que o numero se grava em vez de se
-- recalcular.
update public.sales set status = 'cancelled'
where id = '23000000-0000-0000-0000-000000000001';

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

select pg_temp.conferir23('cancelar uma venda depois nao mexe no turno fechado',
    (select (t->>'esperado')::numeric
     from jsonb_array_elements(public.historico_de_caixa(50)) t
     where t->>'id' = '23000000-0000-0000-0000-00000000000a'),
    1150::numeric);

select pg_temp.conferir23('e a diferenca tambem fica como ficou',
    (select (t->>'diferenca')::numeric
     from jsonb_array_elements(public.historico_de_caixa(50)) t
     where t->>'id' = '23000000-0000-0000-0000-00000000000a'),
    -50::numeric);

-- ------------------------------------------------------------ guardas

create or replace function pg_temp.recusa23(nome text, instrucao text, pista_esperada text)
returns void language plpgsql as $$
declare pista text;
begin
    execute instrucao;
    raise exception 'FALHOU: % -- passou, e devia ter sido recusada', nome;
exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if;
    get stacked diagnostics pista = pg_exception_hint;
    if coalesce(pista, '') is distinct from pista_esperada then
        raise exception 'FALHOU: % -- esperava %, veio %', nome, pista_esperada,
            coalesce(pista, '?');
    end if;
    raise notice 'ok  %', nome;
end $$;

select pg_temp.recusa23('um fundo negativo nao se abre',
    $i$ select public.abrir_caixa('x', -1) $i$, 'FUNDO_INVALIDO');

-- Com a caixa ja fechada, a recusa e a do fecho e nao a da contagem: e por
-- isso que a contagem negativa se experimenta com uma caixa aberta. Semeada
-- como dono da base, que e quem escreve na tabela.
reset role;
insert into public.cash_sessions (id, tenant_id, opened_by, opened_at, expires_at, opening_float)
values ('23000000-0000-0000-0000-00000000000e',
        '33333333-3333-3333-3333-333333333333',
        'cafe0000-0000-0000-0000-000000000001',
        now() - interval '10 minutes', now() + interval '2 hours', 0);
set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

select pg_temp.recusa23('nem se fecha com uma contagem negativa',
    $i$ select public.fechar_caixa('x', -5) $i$, 'CONTAGEM_INVALIDA');

select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa23('quem nao e dono nao abre a caixa',
    $i$ select public.abrir_caixa('x', 100) $i$, 'SEM_PERMISSAO');
select pg_temp.recusa23('nem a fecha',
    $i$ select public.fechar_caixa('x', 100) $i$, 'SEM_PERMISSAO');
select pg_temp.recusa23('nem ve o historico',
    $i$ select public.historico_de_caixa() $i$, 'SEM_PERMISSAO');

-- Mas ve a caixa, que e o que lhe diz se pode vender.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.conferir23('quem nao e dono ve o estado da caixa na mesma',
    public.sessao_de_caixa()->>'estado', 'aberta');

reset role;
