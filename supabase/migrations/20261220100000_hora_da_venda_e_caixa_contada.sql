-- A hora a que a venda foi feita, e a caixa que se conta.
--
-- Duas coisas que nao tem que ver uma com a outra, na mesma migracao porque
-- se colam de uma vez. Nenhuma muda regra nenhuma: o servidor continua a
-- recusar o que recusava.
--
-- ============================================================= a hora
--
-- O registar_venda ja aceitava um 'vendidaEm' e caia para now() quando ele
-- nao vinha. O frontend nunca o mandava -- e por isso uma venda feita sem
-- rede ficava gravada com a hora em que SINCRONIZOU, nao com a hora em que
-- foi feita.
--
-- Uma venda de sexta as 19h, enviada no sabado de manha, contava no sabado:
-- a sexta a menos, o sabado a mais, o relatorio por hora errado, e o recibo
-- que o cliente viu a dizer outra hora.
--
-- Agora o frontend manda-a. E como ela passa a vir de fora, passa a ser
-- verificada: o relogio de um telemovel engana-se, e sem guarda nenhuma uma
-- venda ia parar a 2019 e ficava la para sempre.
--
-- ============================================================ a caixa
--
-- A cash_sessions era uma janela de tempo e uma permissao: quando abriu,
-- quando fecha por si, quem fechou. Nao tinha fundo de maneio, nem contagem,
-- nem diferenca -- ou seja, nao havia como saber se o dinheiro da gaveta
-- batia certo com o que se vendeu. Numa loja onde outra pessoa mexe no
-- dinheiro o dia todo, e esse o controlo que falta.
--
-- A base ja tinha o que era preciso: o registar_venda preenche o
-- sales.cash_session_id, por isso as vendas de um turno sabem-se sem
-- adivinhar por horas.


-- ==================================================================
-- A hora a que a venda foi feita
-- ==================================================================

-- A hora que vem do telemovel, se der para acreditar nela.
--
-- Cinco minutos para a frente e o desacerto normal de um relogio que nunca
-- foi acertado a mao. Sete dias para tras e o maximo que uma venda pode ter
-- esperado na fila sem que a explicacao mais provavel passe a ser um relogio
-- avariado -- e nesse caso vale mais a hora de agora, que esta errada por
-- pouco, do que uma de 2019, que estraga um ano de relatorios.
--
-- Fora da janela, ou se nao se conseguir ler, fica now(). Nunca rebenta: uma
-- venda nao se perde por causa da hora.
create or replace function public.hora_da_venda(dito text)
returns timestamptz
language plpgsql stable set search_path = public, pg_temp
as $fn$
declare quando timestamptz;
begin
    if dito is null or btrim(dito) = '' then
        return now();
    end if;

    begin
        quando := dito::timestamptz;
    exception when others then
        return now();
    end;

    if quando > now() + interval '5 minutes' then
        return now();
    end if;
    if quando < now() - interval '7 days' then
        return now();
    end if;
    return quando;
end $fn$;

revoke execute on function public.hora_da_venda(text) from public, anon;
grant execute on function public.hora_da_venda(text) to authenticated;


