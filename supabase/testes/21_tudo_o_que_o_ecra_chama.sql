-- Todos os caminhos que o adaptador chama, exercidos uma vez.
--
-- A auditoria estatica ja confirmou que as 34 chamadas do lib/api.ts batem
-- com as assinaturas da base -- nenhum nome de argumento trocado, nenhum
-- obrigatorio a faltar. Isso prova que o pedido chega; nao prova que a funcao
-- faz o que deve.
--
-- Este ficheiro fecha o resto: chama cada caminho uma vez, com os argumentos
-- que o adaptador manda, e cobre o que nao tinha teste nenhum -- o ciclo da
-- caixa (abrir, esticar, fechar), o historico, e as leituras por id.
--
-- A caixa e a que mais falta fazia: e uma regra escrita em prosa, com uma
-- expiracao derivada e uma hora de fecho que vive na loja, e nao havia um
-- unico teste a percorre-la de ponta a ponta.

\set ON_ERROR_STOP on

create or replace function pg_temp.conferir8(nome text, obtido anyelement, esperado anyelement)
returns void language plpgsql as $$
begin
    if obtido is distinct from esperado then
        raise exception 'FALHOU: % -- esperado %, obtido %', nome, esperado, obtido;
    end if;
    raise notice 'ok  %', nome;
end $$;

create or replace function pg_temp.corre(nome text, instrucao text)
returns void language plpgsql as $$
begin
    execute instrucao;
    raise notice 'ok  %', nome;
exception when others then
    raise exception 'FALHOU: % -- %', nome, sqlerrm;
end $$;

create or replace function pg_temp.recusa8(nome text, codigo text, instrucao text)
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

-- ------------------------------------------------------ as leituras por id

select pg_temp.conferir8('GET /customers/:id',
    public.cliente_por_id('cd000000-0000-0000-0000-000000000001')->>'nome', 'Dona Rosa');

select pg_temp.recusa8('e um cliente de outra loja da 404', 'NAO_ENCONTRADO',
    $i$ select public.cliente_por_id('00000000-0000-0000-0000-0000000000ff') $i$);

select pg_temp.conferir8('GET /sales/:id',
    (public.venda_por_id('d0000000-0000-0000-0000-00000000000f')->>'numero')::bigint, 1::bigint);

select pg_temp.recusa8('e uma venda que nao existe da 404', 'NAO_ENCONTRADO',
    $i$ select public.venda_por_id('00000000-0000-0000-0000-0000000000ff') $i$);

-- ------------------------------------------------- desativar e devolver cliente

select pg_temp.conferir8('DELETE /customers/:id desativa',
    (public.mudar_estado_do_cliente('cd000000-0000-0000-0000-000000000001', false)
        ->>'ativo')::boolean, false);

