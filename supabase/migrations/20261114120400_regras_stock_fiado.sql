-- Entradas e ajustes de stock, e os recebimentos de fiado.
--
-- Eram o StockService.registarEntradaOuAjuste e o CreditoService.registar.
-- As duas sao escritas que o telemovel faz e que tem de ser verificadas aqui
-- dentro, pela mesma razao das vendas: o grant de INSERT nestas tabelas nao
-- existe para ninguem.

-- ----------------------------------------------- entradas e ajustes de stock

-- Devolve o movimento e o stock que ficou, que e o que o ecra mostra a
-- seguir -- poupa-lhe uma segunda ida a base so para reler o numero.
create or replace function public.movimento_em_json(m public.stock_movements)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', m.id,
        'produtoId', m.product_id,
        'tipo', case m.kind
                    when 'opening'    then 'abertura'
                    when 'purchase'   then 'entrada'
                    when 'sale'       then 'venda'
                    when 'return'     then 'devolucao'
                    when 'adjustment' then 'ajuste'
                end,
        'qtdBase', m.base_quantity,
        'nota', m.note,
        'vendaId', m.sale_id,
        'ocorridoEm', m.occurred_at,
        'criadoEm', m.created_at,
        'criadoPor', m.created_by,
        'stockAtual', (select coalesce(sum(x.base_quantity), 0)
                       from public.stock_movements x
                       where x.product_id = m.product_id and x.tenant_id = m.tenant_id)
    )
$fn$;

create or replace function public.mover_stock(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja       uuid := public.current_tenant();
    mov_id     uuid;
    tipo_api   text := pedido->>'tipo';
    tipo_bd    text;
    produto    public.products;
    unidade    public.sale_units;
    qtd_base   numeric;
    disponivel numeric;
    existente  jsonb;
    novo       public.stock_movements;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'So o dono e o gerente mexem no stock.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- Por aqui so entram entradas e ajustes. As vendas e as devolucoes sao
    -- criadas pelo registo de vendas, e deixar abrir essa porta aqui seria
    -- deixar mexer no stock de uma venda sem mexer na venda.
    tipo_bd := case tipo_api
                   when 'entrada' then 'purchase'
                   when 'ajuste'  then 'adjustment'
               end;
    if tipo_bd is null then
        perform public.recusar('TIPO_NAO_PERMITIDO',
            'Por aqui so se registam entradas e ajustes. As vendas e '
            || 'devolucoes sao criadas pelo registo de vendas.');
    end if;

    mov_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    select public.movimento_em_json(m) into existente
    from public.stock_movements m where m.id = mov_id and m.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    select * into produto from public.products
    where id = (pedido->>'produtoId')::uuid and tenant_id = loja for update;
    if produto.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', pedido->>'produtoId'));
    end if;

    -- A quantidade pode vir num nivel de venda (3 grades) ou ja em unidades
    -- base. O livro so conhece unidades base.
    qtd_base := (pedido->>'quantidade')::numeric;
    if nullif(pedido->>'nivelId', '') is not null then
        select * into unidade from public.sale_units
        where id = (pedido->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;
        qtd_base := qtd_base * unidade.factor;
    end if;

    if qtd_base is null or qtd_base = 0 then
        perform public.recusar('QUANTIDADE_INVALIDA',
            'A quantidade do movimento nao pode ser zero.');
    end if;
    if tipo_bd = 'purchase' and qtd_base < 0 then
        perform public.recusar('QUANTIDADE_INVALIDA',
            'Uma entrada de mercadoria tem de ter quantidade positiva. '
            || 'Para retirar stock, use um ajuste.');
    end if;

    -- Um ajuste negativo nao pode deixar o stock abaixo de zero. O livro
    -- admite linhas negativas; a soma nao.
    if qtd_base < 0 then
        select coalesce(sum(base_quantity), 0) into disponivel
        from public.stock_movements
        where product_id = produto.id and tenant_id = loja;

        if disponivel + qtd_base < 0 then
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(-qtd_base)));
        end if;
    end if;

    insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                        unit_cost, note, occurred_at, created_by)
    values (mov_id, loja, produto.id, tipo_bd, qtd_base,
            nullif(pedido->>'precoCompra', '')::numeric,
            nullif(btrim(pedido->>'nota'), ''),
            coalesce(nullif(pedido->>'ocorridoEm','')::timestamptz, now()),
            auth.uid())
    returning * into novo;

    return public.movimento_em_json(novo);
end $fn$;

-- ----------------------------------------------------- recebimentos de fiado

create or replace function public.pagamento_em_json(p public.credit_payments)
returns jsonb language sql stable as $fn$
    select jsonb_build_object(
        'id', p.id,
        'vendaId', p.sale_id,
        'valor', p.amount,
        'formaPagamento', public.forma_para_api(p.payment_method),
        'nota', p.note,
        'recebidoEm', p.received_at,
        'criadoEm', p.created_at,
        'criadoPor', p.created_by
    )
$fn$;