-- O registar_venda, igual ao que estava, com uma linha trocada: a hora passa
-- pela guarda acima em vez de ir crua do pedido.
create or replace function public.registar_venda(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja        uuid := public.current_tenant();
    quem        uuid := auth.uid();
    venda_id    uuid;
    forma_api   text := pedido->>'formaPagamento';
    forma_bd    text := public.forma_para_bd(forma_api);
    cliente     uuid := nullif(pedido->>'clienteId', '')::uuid;
    desconto    numeric := round(coalesce((pedido->>'desconto')::numeric, 0), 2);
    recebido    numeric;
    -- soma_linhas e total_venda, e nao subtotal e total: uma variavel com o
    -- nome de uma coluna da "column reference is ambiguous" no UPDATE la em
    -- baixo, e o plpgsql so se queixa quando a funcao corre, nao quando e
    -- criada. Um erro destes passa a criacao e espera pela primeira venda.
    soma_linhas numeric := 0;
    total_venda numeric;
    troco       numeric := 0;
    sessao      uuid;
    linha       jsonb;
    produto     public.products;
    unidade     public.sale_units;
    qtd         numeric;
    base        numeric;
    valor_linha numeric;
    existente   jsonb;
    por_produto jsonb := '{}'::jsonb;
    pid         text;
    disponivel  numeric;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para vender.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- A caixa. Antes isto barrava a autenticacao: o caixa nao chegava a ter
    -- token com a caixa fechada. O token agora vem do Auth, que nao sabe da
    -- caixa, por isso a regra mudou de sitio -- ele entra, e e aqui que para.
    -- Para a loja o resultado e o mesmo; o dono continua a vender sempre.
    perform public.exigir_caixa_aberta();

    venda_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    -- Idempotente: reenviar a mesma venda devolve a que ja existe, sem criar
    -- movimentos novos. E o que torna seguro reenviar uma venda feita offline,
    -- e e por isso que o id vem do telemovel e nao daqui.
    select public.venda_em_json(s) into existente
    from public.sales s where s.id = venda_id and s.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    if forma_bd is null then
        perform public.recusar('FORMA_INVALIDA',
            format('Forma de pagamento desconhecida: %s.', forma_api));
    end if;
    if jsonb_array_length(coalesce(pedido->'itens', '[]'::jsonb)) = 0 then
        perform public.recusar('VENDA_SEM_ITENS', 'A venda tem de ter pelo menos um item.');
    end if;

    -- Quem fica a dever. Fiar sem dizer a quem nao e divida de ninguem: e
    -- mercadoria que saiu e nunca mais aparece.
    if forma_bd = 'credit' then
        if cliente is null then
            perform public.recusar('FIADO_SEM_CLIENTE',
                'Uma venda fiada tem de ficar em nome de um cliente.');
        end if;
        if not exists (select 1 from public.customers
                       where id = cliente and tenant_id = loja and active) then
            perform public.recusar('CLIENTE_DESATIVADO',
                'Esse cliente nao existe ou esta desativado e nao pode levar fiado.');
        end if;
    end if;

    sessao := (public.caixa_aberta()).id;

    insert into public.sales (id, tenant_id, number, cash_session_id, payment_method,
                              customer_id, status, subtotal, total, discount, sold_at, created_by)
    values (venda_id, loja, public.proximo_numero_de_venda(), sessao, forma_bd,
            cliente, 'completed', 0, 0, desconto,
            public.hora_da_venda(pedido->>'vendidaEm'), quem);

    -- Os produtos sao bloqueados por ordem de id: duas vendas simultaneas com
    -- os mesmos produtos nao se bloqueiam uma a outra.
    for linha in
        select value from jsonb_array_elements(pedido->'itens') value
        order by (value->>'produtoId')
    loop
        select * into produto from public.products
        where id = (linha->>'produtoId')::uuid and tenant_id = loja for update;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', linha->>'produtoId'));
        end if;
        if not produto.active then
            perform public.recusar('PRODUTO_DESATIVADO',
                format('O produto %s esta desativado e nao pode ser vendido.', produto.name));
        end if;

        select * into unidade from public.sale_units
        where id = (linha->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;

        qtd := (linha->>'quantidade')::numeric;
        if qtd is null or qtd <= 0 then
            perform public.recusar('QUANTIDADE_INVALIDA',
                'A quantidade tem de ser maior do que zero.');
        end if;

        base := qtd * unidade.factor;
        valor_linha := round(qtd * unidade.sale_price, 2);
        soma_linhas := soma_linhas + valor_linha;

        -- Copias do momento da venda: o historico nao muda se os precos
        -- mudarem amanha.
        insert into public.sale_items (tenant_id, sale_id, product_id, sale_unit_id,
                                       product_name, unit_name, factor, quantity,
                                       unit_price, unit_cost, line_total)
        values (loja, venda_id, produto.id, unidade.id, produto.name, unidade.name,
                unidade.factor, qtd, unidade.sale_price, unidade.cost_price, valor_linha);

        -- Somado por produto: a mesma venda pode levar duas linhas do mesmo.
        pid := produto.id::text;
        por_produto := jsonb_set(por_produto, array[pid],
            to_jsonb(coalesce((por_produto->>pid)::numeric, 0) + base));
    end loop;

    -- So agora se valida o stock, com tudo somado: duas linhas do mesmo
    -- produto que cabem sozinhas podem nao caber juntas.
    for pid in select jsonb_object_keys(por_produto)
    loop
        base := (por_produto->>pid)::numeric;
        select coalesce(sum(m.base_quantity), 0) into disponivel
        from public.stock_movements m
        where m.product_id = pid::uuid and m.tenant_id = loja;

        if disponivel < base then
            select * into produto from public.products where id = pid::uuid;
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(base)));
        end if;

        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, occurred_at, created_by)
        values (gen_random_uuid(), loja, pid::uuid, 'sale', -base, venda_id, now(), quem);
    end loop;

    -- Total, desconto e troco.
    if desconto > soma_linhas then
        perform public.recusar('DESCONTO_INVALIDO',
            format('O desconto (%s MT) nao pode ser maior do que o total da venda (%s MT).',
                   public.numero_limpo(desconto), public.numero_limpo(soma_linhas)));
    end if;
    total_venda := round(soma_linhas - desconto, 2);

    -- Troco so no dinheiro. No fiado nao ha valor recebido nenhum: o que la
    -- fica por receber e a divida, e vive nos pagamentos, nao aqui.
    if forma_bd = 'cash' then
        recebido := round(coalesce((pedido->>'valorRecebido')::numeric, total_venda), 2);
        if recebido < total_venda then
            perform public.recusar('VALOR_RECEBIDO_INSUFICIENTE',
                format('O valor recebido (%s MT) e menor do que o total a pagar (%s MT).',
                       public.numero_limpo(recebido), public.numero_limpo(total_venda)));
        end if;
        troco := round(recebido - total_venda, 2);
    else
        recebido := null;
        troco := 0;
    end if;

    update public.sales
       set subtotal = round(soma_linhas, 2), total = total_venda,
           amount_received = recebido, change_due = troco
     where id = venda_id;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;