-- Um cliente desativado nao leva fiado. E a regra que protege a loja de fiar
-- a quem ja foi posto de fora.
select pg_temp.recusa8('e desativado nao leva fiado', 'CLIENTE_DESATIVADO', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'fiado',
        'clienteId', 'cd000000-0000-0000-0000-000000000001',
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

select pg_temp.conferir8('POST /customers/:id/reactivate devolve',
    (public.mudar_estado_do_cliente('cd000000-0000-0000-0000-000000000001', true)
        ->>'ativo')::boolean, true);

-- --------------------------------------------------------- o ciclo da caixa

-- O 12 abriu a caixa e nunca a fechou, por isso ela esta aberta aqui.
select pg_temp.conferir8('GET /cash-session com a caixa aberta',
    public.sessao_de_caixa()->>'estado', 'aberta');

-- Abrir outra vez devolve a que esta, em vez de criar uma segunda. Dois
-- toques no botao nao sao duas caixas.
select pg_temp.conferir8('POST /cash-session nao abre duas',
    (public.abrir_caixa('Outro turno')->>'id'),
    (public.sessao_de_caixa()->>'id'));

-- Esticar conta a partir do fim, nao de agora: as 18h05, esticar duas horas
-- e vender ate as 20h, nao ate as 20h05.
do $$
declare antes timestamptz; depois timestamptz;
begin
    antes := (public.sessao_de_caixa()->>'expiraEm')::timestamptz;
    depois := (public.esticar_caixa(2)->>'expiraEm')::timestamptz;
    if depois <> antes + interval '2 hours' then
        raise exception 'FALHOU: esticar devia somar 2h ao fim (% -> %)', antes, depois;
    end if;
    raise notice 'ok  POST /cash-session/extend conta a partir do fim';
end $$;

select pg_temp.recusa8('e nao se estica 13 horas', 'HORAS_INVALIDAS',
    $i$ select public.esticar_caixa(13) $i$);
select pg_temp.recusa8('nem zero', 'HORAS_INVALIDAS',
    $i$ select public.esticar_caixa(0) $i$);

-- O historico: nao ha ecra que o chame, mas o caminho existe no adaptador.
select pg_temp.conferir8('GET /cash-session/history traz a caixa aberta',
    (select count(*)::int from jsonb_array_elements(public.historico_de_caixa()) s
     where s->>'estado' = 'aberta'), 1);

select pg_temp.conferir8('e diz quantas vendas passaram por ela',
    (select (s->>'vendas')::int >= 1 from jsonb_array_elements(public.historico_de_caixa()) s
     where s->>'estado' = 'aberta'), true);

-- Fechar e um facto: tem autor e hora, e nao se desfaz.
select pg_temp.conferir8('POST /cash-session/close fecha',
    public.sessao_de_caixa()->>'estado',
    (select case when public.fechar_caixa('Fim do dia') is not null
                 then public.sessao_de_caixa()->>'estado' end));

select pg_temp.conferir8('e fica fechada',
    public.sessao_de_caixa()->>'estado', 'fechada');

select pg_temp.recusa8('fechar outra vez nao faz nada', 'CAIXA_FECHADA',
    $i$ select public.fechar_caixa() $i$);

-- Com a caixa fechada, o caixa nao vende. O dono vende sempre.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa8('com a caixa fechada o caixa nao vende', 'CAIXA_FECHADA', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'valorRecebido', 100,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.corre('mas o dono vende sempre', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'dinheiro', 'valorRecebido', 100,
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

-- E uma venda feita fora de uma sessao nao fica presa a nenhuma: e isso que
-- impede a coluna de mentir sobre o que passou pela caixa.
-- A venda que acabou de ser feita -- a de numero mais alto -- e nao uma
-- contagem de todas: o 19 insere vendas a mao, sem sessao, e contar todas
-- media o que outro ficheiro deixou em vez do que este fez.
select pg_temp.conferir8('a venda do dono fora da caixa nao tem sessao',
    (select cash_session_id is null from public.sales
     where tenant_id = '33333333-3333-3333-3333-333333333333'
     order by number desc limit 1), true);

-- Abrir outra depois de fechada cria uma nova, e nao reabre a antiga.
select pg_temp.conferir8('abrir depois de fechada cria outra',
    (public.abrir_caixa('Turno da noite')->>'id')
    is distinct from (select id::text from public.cash_sessions
                      where closed_at is not null
                        and tenant_id = '33333333-3333-3333-3333-333333333333'
                      order by closed_at desc limit 1), true);

-- -------------------------------------------- o que o dono ve e o caixa nao

select pg_temp.conferir8('o dono ve o historico da caixa',
    jsonb_typeof(public.historico_de_caixa()), 'array');

select auth.entrar_como('cafe0000-0000-0000-0000-000000000002');
select pg_temp.recusa8('o caixa nao ve o historico da caixa', 'SEM_PERMISSAO',
    $i$ select public.historico_de_caixa() $i$);
select pg_temp.recusa8('nem abre a caixa', 'SEM_PERMISSAO',
    $i$ select public.abrir_caixa() $i$);
select pg_temp.recusa8('nem a estica', 'SEM_PERMISSAO',
    $i$ select public.esticar_caixa(1) $i$);
select pg_temp.recusa8('nem a fecha', 'SEM_PERMISSAO',
    $i$ select public.fechar_caixa() $i$);

-- Mas vende, agora que ela esta aberta outra vez.
select pg_temp.corre('e vende com a caixa aberta', $i$
    select public.registar_venda(jsonb_build_object(
        'formaPagamento', 'mpesa',
        'itens', jsonb_build_array(jsonb_build_object(
            'produtoId', 'c0000000-0000-0000-0000-000000000001',
            'nivelId',   'c1000000-0000-0000-0000-000000000001',
            'quantidade', 1)))) $i$);

-- E essa venda fica ligada a caixa que estava aberta.
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');
select pg_temp.conferir8('e essa venda fica ligada a caixa',
    (select count(*)::int from public.sales v
     join public.cash_sessions s on s.id = v.cash_session_id
     where v.tenant_id = '33333333-3333-3333-3333-333333333333'
       and s.closed_at is null), 1);

reset role;