-- O que falta receber de uma venda fiada.
create or replace function public.por_receber(venda_id uuid)
returns numeric
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select s.total - coalesce((select sum(p.amount) from public.credit_payments p
                               where p.sale_id = s.id), 0)
    from public.sales s where s.id = venda_id
$fn$;

create or replace function public.receber_pagamento(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja      uuid := public.current_tenant();
    pag_id    uuid;
    venda     public.sales;
    forma_bd  text := public.forma_para_bd(pedido->>'formaPagamento');
    valor     numeric := round((pedido->>'valor')::numeric, 2);
    falta     numeric;
    existente jsonb;
    novo      public.credit_payments;
begin
    -- O caixa recebe fiado: e ele que esta ao balcao quando o cliente passa
    -- para pagar. Ver a lista de quem deve e que e do dono e do gerente.
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para receber.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    pag_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    select public.pagamento_em_json(p) into existente
    from public.credit_payments p where p.id = pag_id and p.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    select * into venda from public.sales
    where id = (pedido->>'vendaId')::uuid and tenant_id = loja for update;

    if venda.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Venda nao encontrada: %s.', pedido->>'vendaId'));
    end if;
    if venda.payment_method <> 'credit' then
        perform public.recusar('VENDA_NAO_E_FIADA',
            'Esta venda foi paga na altura; nao ha nada a receber dela.');
    end if;
    if venda.status = 'cancelled' then
        perform public.recusar('VENDA_CANCELADA',
            'Esta venda foi cancelada: a mercadoria voltou e nao ha divida.');
    end if;
    if forma_bd is null or forma_bd = 'credit' then
        perform public.recusar('FIADO_NAO_PAGA_FIADO',
            'O recebimento tem de ser em dinheiro, M-Pesa, e-Mola ou cartao.');
    end if;
    if valor is null or valor <= 0 then
        perform public.recusar('VALOR_INVALIDO',
            'O valor recebido tem de ser maior do que zero.');
    end if;

    falta := public.por_receber(venda.id);
    if valor > falta then
        perform public.recusar('RECEBIMENTO_A_MAIS',
            format('Esta venda so tem %s MT por receber.', public.numero_limpo(falta)));
    end if;

    insert into public.credit_payments (id, tenant_id, sale_id, amount, payment_method,
                                        note, received_at, created_by)
    values (pag_id, loja, venda.id, valor, forma_bd,
            nullif(btrim(pedido->>'nota'), ''),
            coalesce(nullif(pedido->>'recebidoEm','')::timestamptz, now()),
            auth.uid())
    returning * into novo;

    return public.pagamento_em_json(novo);
end $fn$;

-- ------------------------------------------------------- quem deve, e quanto

-- A lista de dividas, do maior para o menor. Uma venda fiada esta por saldar
-- enquanto o total menos o recebido for positivo; as canceladas nao contam,
-- porque a mercadoria voltou.
create or replace function public.dividas()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(linha order by linha->>'emDivida' desc), '[]'::jsonb)
    from (
        select jsonb_build_object(
            'clienteId', c.id,
            'clienteNome', c.name,
            'telefone', c.phone,
            'emDivida', sum(public.por_receber(s.id)),
            'quantasVendas', count(*),
            'maisAntiga', min(s.sold_at)
        ) as linha
        from public.sales s
        join public.customers c on c.id = s.customer_id
        where s.tenant_id = public.current_tenant()
          and s.payment_method = 'credit'
          and s.status = 'completed'
          and public.por_receber(s.id) > 0
          and public.is_manager()
        group by c.id, c.name, c.phone
    ) t
$fn$;

-- O que um cliente deve, venda a venda, da mais antiga para a mais nova.
-- Esta e aberta ao caixa: e o que ele precisa quando o cliente aparece ao
-- balcao para pagar. A lista toda, essa, continua a ser do dono.
create or replace function public.divida_do_cliente(cliente_id uuid)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(jsonb_build_object(
        'vendaId', s.id,
        'numero', s.number,
        'vendidaEm', s.sold_at,
        'total', s.total,
        'recebido', s.total - public.por_receber(s.id),
        'emDivida', public.por_receber(s.id),
        'recebimentos', coalesce((
            select jsonb_agg(public.pagamento_em_json(p) order by p.received_at desc)
            from public.credit_payments p where p.sale_id = s.id), '[]'::jsonb)
    ) order by s.sold_at), '[]'::jsonb)
    from public.sales s
    where s.tenant_id = public.current_tenant()
      and s.customer_id = cliente_id
      and s.payment_method = 'credit'
      and s.status = 'completed'
      and public.por_receber(s.id) > 0
      and public.is_staff()
$fn$;

grant execute on function public.mover_stock(jsonb),
                          public.receber_pagamento(jsonb),
                          public.dividas(),
                          public.divida_do_cliente(uuid),
                          public.por_receber(uuid),
                          public.movimento_em_json(public.stock_movements),
                          public.pagamento_em_json(public.credit_payments)
    to authenticated;