-- ==================================================================
-- A caixa que se conta
-- ==================================================================

alter table public.cash_sessions
    -- O que fica na gaveta para trocos, antes de se vender o que quer que
    -- seja. Faz parte do que la devia estar ao fechar.
    add column if not exists opening_float numeric(12,2) not null default 0,
    -- O que foi contado a fechar. Nulo quer dizer "fechou-se sem contar", que
    -- e diferente de zero.
    add column if not exists counted_amount numeric(12,2),
    -- O que devia la estar, GRAVADO no fecho e nao recalculado depois.
    --
    -- E a parte que importa: uma venda cancelada na semana seguinte muda o
    -- que a conta daria hoje, e nao pode mudar o acerto de um turno que ja
    -- foi fechado e assinado. O numero de um turno fechado e historia.
    add column if not exists expected_amount numeric(12,2);

alter table public.cash_sessions
    drop constraint if exists cash_sessions_float_check,
    add constraint cash_sessions_float_check check (opening_float >= 0);

-- O que devia estar na gaveta.
--
--   fundo de maneio
--     + vendas em DINHEIRO do turno
--     + recebimentos de fiado em DINHEIRO durante o turno
--
-- O M-Pesa, o e-Mola e o cartao ficam de fora: nao vao para a gaveta. O fiado
-- tambem nao, ate ser pago -- e quando e pago entra pela segunda parcela. O
-- troco ja esta descontado, porque sales.total e o que o cliente pagou.
--
-- As vendas sabem-se pelo cash_session_id, que o registar_venda preenche. Os
-- recebimentos de fiado nao tem essa coluna, por isso vao pela hora: entre a
-- abertura e o fecho, ou ate agora se ainda estiver aberta.
create or replace function public.esperado_na_caixa(sessao uuid)
returns numeric
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select round(
        s.opening_float
        + coalesce((select sum(v.total) from public.sales v
                    where v.cash_session_id = s.id
                      and v.status = 'completed'
                      and v.payment_method = 'cash'), 0)
        + coalesce((select sum(r.amount) from public.credit_payments r
                    where r.tenant_id = s.tenant_id
                      and r.payment_method = 'cash'
                      and r.received_at >= s.opened_at
                      and r.received_at < coalesce(s.closed_at, now())), 0)
    , 2)
    from public.cash_sessions s
    where s.id = sessao
$fn$;

revoke execute on function public.esperado_na_caixa(uuid) from public, anon, authenticated;

-- A forma que o ecra le, com o acerto de contas la dentro.
create or replace function public.caixa_em_json(s public.cash_sessions)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', s.id,
        -- O estado e decidido aqui e nao no telemovel: comparar datas contra
        -- o relogio de um telemovel e deixar a caixa depender de quem acertou
        -- as horas.
        'estado', case when s.id is null then 'fechada'
                       when s.closed_at is not null then 'fechada'
                       when s.expires_at <= now() then 'expirada'
                       else 'aberta' end,
        'abertaPor', s.opened_by,
        'abertaEm', s.opened_at,
        'expiraEm', s.expires_at,
        'fechadaPor', s.closed_by,
        'fechadaEm', s.closed_at,
        'nota', s.note,
        'fundo', s.opening_float,
        -- Fechada, vale o que ficou gravado; aberta, calcula-se agora.
        'esperado', coalesce(s.expected_amount, public.esperado_na_caixa(s.id)),
        'contado', s.counted_amount,
        'diferenca', case when s.counted_amount is null then null
                          else round(s.counted_amount
                               - coalesce(s.expected_amount,
                                          public.esperado_na_caixa(s.id)), 2) end
    )
$fn$;

create or replace function public.caixa_vazia()
returns jsonb
language sql immutable as $fn$
    select jsonb_build_object(
        'id', null, 'estado', 'fechada', 'abertaPor', null, 'abertaEm', null,
        'expiraEm', null, 'fechadaPor', null, 'fechadaEm', null, 'nota', null,
        'fundo', 0, 'esperado', 0, 'contado', null, 'diferenca', null)
$fn$;

-- Acrescentar um parametro nao e substituir uma funcao: fica outra, com a
-- mesma familia de nomes, e o PostgREST recusa-se a escolher entre as duas.
-- Por isso cai primeiro. (Ja aconteceu no 20261115120000.)
drop function if exists public.abrir_caixa(text);
drop function if exists public.fechar_caixa(text);

create or replace function public.abrir_caixa(nota text default null,
                                              fundo numeric default 0)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare nova public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono abre a caixa.');
    end if;
    if fundo is null or fundo < 0 then
        perform public.recusar('FUNDO_INVALIDO', 'O fundo de maneio nao pode ser negativo.');
    end if;

    -- Ja aberta: devolve-se a que esta. Dois toques no botao nao sao duas
    -- caixas -- e o fundo da segunda nao se soma ao da primeira.
    nova := public.caixa_aberta();
    if nova.id is not null then
        return public.caixa_em_json(nova);
    end if;

    insert into public.cash_sessions (tenant_id, opened_by, expires_at, note, opening_float)
    values (public.current_tenant(), auth.uid(),
            public.proxima_hora_de_fecho(now()), nullif(btrim(nota), ''), round(fundo, 2))
    returning * into nova;
    return public.caixa_em_json(nova);
end $fn$;

create or replace function public.fechar_caixa(nota text default null,
                                               contado numeric default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    sessao public.cash_sessions;
    devia  numeric;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono fecha a caixa.');
    end if;
    if contado is not null and contado < 0 then
        perform public.recusar('CONTAGEM_INVALIDA', 'O que esta na gaveta nao pode ser negativo.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA', 'A caixa ja esta fechada.');
    end if;

    -- Calculado agora e guardado agora. A partir daqui o numero e historia:
    -- nao se recalcula, nao muda com o que acontecer as vendas depois.
    devia := public.esperado_na_caixa(sessao.id);

    update public.cash_sessions
       set closed_at = now(), closed_by = auth.uid(),
           note = coalesce(nullif(btrim(nota), ''), note),
           expected_amount = devia,
           counted_amount = case when contado is null then null else round(contado, 2) end
     where id = sessao.id
    returning * into sessao;
    return public.caixa_em_json(sessao);
end $fn$;

-- O historico ganha o acerto de cada turno.
create or replace function public.historico_de_caixa(limite integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('O historico da caixa e do dono.');
    end if;
    if limite is null or limite < 1 or limite > 200 then
        perform public.recusar('LIMITE_INVALIDO', 'Peca entre 1 e 200 turnos.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note,
            'estado', case when s.closed_at is not null then 'fechada'
                           when s.expires_at <= now() then 'expirada'
                           else 'aberta' end,
            'vendas', (select count(*) from public.sales v where v.cash_session_id = s.id),
            'total', (select coalesce(sum(v.total), 0) from public.sales v
                      where v.cash_session_id = s.id and v.status = 'completed'),
            'fundo', s.opening_float,
            'esperado', coalesce(s.expected_amount, public.esperado_na_caixa(s.id)),
            'contado', s.counted_amount,
            'diferenca', case when s.counted_amount is null then null
                              else round(s.counted_amount
                                   - coalesce(s.expected_amount,
                                              public.esperado_na_caixa(s.id)), 2) end)
            order by s.opened_at desc)
        from (select * from public.cash_sessions
              where tenant_id = public.current_tenant()
              order by opened_at desc limit limite) s
    ), '[]'::jsonb);
end $fn$;

-- O EXECUTE nao se herda, e um drop + create devolve-o ao PUBLIC. Fecha-se
-- outra vez, e abre-se so ao authenticated -- quem nao for dono leva a recusa
-- de dentro da funcao.
revoke execute on function public.abrir_caixa(text, numeric),
                           public.fechar_caixa(text, numeric),
                           public.historico_de_caixa(integer),
                           public.caixa_em_json(public.cash_sessions),
                           public.caixa_vazia()
    from public, anon, authenticated;

grant execute on function public.abrir_caixa(text, numeric),
                          public.fechar_caixa(text, numeric),
                          public.historico_de_caixa(integer)
    to authenticated;
